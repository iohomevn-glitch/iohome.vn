import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addDaysToDate, addMonthsToDate } from "@/lib/warranty";
import { formatDateVN, normalizePhone } from "@/lib/format";
import { canonicalizeUid, unmask12 } from "@/lib/uid-cipher";
import { normalizeBrand } from "@/lib/warranty-cors";
import {
  findWarrantyByUidFlexible,
  getWarrantyCipherSettings,
  resolveCatalogBySerialSku,
} from "@/lib/warranty-service";
import { consumeUidOnSale } from "@/lib/inventory-service";

function parseSoldDateAdmin(input: unknown): Date | null {
  const raw = String(input || "").trim();
  if (!raw) return null;
  // Ngày dạng YYYY-MM-DD -> parse theo giờ Việt Nam (+07:00) để không bị lệch ngày
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T09:00:00+07:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const isAdmin = staff.profile.role === "admin";

  try {
    const body = await request.json();
    const rawUid = String(body.uid || "").trim();
    if (!rawUid) {
      return NextResponse.json(
        { error: "Vui lòng quét hoặc nhập mã UID sản phẩm." },
        { status: 400 }
      );
    }

    const mode: "pending_7d" | "activate_now" =
      body.mode === "activate_now" ? "activate_now" : "pending_7d";
    const allowLegacy = isAdmin && Boolean(body.allow_legacy);
    const saveToCatalog = isAdmin && Boolean(body.save_to_catalog);

    const { secretKeyHex, autoActivateDays } = await getWarrantyCipherSettings();

    let decodedSerial: string | null = null;
    let serialSku: string | null = null;
    let uidCanonical = canonicalizeUid(rawUid);

    if (!allowLegacy) {
      if (!secretKeyHex) {
        return NextResponse.json(
          {
            error:
              "Chưa cấu hình Secret Key mã hóa UID (32 ký tự Hex) tại /admin/settings.",
          },
          { status: 400 }
        );
      }

      const decoded = unmask12(rawUid, secretKeyHex);
      if (!decoded.ok || !decoded.data) {
        return NextResponse.json(
          {
            error:
              decoded.error ||
              "Mã UID không đúng chuẩn mã hóa IOHOME (Mask12).",
          },
          { status: 400 }
        );
      }
      decodedSerial = decoded.data.serial;
      serialSku = decoded.data.serialSku;
      uidCanonical = decoded.data.uidFormatted;
    } else {
      // Nếu Admin cho phép mã chưa Mask12 và mã quét là Serial gốc 18 hoặc 21 ký tự -> vẫn trích SKU để tự khớp Danh mục SKU Tem
      const upperRaw = rawUid.toUpperCase().replace(/\s+/g, "");
      if (/^\d{12}\d{2}[A-Z]\d{3}$/.test(upperRaw)) {
        decodedSerial = upperRaw;
        serialSku = upperRaw.slice(0, 12);
      } else if (/^\d{12}[A-Z]\d{2}\d{2}[A-Z]\d{3}$/.test(upperRaw)) {
        decodedSerial = upperRaw;
        serialSku = upperRaw.slice(0, 15);
      }
    }

    const existing = await findWarrantyByUidFlexible(uidCanonical);
    if (existing) {
      return NextResponse.json(
        {
          error: `Mã UID ${existing.uid} đã tồn tại trên hệ thống (trạng thái: ${existing.status}).`,
        },
        { status: 409 }
      );
    }

    const catalog = serialSku
      ? await resolveCatalogBySerialSku(serialSku)
      : null;

    const productName =
      String(body.product_name || "").trim() ||
      catalog?.product_name ||
      "Thiết bị Smarthome IOHOME";
    const productId = body.product_id
      ? String(body.product_id)
      : catalog?.product_id || null;
    const brand = body.brand
      ? normalizeBrand(body.brand)
      : catalog?.brand || "iohome";
    const productDescription =
      String(body.product_description || "").trim() ||
      catalog?.description ||
      null;
    const productImageUrl =
      String(body.product_image_url || "").trim() ||
      catalog?.image_url ||
      null;
    const orderId = body.order_id ? String(body.order_id) : null;
    const months = Math.max(
      1,
      Math.min(
        120,
        Number(body.warranty_months) || catalog?.warranty_months || 12
      )
    );
    const customerName =
      String(body.customer_name || "").trim() ||
      (mode === "pending_7d" ? "Chờ khách kích hoạt" : "Khách hàng IOHOME");
    const phone = normalizePhone(String(body.phone || "").trim());
    const address = String(body.address || "").trim() || null;
    const note = String(body.note || "").trim() || null;

    if (mode === "activate_now" && !phone) {
      return NextResponse.json(
        { error: "Kích hoạt ngay cần nhập Số điện thoại khách hàng." },
        { status: 400 }
      );
    }

    const now = new Date();
    // CHỈ ADMIN được phép chọn ngày bán / kích hoạt cũ; Thợ luôn lấy now()
    const customDate = isAdmin ? parseSoldDateAdmin(body.sold_date) : null;
    const baseDate = customDate || now;

    let finalStatus: "pending" | "active" | "expired" = "active";
    let finalActivatedAt: Date;
    let finalExpiresAt: Date;
    let finalAutoActivateAt: Date | null = null;
    let finalSource: "staff" | "auto_7d" = "staff";
    let defaultNote = "";

    if (mode === "pending_7d") {
      const autoAt = addDaysToDate(baseDate, autoActivateDays);
      finalAutoActivateAt = autoAt;
      finalActivatedAt = autoAt;
      finalExpiresAt = addMonthsToDate(autoAt, months);

      if (autoAt.getTime() <= now.getTime()) {
        // Đã bán quá 7 ngày -> tự động chốt kích hoạt từ ngày bán + 7 ngày
        finalStatus =
          finalExpiresAt.getTime() <= now.getTime() ? "expired" : "active";
        finalSource = "auto_7d";
        defaultNote = `Nhập bổ sung đơn bán ngày ${formatDateVN(
          baseDate.toISOString()
        )} (đã quá ${autoActivateDays} ngày nên tự kích hoạt từ ${formatDateVN(
          autoAt.toISOString()
        )}).`;
      } else {
        finalStatus = "pending";
        finalSource = "staff";
        defaultNote = `Quét xuất bán bởi ${staff.profile.full_name} (ngày bán ${formatDateVN(
          baseDate.toISOString()
        )}). Tự động kích hoạt sau ${autoActivateDays} ngày nếu khách chưa tự kích hoạt.`;
      }
    } else {
      finalActivatedAt = baseDate;
      finalExpiresAt = addMonthsToDate(baseDate, months);
      finalStatus =
        finalExpiresAt.getTime() <= now.getTime() ? "expired" : "active";
      finalSource = "staff";
      defaultNote = customDate
        ? `Admin kích hoạt bổ sung theo ngày bán ${formatDateVN(
            baseDate.toISOString()
          )}.`
        : `Kích hoạt trực tiếp bởi ${staff.profile.full_name}.`;
    }

    const supabase = createSupabaseAdminClient();

    if (saveToCatalog && serialSku) {
      await supabase.from("uid_sku_catalog").upsert(
        {
          serial_sku: serialSku,
          product_name: productName,
          description: productDescription,
          image_url: productImageUrl,
          warranty_months: months,
          brand,
          product_id: productId,
          updated_at: now.toISOString(),
        },
        { onConflict: "serial_sku" }
      );
    }

    const { data, error } = await supabase
      .from("device_warranties")
      .insert({
        uid: uidCanonical,
        product_id: productId,
        product_name: productName,
        product_description: productDescription,
        product_image_url: productImageUrl,
        brand,
        serial_sku: serialSku,
        order_id: orderId,
        customer_name: customerName,
        phone,
        address,
        warranty_months: months,
        sold_at: baseDate.toISOString(),
        auto_activate_at: finalAutoActivateAt
          ? finalAutoActivateAt.toISOString()
          : null,
        activated_at: finalActivatedAt.toISOString(),
        expires_at: finalExpiresAt.toISOString(),
        decoded_serial: decodedSerial,
        activation_source: finalSource,
        status: finalStatus,
        note: note || defaultNote,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Không thể lưu bảo hành UID." },
        { status: 400 }
      );
    }

    // Tự động trừ kho UID & kế thừa Giá vốn / Mainboard / Ống kính từ phiếu nhập kho (nếu có)
    const invResult = await consumeUidOnSale({
      supabase,
      uid: uidCanonical,
      decodedSerial,
      serialSku,
      productId,
      productName,
      brand,
      orderId,
      warrantyId: data.id,
      soldAtIso: baseDate.toISOString(),
      actor: {
        userId: staff.userId,
        email: staff.email,
        fullName: staff.profile.full_name,
      },
      note: note || defaultNote,
    });

    // Kế thừa giá vốn & thông số phần cứng từ lô nhập kho sang bản ghi bảo hành (chỉ Admin thấy)
    let finalWarranty = data;
    if (invResult.inheritedCostPrice !== null || invResult.inheritedHardware) {
      const hwPatch: Record<string, unknown> = {};
      if (invResult.inheritedCostPrice !== null) {
        hwPatch.cost_price = invResult.inheritedCostPrice;
      }
      if (invResult.inheritedHardware) {
        if (invResult.inheritedHardware.mainboard) {
          hwPatch.hardware_mainboard = invResult.inheritedHardware.mainboard;
        }
        if (invResult.inheritedHardware.lens) {
          hwPatch.hardware_lens = invResult.inheritedHardware.lens;
        }
        if (invResult.inheritedHardware.shellMaterial) {
          hwPatch.hardware_shell_material =
            invResult.inheritedHardware.shellMaterial;
        }
        if (invResult.inheritedHardware.note) {
          hwPatch.hardware_note = invResult.inheritedHardware.note;
        }
      }
      if (Object.keys(hwPatch).length > 0) {
        const { data: patched } = await supabase
          .from("device_warranties")
          .update(hwPatch)
          .eq("id", data.id)
          .select("*")
          .single();
        if (patched) finalWarranty = patched;
      }
    }

    const baseMessage =
      finalStatus === "pending"
        ? `Đã quét xuất bán UID ${uidCanonical} (${productName}). Tự kích hoạt ngày ${formatDateVN(
            finalActivatedAt.toISOString()
          )} nếu khách chưa xác thực OTP.`
        : `Đã lưu & kích hoạt bảo hành UID ${uidCanonical} (${productName}: ${formatDateVN(
            finalActivatedAt.toISOString()
          )} → ${formatDateVN(finalExpiresAt.toISOString())})!`;

    return NextResponse.json({
      ok: true,
      warranty: finalWarranty,
      decoded_serial: decodedSerial,
      serial_sku: serialSku,
      matched_catalog: Boolean(catalog),
      inventory_tracked: invResult.trackedInStock,
      inventory_warning: invResult.warning,
      message: invResult.warning
        ? `${baseMessage} ⚠ ${invResult.warning}`
        : baseMessage,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý quét mã UID." },
      { status: 500 }
    );
  }
}

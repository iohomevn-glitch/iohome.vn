import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addDaysToDate, addMonthsToDate } from "@/lib/warranty";
import { normalizePhone } from "@/lib/format";
import { canonicalizeUid, unmask12 } from "@/lib/uid-cipher";
import { normalizeBrand } from "@/lib/warranty-cors";
import {
  findWarrantyByUidFlexible,
  getWarrantyCipherSettings,
  resolveCatalogBySerialSku,
} from "@/lib/warranty-service";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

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
    const allowLegacy =
      staff.profile.role === "admin" && Boolean(body.allow_legacy);
    const saveToCatalog =
      staff.profile.role === "admin" && Boolean(body.save_to_catalog);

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
    }

    // Kiểm tra trùng mã UID (cả dạng có gạch ngang và không gạch ngang)
    const existing = await findWarrantyByUidFlexible(uidCanonical);
    if (existing) {
      return NextResponse.json(
        {
          error: `Mã UID ${existing.uid} đã tồn tại trên hệ thống (trạng thái: ${existing.status}).`,
        },
        { status: 409 }
      );
    }

    // Tự động tra Danh mục SKU Tem nếu giải mã ra serial_sku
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
    const autoActivateAt = addDaysToDate(now, autoActivateDays);
    const startAt = mode === "pending_7d" ? autoActivateAt : now;
    const expiresAt = addMonthsToDate(startAt, months);

    const supabase = createSupabaseAdminClient();

    // Nếu Admin bật "Lưu mã SKU tem cho lần quét sau" và chưa có trong catalog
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
        sold_at: now.toISOString(),
        auto_activate_at:
          mode === "pending_7d" ? autoActivateAt.toISOString() : null,
        activated_at: startAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        decoded_serial: decodedSerial,
        activation_source: "staff",
        status: mode === "pending_7d" ? "pending" : "active",
        note:
          note ||
          (mode === "pending_7d"
            ? `Quét xuất bán bởi ${staff.profile.full_name}. Tự động kích hoạt sau ${autoActivateDays} ngày nếu khách chưa tự kích hoạt.`
            : `Kích hoạt trực tiếp bởi ${staff.profile.full_name}.`),
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Không thể lưu bảo hành UID." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      warranty: data,
      decoded_serial: decodedSerial,
      serial_sku: serialSku,
      matched_catalog: Boolean(catalog),
      message:
        mode === "pending_7d"
          ? `Đã quét xuất bán UID ${uidCanonical} (${productName}). Khách có thể tự kích hoạt bằng Email OTP; nếu không, hệ thống tự kích hoạt sau ${autoActivateDays} ngày.`
          : `Đã kích hoạt bảo hành UID ${uidCanonical} (${productName} — ${months} tháng) thành công!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý quét mã UID." },
      { status: 500 }
    );
  }
}

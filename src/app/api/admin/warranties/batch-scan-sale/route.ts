import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addDaysToDate, addMonthsToDate } from "@/lib/warranty";
import { formatDateVN, normalizePhone } from "@/lib/format";
import { canonicalizeUid, unmask12 } from "@/lib/uid-cipher";
import { normalizeBrand } from "@/lib/warranty-cors";
import { getWarrantyCipherSettings } from "@/lib/warranty-service";
import { consumeUidOnSale } from "@/lib/inventory-service";
import type { WarrantyBrand } from "@/types/database";

interface BatchItemInput {
  uid: string;
  customer_name?: string;
  phone?: string;
  address?: string;
  note?: string;
  warranty_months?: number | string;
  product_name?: string;
  sold_date?: string;
}

function parseSoldDateAdmin(input: unknown): Date | null {
  const raw = String(input || "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T09:00:00+07:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // Hỗ trợ thêm định dạng DD/MM/YYYY từ Excel Việt Nam
  const vnMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (vnMatch) {
    const dd = vnMatch[1].padStart(2, "0");
    const mm = vnMatch[2].padStart(2, "0");
    const yyyy = vnMatch[3];
    const d = new Date(`${yyyy}-${mm}-${dd}T09:00:00+07:00`);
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
    const rawItems: BatchItemInput[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Danh sách mã UID trống." },
        { status: 400 }
      );
    }
    if (rawItems.length > 500) {
      return NextResponse.json(
        { error: "Tối đa 500 mã UID mỗi lượt upload (vui lòng chia nhỏ file)." },
        { status: 400 }
      );
    }

    const mode: "pending_7d" | "activate_now" =
      body.mode === "activate_now" ? "activate_now" : "pending_7d";
    const allowLegacy = isAdmin && Boolean(body.allow_legacy);
    const defaultCustomerName = String(body.customer_name || "").trim();
    const defaultPhone = normalizePhone(String(body.phone || "").trim());
    const defaultAddress = String(body.address || "").trim() || null;
    const defaultNote = String(body.note || "").trim() || null;
    const defaultProductName = String(body.product_name || "").trim();
    const defaultProductId = body.product_id ? String(body.product_id) : null;
    const defaultBrand: WarrantyBrand | null = body.brand
      ? normalizeBrand(String(body.brand))
      : null;
    const defaultMonths = Math.max(
      1,
      Math.min(120, Number(body.warranty_months) || 12)
    );
    // CHỈ ADMIN được dùng ngày bán chung / ngày từng dòng
    const defaultSoldDate = isAdmin ? parseSoldDateAdmin(body.sold_date) : null;

    if (mode === "activate_now" && !defaultPhone) {
      const missingPhone = rawItems.some(
        (r) => !normalizePhone(String(r.phone || "").trim())
      );
      if (missingPhone) {
        return NextResponse.json(
          {
            error:
              "Chế độ Kích hoạt ngay yêu cầu nhập SĐT khách hàng chung hoặc SĐT trên từng dòng.",
          },
          { status: 400 }
        );
      }
    }

    const { secretKeyHex, autoActivateDays } = await getWarrantyCipherSettings();
    if (!secretKeyHex && !allowLegacy) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình Secret Key UID (32 ký tự Hex) tại /admin/settings.",
        },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    const errors: string[] = [];
    const seenUids = new Set<string>();
    const parsedRows: {
      rowIdx: number;
      uidCanonical: string;
      decodedSerial: string | null;
      serialSku: string | null;
      input: BatchItemInput;
    }[] = [];

    rawItems.forEach((item, idx) => {
      const rawUid = String(item.uid || "").trim();
      if (!rawUid) return;

      const decoded = secretKeyHex ? unmask12(rawUid, secretKeyHex) : null;
      if (decoded?.ok && decoded.data) {
        const uidCanon = decoded.data.uidFormatted;
        if (seenUids.has(uidCanon)) {
          errors.push(
            `Dòng ${idx + 1} (${uidCanon}): Bị trùng lặp ngay trong file/danh sách nhập.`
          );
          return;
        }
        seenUids.add(uidCanon);
        parsedRows.push({
          rowIdx: idx + 1,
          uidCanonical: uidCanon,
          decodedSerial: decoded.data.serial,
          serialSku: decoded.data.serialSku,
          input: item,
        });
        return;
      }

      if (!allowLegacy) {
        errors.push(
          `Dòng ${idx + 1} (${rawUid}): ${
            decoded?.error ||
            "Mã UID không đúng chuẩn Mask12 (bật tùy chọn mã chưa Mask12 nếu nhập Serial cũ)."
          }`
        );
        return;
      }

      // Chế độ Admin cho phép mã chưa mã hóa Mask12 (Serial cũ / dòng SP chưa tạo Mask12)
      const legacyUid = rawUid.toUpperCase().replace(/\s+/g, "");
      if (legacyUid.length < 4) {
        errors.push(`Dòng ${idx + 1} (${rawUid}): Mã quá ngắn (tối thiểu 4 ký tự).`);
        return;
      }
      if (seenUids.has(legacyUid)) {
        errors.push(
          `Dòng ${idx + 1} (${legacyUid}): Bị trùng lặp ngay trong file/danh sách nhập.`
        );
        return;
      }
      seenUids.add(legacyUid);
      parsedRows.push({
        rowIdx: idx + 1,
        uidCanonical: legacyUid,
        decodedSerial: null,
        serialSku: null,
        input: item,
      });
    });

    if (parsedRows.length === 0) {
      return NextResponse.json(
        {
          error: errors[0] || "Không có mã UID hợp lệ nào trong danh sách.",
          errors,
        },
        { status: 400 }
      );
    }

    const candidateUids = parsedRows.flatMap((r) => [
      r.uidCanonical,
      r.uidCanonical.replace(/-/g, ""),
    ]);
    const uniqueSkus = Array.from(
      new Set(
        parsedRows
          .map((r) => r.serialSku)
          .filter((s): s is string => Boolean(s))
      )
    );

    const [existingRes, catalogRes] = await Promise.all([
      supabase
        .from("device_warranties")
        .select("uid")
        .in("uid", candidateUids),
      uniqueSkus.length > 0
        ? supabase
            .from("uid_sku_catalog")
            .select(
              "serial_sku, product_name, description, image_url, warranty_months, brand, product_id, product:products(id, name, description, images_json, warranty_months)"
            )
            .in("serial_sku", uniqueSkus)
        : Promise.resolve({ data: [] }),
    ]);

    const existingSet = new Set(
      (existingRes.data || []).map((e) => canonicalizeUid(e.uid))
    );

    const catalogMap = new Map<
      string,
      {
        product_name: string;
        description: string | null;
        image_url: string | null;
        warranty_months: number;
        brand: WarrantyBrand;
        product_id: string | null;
      }
    >();
    for (const c of catalogRes.data || []) {
      const prod = Array.isArray(c.product) ? c.product[0] : c.product;
      const imgs = Array.isArray(prod?.images_json)
        ? (prod.images_json as string[])
        : [];
      catalogMap.set(c.serial_sku.toUpperCase(), {
        product_name: c.product_name || prod?.name || "Thiết bị Smarthome IOHOME",
        description: c.description || prod?.description || null,
        image_url: c.image_url || imgs[0] || null,
        warranty_months:
          Number(c.warranty_months) || Number(prod?.warranty_months) || 12,
        brand: (c.brand as WarrantyBrand) || "iohome",
        product_id: c.product_id || null,
      });
    }

    const now = new Date();
    const toInsert: Record<string, unknown>[] = [];
    let matchedCatalogCount = 0;
    const unmatchedSkus = new Set<string>();

    for (const row of parsedRows) {
      if (existingSet.has(row.uidCanonical)) {
        errors.push(
          `Dòng ${row.rowIdx} (${row.uidCanonical}): Đã tồn tại trên hệ thống bảo hành.`
        );
        continue;
      }

      const cat = row.serialSku
        ? catalogMap.get(row.serialSku.toUpperCase())
        : undefined;
      if (cat) {
        matchedCatalogCount += 1;
      } else if (row.serialSku) {
        unmatchedSkus.add(row.serialSku);
      }

      const months = Math.max(
        1,
        Math.min(
          120,
          Number(row.input.warranty_months) ||
            cat?.warranty_months ||
            defaultMonths
        )
      );

      // CHỈ ADMIN được lùi/chọn ngày bán (per-row ưu tiên hơn defaultSoldDate)
      const rowSoldDate = isAdmin
        ? parseSoldDateAdmin(row.input.sold_date) || defaultSoldDate
        : null;
      const baseDate = rowSoldDate || now;

      let finalStatus: "pending" | "active" | "expired" = "active";
      let finalActivatedAt: Date;
      let finalExpiresAt: Date;
      let finalAutoActivateAt: Date | null = null;
      let finalSource: "staff" | "auto_7d" = "staff";
      let fallbackNote = "";

      if (mode === "pending_7d") {
        const autoAt = addDaysToDate(baseDate, autoActivateDays);
        finalAutoActivateAt = autoAt;
        finalActivatedAt = autoAt;
        finalExpiresAt = addMonthsToDate(autoAt, months);
        if (autoAt.getTime() <= now.getTime()) {
          finalStatus =
            finalExpiresAt.getTime() <= now.getTime() ? "expired" : "active";
          finalSource = "auto_7d";
          fallbackNote = `Nhập lô bán ngày ${formatDateVN(
            baseDate.toISOString()
          )} (quá ${autoActivateDays} ngày → tự kích hoạt từ ${formatDateVN(
            autoAt.toISOString()
          )}).`;
        } else {
          finalStatus = "pending";
          finalSource = "staff";
          fallbackNote = `Xuất bán hàng loạt bởi ${staff.profile.full_name} (tự kích hoạt sau ${autoActivateDays} ngày).`;
        }
      } else {
        finalActivatedAt = baseDate;
        finalExpiresAt = addMonthsToDate(baseDate, months);
        finalStatus =
          finalExpiresAt.getTime() <= now.getTime() ? "expired" : "active";
        finalSource = "staff";
        fallbackNote = rowSoldDate
          ? `Admin kích hoạt hàng loạt theo ngày bán ${formatDateVN(
              baseDate.toISOString()
            )}.`
          : `Kích hoạt hàng loạt bởi ${staff.profile.full_name}.`;
      }

      const custName =
        String(row.input.customer_name || "").trim() ||
        defaultCustomerName ||
        (finalStatus === "pending"
          ? "Chờ khách kích hoạt"
          : "Khách hàng dự án / sỉ");
      const custPhone =
        normalizePhone(String(row.input.phone || "").trim()) || defaultPhone;
      const custAddress =
        String(row.input.address || "").trim() || defaultAddress;
      const itemNote = String(row.input.note || "").trim() || defaultNote;

      toInsert.push({
        uid: row.uidCanonical,
        product_id: cat?.product_id || defaultProductId || null,
        product_name:
          String(row.input.product_name || "").trim() ||
          cat?.product_name ||
          defaultProductName ||
          (row.serialSku
            ? `Thiết bị (SKU ${row.serialSku})`
            : "Thiết bị Smarthome IOHOME"),
        product_description: cat?.description || null,
        product_image_url: cat?.image_url || null,
        brand: cat?.brand || defaultBrand || "iohome",
        serial_sku: row.serialSku,
        decoded_serial: row.decodedSerial,
        customer_name: custName,
        phone: custPhone,
        address: custAddress,
        warranty_months: months,
        sold_at: baseDate.toISOString(),
        auto_activate_at: finalAutoActivateAt
          ? finalAutoActivateAt.toISOString()
          : null,
        activated_at: finalActivatedAt.toISOString(),
        expires_at: finalExpiresAt.toISOString(),
        activation_source: finalSource,
        status: finalStatus,
        note: itemNote || fallbackNote,
      });
    }

    if (toInsert.length === 0) {
      return NextResponse.json(
        {
          error:
            errors[0] ||
            "Không có mã UID mới nào để lưu (tất cả đều bị trùng hoặc không hợp lệ).",
          errors,
        },
        { status: 400 }
      );
    }

    const { data: inserted, error: insErr } = await supabase
      .from("device_warranties")
      .insert(toInsert)
      .select("*");

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 400 });
    }

    // Tự động trừ kho UID & kế thừa Giá vốn / Mainboard / Ống kính cho từng UID đã xuất bán
    const insertedList = inserted || [];
    let trackedStockCount = 0;
    let untrackedStockCount = 0;
    const actor = {
      userId: staff.userId,
      email: staff.email,
      fullName: staff.profile.full_name,
    };

    for (const w of insertedList) {
      const invRes = await consumeUidOnSale({
        supabase,
        uid: w.uid,
        decodedSerial: w.decoded_serial || null,
        serialSku: w.serial_sku || null,
        productId: w.product_id || null,
        productName: w.product_name,
        brand: (w.brand as WarrantyBrand) || "iohome",
        orderId: w.order_id || null,
        warrantyId: w.id,
        soldAtIso: w.sold_at || w.created_at,
        actor,
        note: w.note || null,
      });

      if (invRes.trackedInStock) trackedStockCount += 1;
      else untrackedStockCount += 1;

      if (invRes.inheritedCostPrice !== null || invRes.inheritedHardware) {
        const hwPatch: Record<string, unknown> = {};
        if (invRes.inheritedCostPrice !== null) {
          hwPatch.cost_price = invRes.inheritedCostPrice;
        }
        if (invRes.inheritedHardware?.mainboard) {
          hwPatch.hardware_mainboard = invRes.inheritedHardware.mainboard;
        }
        if (invRes.inheritedHardware?.lens) {
          hwPatch.hardware_lens = invRes.inheritedHardware.lens;
        }
        if (invRes.inheritedHardware?.shellMaterial) {
          hwPatch.hardware_shell_material = invRes.inheritedHardware.shellMaterial;
        }
        if (invRes.inheritedHardware?.note) {
          hwPatch.hardware_note = invRes.inheritedHardware.note;
        }
        if (Object.keys(hwPatch).length > 0) {
          await supabase
            .from("device_warranties")
            .update(hwPatch)
            .eq("id", w.id);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      insertedCount: insertedList.length,
      matchedCatalogCount,
      trackedStockCount,
      untrackedStockCount,
      unmatchedSkus: Array.from(unmatchedSkus),
      warranties: insertedList,
      errors,
      message:
        `Đã lưu thành công ${insertedList.length} mã UID` +
        ` (${matchedCatalogCount} mã khớp SKU Tem` +
        (trackedStockCount > 0 ? `, trừ kho ${trackedStockCount} máy` : "") +
        (untrackedStockCount > 0
          ? `, ${untrackedStockCount} máy tồn cũ chưa nhập kho`
          : "") +
        `)` +
        (errors.length > 0 ? ` • Bỏ qua ${errors.length} mã lỗi/trùng.` : "!"),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Lỗi xử lý xuất bán UID hàng loạt.",
      },
      { status: 500 }
    );
  }
}

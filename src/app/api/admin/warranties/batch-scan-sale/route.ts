import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addDaysToDate, addMonthsToDate } from "@/lib/warranty";
import { normalizePhone } from "@/lib/format";
import { canonicalizeUid, unmask12 } from "@/lib/uid-cipher";
import { getWarrantyCipherSettings } from "@/lib/warranty-service";
import type { WarrantyBrand } from "@/types/database";

interface BatchItemInput {
  uid: string;
  customer_name?: string;
  phone?: string;
  address?: string;
  note?: string;
  warranty_months?: number | string;
  product_name?: string;
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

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
    const defaultCustomerName = String(body.customer_name || "").trim();
    const defaultPhone = normalizePhone(String(body.phone || "").trim());
    const defaultAddress = String(body.address || "").trim() || null;
    const defaultNote = String(body.note || "").trim() || null;
    const defaultMonths = Math.max(
      1,
      Math.min(120, Number(body.warranty_months) || 12)
    );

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
    if (!secretKeyHex) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình Secret Key UID (32 ký tự Hex) tại /admin/settings.",
        },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    // 1. Giải mã toàn bộ UID trước & gom danh sách serial_sku + uid để query batch (chống N+1)
    const errors: string[] = [];
    const seenUids = new Set<string>();
    const parsedRows: {
      rowIdx: number;
      uidCanonical: string;
      decodedSerial: string;
      serialSku: string;
      input: BatchItemInput;
    }[] = [];

    rawItems.forEach((item, idx) => {
      const rawUid = String(item.uid || "").trim();
      if (!rawUid) return;
      const decoded = unmask12(rawUid, secretKeyHex);
      if (!decoded.ok || !decoded.data) {
        errors.push(`Dòng ${idx + 1} (${rawUid}): ${decoded.error || "Mã UID không hợp lệ."}`);
        return;
      }
      const uidCanon = decoded.data.uidFormatted;
      if (seenUids.has(uidCanon)) {
        errors.push(`Dòng ${idx + 1} (${uidCanon}): Bị trùng lặp ngay trong file/danh sách nhập.`);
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

    // 2. Kiểm tra trùng UID đã tồn tại trong DB + tải trước Danh mục SKU Tem tương ứng
    const candidateUids = parsedRows.flatMap((r) => [
      r.uidCanonical,
      r.uidCanonical.replace(/-/g, ""),
    ]);
    const uniqueSkus = Array.from(new Set(parsedRows.map((r) => r.serialSku)));

    const [existingRes, catalogRes] = await Promise.all([
      supabase
        .from("device_warranties")
        .select("uid")
        .in("uid", candidateUids),
      supabase
        .from("uid_sku_catalog")
        .select(
          "serial_sku, product_name, description, image_url, warranty_months, brand, product_id, product:products(id, name, description, images_json, warranty_months)"
        )
        .in("serial_sku", uniqueSkus),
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
    const autoActivateAt = addDaysToDate(now, autoActivateDays);
    const startAt = mode === "pending_7d" ? autoActivateAt : now;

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

      const cat = catalogMap.get(row.serialSku.toUpperCase());
      if (cat) {
        matchedCatalogCount += 1;
      } else {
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
      const expiresAt = addMonthsToDate(startAt, months);
      const custName =
        String(row.input.customer_name || "").trim() ||
        defaultCustomerName ||
        (mode === "pending_7d" ? "Chờ khách kích hoạt" : "Khách hàng dự án / sỉ");
      const custPhone =
        normalizePhone(String(row.input.phone || "").trim()) || defaultPhone;
      const custAddress =
        String(row.input.address || "").trim() || defaultAddress;
      const itemNote = String(row.input.note || "").trim() || defaultNote;

      toInsert.push({
        uid: row.uidCanonical,
        product_id: cat?.product_id || null,
        product_name:
          String(row.input.product_name || "").trim() ||
          cat?.product_name ||
          `Thiết bị (SKU ${row.serialSku})`,
        product_description: cat?.description || null,
        product_image_url: cat?.image_url || null,
        brand: cat?.brand || "iohome",
        serial_sku: row.serialSku,
        decoded_serial: row.decodedSerial,
        customer_name: custName,
        phone: custPhone,
        address: custAddress,
        warranty_months: months,
        sold_at: now.toISOString(),
        auto_activate_at:
          mode === "pending_7d" ? autoActivateAt.toISOString() : null,
        activated_at: startAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        activation_source: "staff",
        status: mode === "pending_7d" ? "pending" : "active",
        note:
          itemNote ||
          (mode === "pending_7d"
            ? `Xuất bán hàng loạt bởi ${staff.profile.full_name} (tự kích hoạt sau ${autoActivateDays} ngày).`
            : `Kích hoạt hàng loạt bởi ${staff.profile.full_name}.`),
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

    return NextResponse.json({
      ok: true,
      insertedCount: inserted?.length || toInsert.length,
      matchedCatalogCount,
      unmatchedSkus: Array.from(unmatchedSkus),
      warranties: inserted || [],
      errors,
      message:
        `Đã xuất bán thành công ${inserted?.length || toInsert.length} mã UID` +
        ` (${matchedCatalogCount} mã tự khớp Danh mục SKU Tem)` +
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

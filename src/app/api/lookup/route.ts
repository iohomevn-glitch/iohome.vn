import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { maskPhone, normalizePhone } from "@/lib/format";
import { calculateWarrantyRemaining } from "@/lib/warranty";
import { canonicalizeUid, stripUidDashes } from "@/lib/uid-cipher";
import {
  autoActivateDueWarranties,
  resolveWarrantyProductsMap,
} from "@/lib/warranty-service";
import {
  jsonWithCors,
  normalizeBrand,
  optionsWithCors,
} from "@/lib/warranty-cors";
import type { DeviceWarranty } from "@/types/database";

export async function OPTIONS(request: Request) {
  return optionsWithCors(request);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get("tab") === "order" ? "order" : "warranty";
    const rawQuery = (searchParams.get("q") || "").trim();
    const rawBrandParam = (searchParams.get("brand") || "").trim().toLowerCase();
    const filterBrand =
      rawBrandParam === "aivision" || rawBrandParam === "ai-vision"
        ? "aivision"
        : rawBrandParam === "sefort"
        ? "sefort"
        : null;

    if (!rawQuery) {
      return jsonWithCors(
        request,
        { error: "Vui lòng nhập mã UID, mã đơn hàng hoặc số điện thoại." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const cleanPhone = normalizePhone(rawQuery);
    const upperCode = rawQuery.toUpperCase();

    if (tab === "order") {
      const [{ data: orders }, { data: batchRows }] = await Promise.all([
        supabase
          .from("orders")
          .select(
            "id, order_code, customer_name, phone, province, district, ward, payment_method, subtotal, discount_amount, shipping_fee, total_amount, voucher_code, shipping_carrier, tracking_code, status, created_at, items:order_items(id, product_name, variant_name, quantity, unit_price, is_addon)"
          )
          .or(`order_code.ilike.${upperCode},phone.eq.${cleanPhone}`)
          .neq("status", "void")
          .order("created_at", { ascending: false })
          .limit(15),
        // Tra cứu thêm các lô xuất bán sỉ / dự án theo đúng mã PO trong note hoặc theo SĐT
        supabase
          .from("device_warranties")
          .select(
            "id, uid, product_name, brand, customer_name, phone, address, warranty_months, sold_at, activated_at, expires_at, auto_activate_at, status, note, created_at"
          )
          .or(
            cleanPhone.length >= 9
              ? `note.ilike.${rawQuery},note.ilike.${rawQuery} |%,phone.eq.${cleanPhone}`
              : `note.ilike.${rawQuery},note.ilike.${rawQuery} |%`
          )
          .neq("status", "void")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      const safeOrders = (orders || []).map((o) => ({
        ...o,
        phone: maskPhone(o.phone),
      }));

      // Gom nhóm các thiết bị theo mã PO (phần trước dấu " | " trong note)
      const batchMap = new Map<
        string,
        {
          po_code: string;
          customer_name: string;
          phone: string;
          address: string | null;
          sold_at: string;
          devices: {
            id: string;
            uid: string;
            product_name: string;
            brand: string;
            warranty_months: number;
            activated_at: string;
            expires_at: string;
            status: string;
            remaining_label: string;
          }[];
        }
      >();

      for (const row of batchRows || []) {
        const poPart = String(row.note || "")
          .split(" | ")[0]
          .trim();
        if (!poPart) continue;
        // Nếu khách tìm theo mã PO (không phải SĐT), chỉ lấy đúng mã PO khớp
        if (
          cleanPhone.length < 9 &&
          poPart.toUpperCase() !== upperCode
        ) {
          continue;
        }
        const key = `${poPart.toUpperCase()}__${row.phone || ""}`;
        let grp = batchMap.get(key);
        if (!grp) {
          grp = {
            po_code: poPart,
            customer_name: row.customer_name,
            phone: row.phone ? maskPhone(row.phone) : "",
            address: row.address || null,
            sold_at: row.sold_at || row.created_at,
            devices: [],
          };
          batchMap.set(key, grp);
        }
        const rem = calculateWarrantyRemaining(
          row.expires_at,
          row.status,
          row.auto_activate_at
        );
        grp.devices.push({
          id: row.id,
          uid: row.uid,
          product_name: row.product_name,
          brand: row.brand || "iohome",
          warranty_months: row.warranty_months,
          activated_at: row.activated_at,
          expires_at: row.expires_at,
          status: row.status,
          remaining_label: rem.label,
        });
      }

      return jsonWithCors(request, {
        orders: safeOrders,
        po_orders: Array.from(batchMap.values()),
      });
    }

    // Tự động kích hoạt các thiết bị đã quá hạn 7 ngày chờ trước khi trả kết quả tra cứu
    await autoActivateDueWarranties();

    // Tab Bảo hành UID: hỗ trợ cả dạng KMQW-XTRZ-BNHP, KMQWXTRZBNHP, mã PO lô hàng hoặc SĐT
    const canonUid = canonicalizeUid(rawQuery);
    const rawUid = stripUidDashes(rawQuery);
    const orFilters = [
      `uid.ilike.${upperCode}`,
      `uid.ilike.${canonUid}`,
      `uid.ilike.${rawUid}`,
    ];
    if (rawQuery.length >= 4) {
      orFilters.push(`note.ilike.${rawQuery}`, `note.ilike.${rawQuery} |%`);
    }
    if (cleanPhone.length >= 9) {
      orFilters.push(`phone.eq.${cleanPhone}`);
    }

    let queryBuilder = supabase
      .from("device_warranties")
      .select("*")
      .or(orFilters.join(","))
      .order("created_at", { ascending: false })
      .limit(20);

    if (filterBrand) {
      queryBuilder = queryBuilder.eq("brand", normalizeBrand(filterBrand));
    }

    const { data: warranties } = await queryBuilder;
    const warrantyList = (warranties || []) as DeviceWarranty[];

    const productMetaMap = await resolveWarrantyProductsMap(warrantyList);

    const phoneSet = new Set<string>();
    for (const w of warrantyList) {
      if (w.phone) phoneSet.add(normalizePhone(w.phone));
    }

    // Truy vấn lịch sử phiếu dịch vụ (CHỈ lấy trường công khai, ẨN hoàn toàn internal_note)
    let tickets: {
      id: string;
      ticket_code: string;
      type: string;
      uids_json: string[];
      issue_description: string | null;
      resolution_note: string | null;
      technician_name: string | null;
      scheduled_at: string | null;
      completed_at: string | null;
      status: string;
      before_images_json: string[];
      after_images_json: string[];
      created_at: string;
    }[] = [];

    if (warrantyList.length > 0 && phoneSet.size > 0) {
      const phonesArr = Array.from(phoneSet).filter(Boolean);
      if (phonesArr.length > 0) {
        const { data: ticketRows } = await supabase
          .from("service_tickets")
          .select(
            "id, ticket_code, type, uids_json, issue_description, resolution_note, technician_name, scheduled_at, completed_at, status, before_images_json, after_images_json, created_at"
          )
          .in("phone", phonesArr)
          .neq("status", "cancelled")
          .order("completed_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .limit(50);

        tickets = (ticketRows || []) as typeof tickets;
      }
    }

    const enriched = warrantyList.map((w) => {
      const relatedUids = [w.uid, w.replaced_from_uid, w.replaced_by_uid].filter(
        Boolean
      ) as string[];
      const history = tickets.filter((t) => {
        const tUids = Array.isArray(t.uids_json) ? t.uids_json : [];
        return tUids.some((u) =>
          relatedUids.some(
            (r) => stripUidDashes(r) === stripUidDashes(String(u))
          )
        );
      });

      const meta = productMetaMap.get(w.id);

      return {
        id: w.id,
        uid: w.uid,
        brand: meta?.brand || w.brand || "iohome",
        product_name: w.product_name,
        product_description: meta?.product_description || null,
        product_image_url: meta?.product_image_url || null,
        product_slug: meta?.product_slug || null,
        customer_name: w.customer_name,
        phone: w.phone ? maskPhone(w.phone) : "",
        warranty_months: w.warranty_months,
        activated_at: w.activated_at,
        expires_at: w.expires_at,
        sold_at: w.sold_at || null,
        auto_activate_at: w.auto_activate_at || null,
        activation_source: w.activation_source || "staff",
        status: w.status,
        replaced_by_uid: w.replaced_by_uid,
        replaced_from_uid: w.replaced_from_uid,
        remaining: calculateWarrantyRemaining(
          w.expires_at,
          w.status,
          w.auto_activate_at
        ),
        history,
      };
    });

    return jsonWithCors(request, { warranties: enriched });
  } catch (err) {
    console.error("[GET /api/lookup]", err);
    return jsonWithCors(
      request,
      { error: "Lỗi tra cứu dữ liệu, vui lòng thử lại." },
      { status: 500 }
    );
  }
}

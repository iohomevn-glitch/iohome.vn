import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { maskPhone, normalizePhone } from "@/lib/format";
import { calculateWarrantyRemaining } from "@/lib/warranty";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get("tab") === "order" ? "order" : "warranty";
    const rawQuery = (searchParams.get("q") || "").trim();

    if (!rawQuery) {
      return NextResponse.json(
        { error: "Vui lòng nhập mã UID, mã đơn hàng hoặc số điện thoại." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const cleanPhone = normalizePhone(rawQuery);
    const upperCode = rawQuery.toUpperCase();

    if (tab === "order") {
      const { data: orders } = await supabase
        .from("orders")
        .select(
          "id, order_code, customer_name, phone, province, district, ward, payment_method, subtotal, discount_amount, shipping_fee, total_amount, voucher_code, shipping_carrier, tracking_code, status, created_at, items:order_items(id, product_name, variant_name, quantity, unit_price, is_addon)"
        )
        .or(`order_code.ilike.${upperCode},phone.eq.${cleanPhone}`)
        .neq("status", "void")
        .order("created_at", { ascending: false })
        .limit(15);

      const safeOrders = (orders || []).map((o) => ({
        ...o,
        phone: maskPhone(o.phone),
      }));

      return NextResponse.json({ orders: safeOrders });
    }

    // Tab Bảo hành UID: tìm theo UID hoặc SĐT
    const { data: warranties } = await supabase
      .from("device_warranties")
      .select("*")
      .or(`uid.ilike.${upperCode},phone.eq.${cleanPhone}`)
      .order("created_at", { ascending: false })
      .limit(20);

    const warrantyList = warranties || [];
    const uidSet = new Set<string>();
    const phoneSet = new Set<string>();

    for (const w of warrantyList) {
      uidSet.add(w.uid);
      if (w.replaced_from_uid) uidSet.add(w.replaced_from_uid);
      if (w.replaced_by_uid) uidSet.add(w.replaced_by_uid);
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

    if (warrantyList.length > 0) {
      const phonesArr = Array.from(phoneSet);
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

    const enriched = warrantyList.map((w) => {
      const relatedUids = [w.uid, w.replaced_from_uid, w.replaced_by_uid].filter(
        Boolean
      ) as string[];
      const history = tickets.filter((t) => {
        const tUids = Array.isArray(t.uids_json) ? t.uids_json : [];
        return tUids.some((u) =>
          relatedUids.some((r) => r.toUpperCase() === String(u).toUpperCase())
        );
      });

      return {
        id: w.id,
        uid: w.uid,
        product_name: w.product_name,
        customer_name: w.customer_name,
        phone: maskPhone(w.phone),
        warranty_months: w.warranty_months,
        activated_at: w.activated_at,
        expires_at: w.expires_at,
        status: w.status,
        replaced_by_uid: w.replaced_by_uid,
        replaced_from_uid: w.replaced_from_uid,
        remaining: calculateWarrantyRemaining(w.expires_at, w.status),
        history,
      };
    });

    return NextResponse.json({ warranties: enriched });
  } catch (err) {
    console.error("[GET /api/lookup]", err);
    return NextResponse.json(
      { error: "Lỗi tra cứu dữ liệu, vui lòng thử lại." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatVnd, generateBusinessCode, normalizePhone } from "@/lib/format";
import { buildOrderAuditEntry } from "@/lib/order-audit";
import type { OrderStatus } from "@/types/database";

interface ManualOrderItemInput {
  product_id?: string | null;
  product_name?: string;
  variant_name?: string | null;
  quantity?: number | string;
  unit_price?: number | string;
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền tạo đơn hàng / đơn PO." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const customerName = String(body.customer_name || "").trim();
    const phone = normalizePhone(String(body.phone || "").trim());
    const addressDetail = String(body.address_detail || "").trim() || "Tại cửa hàng / Dự án";
    const province = String(body.province || "").trim() || "";
    const district = String(body.district || "").trim() || "";
    const ward = String(body.ward || "").trim() || "";
    const note = String(body.note || "").trim() || null;
    const paymentMethod = body.payment_method === "vietqr" ? "vietqr" : "cod";
    const status: OrderStatus = [
      "new",
      "confirmed",
      "shipping",
      "delivered",
    ].includes(body.status)
      ? (body.status as OrderStatus)
      : "confirmed";

    const rawItems: ManualOrderItemInput[] = Array.isArray(body.items)
      ? body.items
      : [];

    if (!customerName) {
      return NextResponse.json(
        { error: "Vui lòng nhập Tên khách hàng / Đơn vị." },
        { status: 400 }
      );
    }
    if (phone && phone.length < 9) {
      return NextResponse.json(
        { error: "Số điện thoại không hợp lệ (cần từ 9 số trở lên, hoặc bỏ trống nếu PO chưa có SĐT)." },
        { status: 400 }
      );
    }

    const validItems = rawItems
      .map((it) => ({
        product_id: it.product_id ? String(it.product_id) : null,
        product_name: String(it.product_name || "").trim(),
        variant_name: String(it.variant_name || "").trim() || null,
        quantity: Math.max(1, Number(it.quantity) || 1),
        unit_price: Math.max(0, Number(it.unit_price) || 0),
        is_addon: false,
      }))
      .filter((it) => it.product_name.length > 0);

    if (validItems.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập ít nhất 1 sản phẩm / phụ kiện trong đơn." },
        { status: 400 }
      );
    }

    const orderCode =
      String(body.order_code || "").trim().toUpperCase() ||
      generateBusinessCode("DH");

    const supabase = createSupabaseAdminClient();
    const { data: existing } = await supabase
      .from("orders")
      .select("id")
      .ilike("order_code", orderCode)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error: `Mã đơn "${orderCode}" đã tồn tại. Hãy dùng nút "+ Thêm món" ngay trên đơn đó để bổ sung thêm sản phẩm.`,
        },
        { status: 409 }
      );
    }

    const subtotal = validItems.reduce(
      (sum, it) => sum + it.unit_price * it.quantity,
      0
    );
    const shippingFee = Math.max(0, Number(body.shipping_fee) || 0);
    const discountAmount = Math.max(0, Number(body.discount_amount) || 0);
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

    const rawOrderDate = String(body.order_date || "").trim();
    const parsedOrderDate =
      /^\d{4}-\d{2}-\d{2}$/.test(rawOrderDate)
        ? new Date(`${rawOrderDate}T09:00:00+07:00`)
        : null;

    const insertPayload: Record<string, unknown> = {
      order_code: orderCode,
      customer_name: customerName,
      phone,
      province,
      district,
      ward,
      address_detail: addressDetail,
      note,
      payment_method: paymentMethod,
      subtotal,
      discount_amount: discountAmount,
      shipping_fee: shippingFee,
      total_amount: totalAmount,
      status,
      status_history_json: [
        buildOrderAuditEntry({
          actor: {
            userId: admin.userId,
            email: admin.email,
            fullName: admin.profile.full_name,
          },
          action: "Tạo đơn hàng / PO",
          from: null,
          to: status,
          note: `${validItems.length} dòng sản phẩm • Tổng ${formatVnd(totalAmount)}`,
        }),
      ],
    };
    if (parsedOrderDate && !Number.isNaN(parsedOrderDate.getTime())) {
      insertPayload.created_at = parsedOrderDate.toISOString();
    }

    const { data: createdOrder, error: orderErr } = await supabase
      .from("orders")
      .insert(insertPayload)
      .select("*")
      .single();

    if (orderErr || !createdOrder) {
      return NextResponse.json(
        { error: orderErr?.message || "Không thể tạo đơn hàng." },
        { status: 400 }
      );
    }

    const { data: createdItems, error: itemsErr } = await supabase
      .from("order_items")
      .insert(
        validItems.map((it) => ({
          order_id: createdOrder.id,
          product_id: it.product_id,
          variant_id: null,
          product_name: it.product_name,
          variant_name: it.variant_name,
          quantity: it.quantity,
          unit_price: it.unit_price,
          is_addon: false,
        }))
      )
      .select("*");

    if (itemsErr) {
      return NextResponse.json({ error: itemsErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      order: { ...createdOrder, items: createdItems || [] },
      message: `Đã tạo đơn ${orderCode} (${validItems.length} dòng sản phẩm) thành công!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tạo đơn hàng." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateBusinessCode } from "@/lib/format";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền tạo phiếu thu cho đơn hàng." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const amount = Math.round(Number(body.amount) || 0);
    const paymentMethod = body.payment_method === "cash" ? "cash" : "vietqr";
    const markPaidNow = Boolean(body.mark_paid_now);
    const customNote = String(body.note || "").trim();

    if (amount <= 0) {
      return NextResponse.json(
        { error: "Số tiền thu phải lớn hơn 0đ." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .eq("id", id)
      .single();

    if (orderErr || !order) {
      return NextResponse.json(
        { error: "Không tìm thấy đơn hàng / PO." },
        { status: 404 }
      );
    }

    if (order.status === "void") {
      return NextResponse.json(
        { error: "Đơn hàng đã bị hủy (void), không thể tạo phiếu thu." },
        { status: 400 }
      );
    }

    // Đếm các phiếu thu trước đó (không void) để đặt tên đợt rõ ràng
    const { data: prevReceipts } = await supabase
      .from("receipts")
      .select("id, total_amount, status")
      .eq("order_id", order.id)
      .neq("status", "void");

    const orderTotal = Number(order.total_amount || 0);
    const alreadyPaid = (prevReceipts || [])
      .filter((r) => r.status === "paid")
      .reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const installmentNo = (prevReceipts || []).length + 1;

    const isFullAtOnce = alreadyPaid === 0 && amount >= orderTotal && orderTotal > 0;
    const isFinalBalance =
      alreadyPaid > 0 && alreadyPaid + amount >= orderTotal && orderTotal > 0;

    const defaultLabel = isFullAtOnce
      ? `Thanh toán đơn hàng ${order.order_code}`
      : isFinalBalance
      ? `Thanh toán phần còn lại (Đợt ${installmentNo}) — ${order.order_code}`
      : `Đặt cọc / Thanh toán đợt ${installmentNo} — ${order.order_code}`;

    const finalNote = customNote || defaultLabel;

    // Nếu thu đủ 100% 1 lần thì liệt kê chi tiết sản phẩm trên phiếu thu; nếu thu theo đợt/cọc thì ghi rõ đợt + số tiền đợt đó
    const rawItems = Array.isArray(order.items) ? order.items : [];
    const itemsJson =
      isFullAtOnce && rawItems.length > 0
        ? rawItems.map(
            (it: {
              product_name: string;
              variant_name?: string | null;
              quantity: number;
              unit_price: number;
            }) => ({
              name: `${it.product_name}${it.variant_name ? ` (${it.variant_name})` : ""}`,
              qty: Number(it.quantity) || 1,
              unit_price: Number(it.unit_price) || 0,
            })
          )
        : [{ name: finalNote, qty: 1, unit_price: amount }];

    const cleanAddress = [
      order.address_detail,
      order.ward,
      order.district,
      order.province,
    ]
      .filter((s) => s && String(s).trim())
      .join(", ");

    const nowIso = new Date().toISOString();

    const { data: created, error: insErr } = await supabase
      .from("receipts")
      .insert({
        receipt_code: generateBusinessCode("PT"),
        order_id: order.id,
        customer_name: order.customer_name,
        phone: order.phone || "",
        address: cleanAddress || null,
        items_json: itemsJson,
        total_amount: amount,
        payment_method: paymentMethod,
        status: markPaidNow ? "paid" : "unpaid",
        paid_at: markPaidNow ? nowIso : null,
        note: finalNote,
        created_by: admin.userId,
      })
      .select(
        "id, receipt_code, order_id, total_amount, payment_method, status, paid_at, note, public_token, created_at"
      )
      .single();

    if (insErr || !created) {
      return NextResponse.json(
        { error: insErr?.message || "Không thể tạo phiếu thu." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      receipt: created,
      message: markPaidNow
        ? `Đã ghi nhận thu ${amount.toLocaleString("vi-VN")}đ (${created.receipt_code}) cho đơn ${order.order_code}!`
        : `Đã tạo phiếu thu ${created.receipt_code} (${amount.toLocaleString("vi-VN")}đ) kèm link VietQR 24h!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tạo phiếu thu." },
      { status: 500 }
    );
  }
}

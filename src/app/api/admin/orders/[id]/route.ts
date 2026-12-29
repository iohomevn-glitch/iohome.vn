import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { dispatchCarrierShipment } from "@/lib/shipping";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Chỉ Admin được cập nhật đơn hàng." }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    const { data: order, error: fetchErr } = await supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .eq("id", id)
      .single();

    if (fetchErr || !order) {
      return NextResponse.json({ error: "Không tìm thấy đơn hàng." }, { status: 404 });
    }

    // Soft-void đơn hàng (tuyệt đối không xóa cứng)
    if (body.action === "void") {
      const voidNote = String(body.void_note || "").trim();
      if (!voidNote) {
        return NextResponse.json(
          { error: "Bắt buộc nhập lý do hủy (soft-void) đơn hàng." },
          { status: 400 }
        );
      }
      const { data: updated, error } = await supabase
        .from("orders")
        .update({
          status: "void",
          void_at: new Date().toISOString(),
          void_note: voidNote,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ order: updated, message: "Đã soft-void đơn hàng." });
    }

    // Đẩy vận đơn sang GHN / GHTK (nếu đã cấu hình API token)
    if (body.action === "push_carrier") {
      const carrier = body.carrier === "ghtk" ? "ghtk" : "ghn";
      const { data: settings } = await supabase
        .from("settings")
        .select("shipping_api_token, shipping_shop_id")
        .eq("id", 1)
        .single();

      const res = await dispatchCarrierShipment(
        carrier,
        {
          orderCode: order.order_code,
          customerName: order.customer_name,
          phone: order.phone,
          province: order.province,
          district: order.district,
          ward: order.ward,
          addressDetail: order.address_detail,
          weightGram: 500,
          codAmount: order.payment_method === "cod" ? Number(order.total_amount) : 0,
          note: order.note || undefined,
        },
        {
          apiToken: settings?.shipping_api_token,
          shopId: settings?.shipping_shop_id,
        }
      );

      if (!res.success) {
        return NextResponse.json({ error: res.message }, { status: 400 });
      }

      const { data: updated } = await supabase
        .from("orders")
        .update({
          shipping_carrier: res.carrier,
          tracking_code: res.trackingCode || order.tracking_code,
          status: order.status === "new" ? "shipping" : order.status,
        })
        .eq("id", id)
        .select("*")
        .single();

      return NextResponse.json({ order: updated, message: res.message });
    }

    // Cập nhật thông thường (trạng thái, đơn vị vận chuyển, mã vận đơn)
    const updates: Record<string, unknown> = {};
    if (
      typeof body.status === "string" &&
      ["new", "confirmed", "shipping", "completed", "cancelled"].includes(body.status)
    ) {
      if (order.status === "void") {
        return NextResponse.json(
          { error: "Đơn hàng đã bị void, không thể đổi trạng thái." },
          { status: 400 }
        );
      }
      updates.status = body.status;
    }
    if (typeof body.shipping_carrier === "string") {
      updates.shipping_carrier = body.shipping_carrier.trim() || null;
    }
    if (typeof body.tracking_code === "string") {
      updates.tracking_code = body.tracking_code.trim() || null;
    }

    const { data: updated, error } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ order: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật đơn hàng." },
      { status: 500 }
    );
  }
}

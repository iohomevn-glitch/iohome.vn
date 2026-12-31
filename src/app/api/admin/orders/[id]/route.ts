import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { dispatchCarrierShipment } from "@/lib/shipping";
import { formatVnd } from "@/lib/format";
import {
  appendOrderHistory,
  buildOrderAuditEntry,
  getOrderPaidAmount,
  ORDER_STATUS_META,
} from "@/lib/order-audit";
import type { OrderStatus } from "@/types/database";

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

    const actor = {
      userId: admin.userId,
      email: admin.email,
      fullName: admin.profile.full_name,
    };

    // Thêm sản phẩm / phụ kiện bán kèm vào đơn hàng / PO có sẵn
    if (body.action === "add_items") {
      if (order.status === "void") {
        return NextResponse.json(
          { error: "Đơn hàng đã bị void, không thể thêm sản phẩm." },
          { status: 400 }
        );
      }
      const rawNew: {
        product_id?: string | null;
        product_name?: string;
        variant_name?: string | null;
        quantity?: number | string;
        unit_price?: number | string;
      }[] = Array.isArray(body.items) ? body.items : [];

      const validNew = rawNew
        .map((it) => ({
          order_id: order.id,
          product_id: it.product_id ? String(it.product_id) : null,
          variant_id: null,
          product_name: String(it.product_name || "").trim(),
          variant_name: String(it.variant_name || "").trim() || null,
          quantity: Math.max(1, Number(it.quantity) || 1),
          unit_price: Math.max(0, Number(it.unit_price) || 0),
          is_addon: false,
        }))
        .filter((it) => it.product_name.length > 0);

      if (validNew.length === 0) {
        return NextResponse.json(
          { error: "Vui lòng nhập ít nhất 1 tên sản phẩm / phụ kiện cần thêm." },
          { status: 400 }
        );
      }

      const { error: insErr } = await supabase
        .from("order_items")
        .insert(validNew);
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 400 });
      }

      // Tính lại tổng tiền đơn hàng từ toàn bộ order_items
      const { data: allItems } = await supabase
        .from("order_items")
        .select("*")
        .eq("order_id", order.id);

      const newSubtotal = (allItems || []).reduce(
        (sum, it) => sum + Number(it.unit_price || 0) * Number(it.quantity || 1),
        0
      );
      const newTotal = Math.max(
        0,
        newSubtotal -
          Number(order.discount_amount || 0) +
          Number(order.shipping_fee || 0)
      );

      // Nếu đơn trước đó đã Hoàn thành nhưng thêm món làm tổng vượt quá số đã thu -> lùi về Đã giao (Chờ thu)
      const currentStatus = order.status as OrderStatus;
      let nextStatus: OrderStatus = currentStatus;
      if (currentStatus === "completed" && newTotal > 0) {
        const paidSum = await getOrderPaidAmount(supabase, order.id);
        if (paidSum < newTotal) {
          nextStatus = "delivered";
        }
      }

      const nextHistory = appendOrderHistory(
        order.status_history_json,
        buildOrderAuditEntry({
          actor,
          action: "Thêm sản phẩm vào đơn",
          from: currentStatus,
          to: nextStatus,
          note: `Thêm ${validNew.length} dòng • Tổng đơn mới: ${formatVnd(newTotal)}`,
        })
      );

      const { data: updated, error: updErr } = await supabase
        .from("orders")
        .update({
          subtotal: newSubtotal,
          total_amount: newTotal,
          status: nextStatus,
          status_history_json: nextHistory,
        })
        .eq("id", order.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      return NextResponse.json({
        order: { ...updated, items: allItems || [] },
        message: `Đã thêm ${validNew.length} sản phẩm/phụ kiện vào đơn ${order.order_code}!`,
      });
    }

    // Chỉnh sửa danh sách sản phẩm, số lượng, đơn giá, phí ship, giảm giá & thông tin đơn hàng (Chỉ Admin)
    if (body.action === "update_order") {
      if (order.status === "void") {
        return NextResponse.json(
          { error: "Đơn hàng đã bị void, không thể chỉnh sửa." },
          { status: 400 }
        );
      }

      const rawItems: {
        id?: string;
        product_id?: string | null;
        product_name?: string;
        variant_name?: string | null;
        quantity?: number | string;
        unit_price?: number | string;
        is_addon?: boolean;
      }[] = Array.isArray(body.items) ? body.items : [];

      const validItems = rawItems
        .map((it) => ({
          id: it.id ? String(it.id) : undefined,
          order_id: order.id,
          product_id: it.product_id ? String(it.product_id) : null,
          variant_id: null,
          product_name: String(it.product_name || "").trim(),
          variant_name: String(it.variant_name || "").trim() || null,
          quantity: Math.max(1, Number(it.quantity) || 1),
          unit_price: Math.max(0, Number(it.unit_price) || 0),
          is_addon: Boolean(it.is_addon),
        }))
        .filter((it) => it.product_name.length > 0);

      if (validItems.length === 0) {
        return NextResponse.json(
          { error: "Đơn hàng cần có ít nhất 1 sản phẩm / phụ kiện." },
          { status: 400 }
        );
      }

      const existingIds = new Set<string>(
        (Array.isArray(order.items) ? order.items : []).map(
          (x: { id: string }) => String(x.id)
        )
      );
      const keptIds = new Set(
        validItems
          .map((x) => x.id)
          .filter((itemId): itemId is string => Boolean(itemId && existingIds.has(itemId)))
      );

      // Xóa các dòng item đã bị Admin bỏ khỏi đơn (chỉ order_items của đơn này, không bao giờ xóa đơn)
      const idsToRemove = Array.from(existingIds).filter((eid) => !keptIds.has(eid));
      if (idsToRemove.length > 0) {
        const { error: delErr } = await supabase
          .from("order_items")
          .delete()
          .eq("order_id", order.id)
          .in("id", idsToRemove);
        if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 400 });
        }
      }

      // Cập nhật các dòng cũ & chèn các dòng mới
      for (const item of validItems) {
        if (item.id && keptIds.has(item.id)) {
          const { error: uErr } = await supabase
            .from("order_items")
            .update({
              product_id: item.product_id,
              product_name: item.product_name,
              variant_name: item.variant_name,
              quantity: item.quantity,
              unit_price: item.unit_price,
            })
            .eq("id", item.id)
            .eq("order_id", order.id);
          if (uErr) {
            return NextResponse.json({ error: uErr.message }, { status: 400 });
          }
        } else {
          const { error: iErr } = await supabase.from("order_items").insert({
            order_id: order.id,
            product_id: item.product_id,
            variant_id: null,
            product_name: item.product_name,
            variant_name: item.variant_name,
            quantity: item.quantity,
            unit_price: item.unit_price,
            is_addon: false,
          });
          if (iErr) {
            return NextResponse.json({ error: iErr.message }, { status: 400 });
          }
        }
      }

      const { data: allItems } = await supabase
        .from("order_items")
        .select("*")
        .eq("order_id", order.id);

      const newSubtotal = (allItems || []).reduce(
        (sum, it) => sum + Number(it.unit_price || 0) * Number(it.quantity || 1),
        0
      );
      const nextShipping =
        body.shipping_fee !== undefined && body.shipping_fee !== ""
          ? Math.max(0, Number(body.shipping_fee) || 0)
          : Number(order.shipping_fee || 0);
      const nextDiscount =
        body.discount_amount !== undefined && body.discount_amount !== ""
          ? Math.max(0, Number(body.discount_amount) || 0)
          : Number(order.discount_amount || 0);
      const newTotal = Math.max(0, newSubtotal - nextDiscount + nextShipping);

      const currentStatus = order.status as OrderStatus;
      let nextStatus: OrderStatus = currentStatus;
      if (currentStatus === "completed" && newTotal > 0) {
        const paidSum = await getOrderPaidAmount(supabase, order.id);
        if (paidSum < newTotal) {
          nextStatus = "delivered";
        }
      }

      const orderPatch: Record<string, unknown> = {
        subtotal: newSubtotal,
        shipping_fee: nextShipping,
        discount_amount: nextDiscount,
        total_amount: newTotal,
        status: nextStatus,
        status_history_json: appendOrderHistory(
          order.status_history_json,
          buildOrderAuditEntry({
            actor,
            action: "Chỉnh sửa đơn & giá",
            from: currentStatus,
            to: nextStatus,
            note: `${validItems.length} dòng • Tổng ${formatVnd(order.total_amount)} → ${formatVnd(newTotal)}`,
          })
        ),
      };
      if (typeof body.customer_name === "string" && body.customer_name.trim()) {
        orderPatch.customer_name = body.customer_name.trim();
      }
      if (typeof body.phone === "string" && body.phone.trim()) {
        orderPatch.phone = body.phone.trim().replace(/[^\d+]/g, "");
      }
      if (typeof body.address_detail === "string") {
        orderPatch.address_detail = body.address_detail.trim();
      }
      if (typeof body.note === "string") {
        orderPatch.note = body.note.trim() || null;
      }

      const { data: updated, error: updErr } = await supabase
        .from("orders")
        .update(orderPatch)
        .eq("id", order.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      return NextResponse.json({
        order: { ...updated, items: allItems || [] },
        message: `Đã cập nhật giá & danh sách sản phẩm cho đơn ${order.order_code}!`,
      });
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
          status_history_json: appendOrderHistory(
            order.status_history_json,
            buildOrderAuditEntry({
              actor,
              action: "Hủy mềm (Soft-Void)",
              from: order.status as OrderStatus,
              to: "void",
              note: voidNote,
            })
          ),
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

      const nextCarrierStatus: OrderStatus =
        order.status === "new" || order.status === "confirmed"
          ? "shipping"
          : (order.status as OrderStatus);

      const { data: updated } = await supabase
        .from("orders")
        .update({
          shipping_carrier: res.carrier,
          tracking_code: res.trackingCode || order.tracking_code,
          status: nextCarrierStatus,
          status_history_json: appendOrderHistory(
            order.status_history_json,
            buildOrderAuditEntry({
              actor,
              action: `Đẩy vận đơn ${res.carrier}`,
              from: order.status as OrderStatus,
              to: nextCarrierStatus,
              note: res.trackingCode ? `Mã vận đơn: ${res.trackingCode}` : null,
            })
          ),
        })
        .eq("id", id)
        .select("*")
        .single();

      return NextResponse.json({ order: updated, message: res.message });
    }

    // Cập nhật thông thường (trạng thái, đơn vị vận chuyển, mã vận đơn)
    const updates: Record<string, unknown> = {};
    const currentStatus = order.status as OrderStatus;
    let nextStatus: OrderStatus = currentStatus;

    if (
      typeof body.status === "string" &&
      ["new", "confirmed", "shipping", "delivered", "completed", "cancelled"].includes(
        body.status
      )
    ) {
      if (order.status === "void") {
        return NextResponse.json(
          { error: "Đơn hàng đã bị void, không thể đổi trạng thái." },
          { status: 400 }
        );
      }

      // Khóa chặt: chỉ cho phép chuyển sang 'Hoàn thành' khi đơn đã thu đủ 100% qua Phiếu thu
      if (body.status === "completed") {
        const orderTotal = Number(order.total_amount || 0);
        if (orderTotal > 0) {
          const paidSum = await getOrderPaidAmount(supabase, order.id);
          if (paidSum < orderTotal) {
            return NextResponse.json(
              {
                error: `Đơn ${order.order_code} mới thực thu ${formatVnd(
                  paidSum
                )} / ${formatVnd(orderTotal)} (còn nợ ${formatVnd(
                  orderTotal - paidSum
                )}). Chưa thể chuyển sang "Hoàn thành" — hãy chọn "Đã giao (Chờ thu)" hoặc bấm xác nhận Đã thu phiếu thu trước!`,
              },
              { status: 400 }
            );
          }
        }
      }

      nextStatus = body.status as OrderStatus;
      updates.status = nextStatus;
    }
    if (typeof body.shipping_carrier === "string") {
      updates.shipping_carrier = body.shipping_carrier.trim() || null;
    }
    if (typeof body.tracking_code === "string") {
      updates.tracking_code = body.tracking_code.trim() || null;
    }

    const statusChanged = nextStatus !== currentStatus;
    const carrierChanged =
      (updates.shipping_carrier !== undefined &&
        updates.shipping_carrier !== order.shipping_carrier) ||
      (updates.tracking_code !== undefined &&
        updates.tracking_code !== order.tracking_code);

    if (statusChanged || carrierChanged) {
      const actionLabel = statusChanged
        ? `Đổi trạng thái → ${ORDER_STATUS_META[nextStatus]?.label || nextStatus}`
        : "Cập nhật vận đơn";
      const noteParts: string[] = [];
      if (typeof body.status_note === "string" && body.status_note.trim()) {
        noteParts.push(body.status_note.trim());
      }
      if (carrierChanged && updates.tracking_code) {
        noteParts.push(
          `${updates.shipping_carrier || order.shipping_carrier || "Vận đơn"}: ${updates.tracking_code}`
        );
      }

      updates.status_history_json = appendOrderHistory(
        order.status_history_json,
        buildOrderAuditEntry({
          actor,
          action: actionLabel,
          from: currentStatus,
          to: nextStatus,
          note: noteParts.join(" • ") || null,
        })
      );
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

import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatVnd } from "@/lib/format";
import { syncOrderStatusWithPayments } from "@/lib/order-audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  const isAdmin = staff.profile.role === "admin";

  try {
    const body = await request.json();
    const action = String(body.action || "");
    const supabase = createSupabaseAdminClient();

    const { data: receipt, error: fetchErr } = await supabase
      .from("receipts")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !receipt) {
      return NextResponse.json({ error: "Không tìm thấy phiếu thu." }, { status: 404 });
    }

    // Kiểm tra quyền của Thợ
    if (!isAdmin) {
      let ownsReceipt = receipt.created_by === staff.userId;
      if (!ownsReceipt && receipt.ticket_id) {
        const { data: ticket } = await supabase
          .from("service_tickets")
          .select("technician_id")
          .eq("id", receipt.ticket_id)
          .single();
        ownsReceipt = ticket?.technician_id === staff.userId;
      }

      if (!ownsReceipt) {
        return NextResponse.json(
          { error: "Bạn không có quyền thao tác phiếu thu này." },
          { status: 403 }
        );
      }

      if (action === "report_cash") {
        if (receipt.status !== "unpaid") {
          return NextResponse.json(
            { error: "Chỉ có thể báo thu tiền mặt cho phiếu đang chờ thanh toán." },
            { status: 400 }
          );
        }
        const { data: updated, error } = await supabase
          .from("receipts")
          .update({ status: "cash_reported", payment_method: "cash" })
          .eq("id", id)
          .select("*")
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({
          receipt: updated,
          message: "Đã báo thu tiền mặt! Đang chờ Admin xác nhận.",
        });
      }

      if (action === "switch_vietqr") {
        if (receipt.status !== "unpaid") {
          return NextResponse.json(
            { error: "Phiếu đã xử lý, không thể đổi phương thức." },
            { status: 400 }
          );
        }
        const { data: updated, error } = await supabase
          .from("receipts")
          .update({ payment_method: "vietqr" })
          .eq("id", id)
          .select("*")
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ receipt: updated });
      }

      return NextResponse.json(
        { error: "Kỹ thuật viên không có quyền thực hiện thao tác này." },
        { status: 403 }
      );
    }

    // === Quyền ADMIN ===
    if (action === "mark_paid") {
      if (receipt.status === "void") {
        return NextResponse.json(
          { error: "Phiếu thu đã hủy (void), không thể xác nhận thu tiền." },
          { status: 400 }
        );
      }
      const method = body.payment_method === "cash" ? "cash" : "vietqr";
      const { data: updated, error } = await supabase
        .from("receipts")
        .update({
          status: "paid",
          payment_method: method,
          paid_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      let orderStatusAfter: string | null = null;
      let orderChanged = false;
      if (updated.order_id) {
        const syncRes = await syncOrderStatusWithPayments({
          supabase,
          orderId: updated.order_id,
          actor: {
            userId: staff.userId,
            email: staff.email,
            fullName: staff.profile.full_name,
          },
          triggerAction: `Xác nhận thu tiền (${updated.receipt_code})`,
          triggerNote: `${formatVnd(updated.total_amount)} (${
            method === "cash" ? "Tiền mặt" : "VietQR"
          })`,
        });
        if (syncRes) {
          orderStatusAfter = syncRes.nextStatus;
          orderChanged = syncRes.changed;
        }
      }

      return NextResponse.json({
        receipt: updated,
        order_status: orderStatusAfter,
        message:
          orderChanged && orderStatusAfter === "completed"
            ? "Đã xác nhận thu tiền thành công — đơn hàng đã tự động chuyển sang Hoàn thành!"
            : "Đã xác nhận thu tiền thành công.",
      });
    }

    if (action === "extend_24h") {
      const nextExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const { data: updated, error } = await supabase
        .from("receipts")
        .update({ link_expires_at: nextExpires })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ receipt: updated, message: "Đã gia hạn link phiếu thu thêm 24 giờ." });
    }

    if (action === "void") {
      const voidNote = String(body.void_note || "").trim();
      if (!voidNote) {
        return NextResponse.json(
          { error: "Bắt buộc nhập lý do hủy phiếu thu (soft-void)." },
          { status: 400 }
        );
      }
      const { data: updated, error } = await supabase
        .from("receipts")
        .update({
          status: "void",
          void_at: new Date().toISOString(),
          void_note: voidNote,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      let orderStatusAfter: string | null = null;
      let orderChanged = false;
      if (updated.order_id) {
        const syncRes = await syncOrderStatusWithPayments({
          supabase,
          orderId: updated.order_id,
          actor: {
            userId: staff.userId,
            email: staff.email,
            fullName: staff.profile.full_name,
          },
          triggerAction: `Hủy phiếu thu (${updated.receipt_code})`,
          triggerNote: `${formatVnd(updated.total_amount)} — Lý do: ${voidNote}`,
        });
        if (syncRes) {
          orderStatusAfter = syncRes.nextStatus;
          orderChanged = syncRes.changed;
        }
      }

      return NextResponse.json({
        receipt: updated,
        order_status: orderStatusAfter,
        message:
          orderChanged && orderStatusAfter === "delivered"
            ? "Đã hủy mềm phiếu thu — đơn hàng đã tự động lùi về Đã giao (Chờ thu)."
            : "Đã hủy mềm (soft-void) phiếu thu.",
      });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật phiếu thu." },
      { status: 500 }
    );
  }
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { formatVnd } from "@/lib/format";
import type { OrderAuditLogEntry, OrderStatus } from "@/types/database";

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; shortLabel: string; cls: string }
> = {
  new: {
    label: "Mới đặt",
    shortLabel: "Mới đặt",
    cls: "bg-blue-100 text-blue-800",
  },
  confirmed: {
    label: "Đã xác nhận",
    shortLabel: "Đã xác nhận",
    cls: "bg-indigo-100 text-indigo-800",
  },
  shipping: {
    label: "Đang giao",
    shortLabel: "Đang giao",
    cls: "bg-amber-100 text-amber-800",
  },
  delivered: {
    label: "Đã giao (Chờ thu)",
    shortLabel: "Đã giao — Chờ thu",
    cls: "bg-orange-100 text-orange-800",
  },
  completed: {
    label: "Hoàn thành",
    shortLabel: "Hoàn thành",
    cls: "bg-emerald-100 text-emerald-800",
  },
  cancelled: {
    label: "Đã hủy",
    shortLabel: "Đã hủy",
    cls: "bg-slate-200 text-slate-700",
  },
  void: {
    label: "Soft-Void",
    shortLabel: "Soft-Void",
    cls: "bg-red-100 text-red-700",
  },
};

export interface AuditActor {
  userId?: string | null;
  email?: string | null;
  fullName?: string | null;
}

export function buildOrderAuditEntry(params: {
  actor?: AuditActor | null;
  action: string;
  from: OrderStatus | null;
  to: OrderStatus;
  note?: string | null;
  at?: string;
}): OrderAuditLogEntry {
  return {
    at: params.at || new Date().toISOString(),
    actor_id: params.actor?.userId || null,
    actor_name:
      (params.actor?.fullName || "").trim() ||
      (params.actor?.email || "").trim() ||
      "Hệ thống",
    actor_email: params.actor?.email || null,
    action: params.action,
    from: params.from,
    to: params.to,
    note: params.note ? String(params.note).trim() : null,
  };
}

export function appendOrderHistory(
  existing: unknown,
  entry: OrderAuditLogEntry
): OrderAuditLogEntry[] {
  const arr = Array.isArray(existing) ? (existing as OrderAuditLogEntry[]) : [];
  return [...arr, entry];
}

export async function getOrderPaidAmount(
  supabase: SupabaseClient,
  orderId: string
): Promise<number> {
  const { data } = await supabase
    .from("receipts")
    .select("total_amount")
    .eq("order_id", orderId)
    .eq("status", "paid");
  return (data || []).reduce((s, r) => s + Number(r.total_amount || 0), 0);
}

/**
 * Đồng bộ trạng thái đơn hàng sau khi tạo / thu tiền / hủy phiếu thu và ghi đầy đủ lịch sử audit:
 * - Nếu tổng đã thu >= tổng đơn (và đơn đang ở confirmed/shipping/delivered) -> tự chuyển sang 'completed'.
 * - Nếu tổng đã thu < tổng đơn (và đơn đang ở 'completed') -> tự lùi về 'delivered' (Đã giao - Chờ thu).
 * - Luôn ghi nhận tài khoản, hành động và thời điểm vào status_history_json của đơn hàng.
 */
export async function syncOrderStatusWithPayments(params: {
  supabase: SupabaseClient;
  orderId: string;
  actor: AuditActor;
  triggerAction: string;
  triggerNote?: string | null;
}): Promise<{
  previousStatus: OrderStatus;
  nextStatus: OrderStatus;
  changed: boolean;
  paidAmount: number;
  orderTotal: number;
} | null> {
  const { supabase, orderId, actor, triggerAction, triggerNote } = params;

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_code, status, total_amount, status_history_json")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return null;

  const currentStatus = order.status as OrderStatus;
  const orderTotal = Number(order.total_amount || 0);
  const paidAmount = await getOrderPaidAmount(supabase, orderId);

  let nextStatus: OrderStatus = currentStatus;
  let noteText = (triggerNote || "").trim();

  if (
    orderTotal > 0 &&
    paidAmount >= orderTotal &&
    (currentStatus === "confirmed" ||
      currentStatus === "shipping" ||
      currentStatus === "delivered")
  ) {
    nextStatus = "completed";
    noteText = noteText
      ? `${noteText} — Đã thu đủ ${formatVnd(paidAmount)}/${formatVnd(orderTotal)}, tự động chuyển Hoàn thành`
      : `Đã thu đủ ${formatVnd(paidAmount)}/${formatVnd(orderTotal)}, tự động chuyển Hoàn thành`;
  } else if (
    orderTotal > 0 &&
    paidAmount < orderTotal &&
    currentStatus === "completed"
  ) {
    nextStatus = "delivered";
    noteText = noteText
      ? `${noteText} — Còn thiếu ${formatVnd(orderTotal - paidAmount)}, tự động lùi về Đã giao (Chờ thu)`
      : `Còn thiếu ${formatVnd(orderTotal - paidAmount)}, tự động lùi về Đã giao (Chờ thu)`;
  }

  const nextHistory = appendOrderHistory(
    order.status_history_json,
    buildOrderAuditEntry({
      actor,
      action: triggerAction,
      from: currentStatus,
      to: nextStatus,
      note: noteText || null,
    })
  );

  await supabase
    .from("orders")
    .update({
      status: nextStatus,
      status_history_json: nextHistory,
    })
    .eq("id", orderId);

  return {
    previousStatus: currentStatus,
    nextStatus,
    changed: nextStatus !== currentStatus,
    paidAmount,
    orderTotal,
  };
}

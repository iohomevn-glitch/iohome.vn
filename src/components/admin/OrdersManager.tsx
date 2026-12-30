"use client";

import React, { useMemo, useState } from "react";
import {
  Ban,
  Check,
  Copy,
  QrCode,
  Receipt,
  Save,
  Search,
  Send,
  Truck,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Order, OrderStatus } from "@/types/database";
import { QrUidScanner } from "@/components/shared/QrUidScanner";
import {
  formatDateTimeVN,
  formatVnd,
  generateBusinessCode,
} from "@/lib/format";

const ORDER_STATUSES: { value: OrderStatus; label: string; cls: string }[] = [
  { value: "new", label: "Mới đặt", cls: "bg-blue-100 text-blue-800" },
  { value: "confirmed", label: "Đã xác nhận", cls: "bg-indigo-100 text-indigo-800" },
  { value: "shipping", label: "Đang giao", cls: "bg-amber-100 text-amber-800" },
  { value: "completed", label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  { value: "cancelled", label: "Đã hủy", cls: "bg-slate-200 text-slate-700" },
  { value: "void", label: "Soft-Void", cls: "bg-red-100 text-red-700" },
];

export function OrdersManager({
  initialOrders,
  adminId,
}: {
  initialOrders: Order[];
  adminId: string;
}) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [savingId, setSavingId] = useState("");
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [voidNote, setVoidNote] = useState("");

  // Modal Quét mã UID xuất bán gắn theo đơn hàng
  const [scanOrderTarget, setScanOrderTarget] = useState<Order | null>(null);
  const [scanUid, setScanUid] = useState("");
  const [scanItemIdx, setScanItemIdx] = useState(0);
  const [scanWarrantyMonths, setScanWarrantyMonths] = useState(12);
  const [scanSaving, setScanSaving] = useState(false);
  const [scanMsg, setScanMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [scannedUidsInSession, setScannedUidsInSession] = useState<string[]>([]);

  const [carrierDrafts, setCarrierDrafts] = useState<
    Record<string, { carrier: string; tracking: string }>
  >({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (q) {
        return (
          o.order_code.toLowerCase().includes(q) ||
          o.customer_name.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q) ||
          (o.tracking_code || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  function copyShippingInfo(o: Order) {
    const itemsText = (o.items || [])
      .map(
        (i) =>
          `- ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ""} x${i.quantity}`
      )
      .join("\n");
    const cod =
      o.payment_method === "cod"
        ? `Thu hộ COD: ${formatVnd(o.total_amount)}`
        : `Đã chọn VietQR (${formatVnd(o.total_amount)})`;
    const text = [
      `ĐƠN HÀNG ${o.order_code}`,
      `Người nhận: ${o.customer_name} - ${o.phone}`,
      `Địa chỉ: ${o.address_detail}, ${o.ward}, ${o.district}, ${o.province}`,
      cod,
      o.note ? `Ghi chú: ${o.note}` : "",
      `Sản phẩm:\n${itemsText}`,
    ]
      .filter(Boolean)
      .join("\n");

    navigator.clipboard.writeText(text);
    setCopiedId(o.id);
    setTimeout(() => setCopiedId(""), 2000);
  }

  async function patchOrder(id: string, payload: Record<string, unknown>) {
    setSavingId(id);
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cập nhật đơn thất bại.");
      setOrders((prev) =>
        prev.map((o) => (o.id === id ? { ...o, ...data.order } : o))
      );
      if (data.message) alert(data.message);
      return true;
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi cập nhật đơn hàng.");
      return false;
    } finally {
      setSavingId("");
    }
  }

  async function handleCreateReceipt(o: Order) {
    const supabase = createSupabaseBrowserClient();
    const itemsJson = (o.items || []).map((i) => ({
      name: `${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ""}`,
      qty: i.quantity,
      unit_price: Number(i.unit_price),
    }));
    const { data, error } = await supabase
      .from("receipts")
      .insert({
        receipt_code: generateBusinessCode("PT"),
        order_id: o.id,
        customer_name: o.customer_name,
        phone: o.phone,
        address: `${o.address_detail}, ${o.ward}, ${o.district}, ${o.province}`,
        items_json:
          itemsJson.length > 0
            ? itemsJson
            : [{ name: `Thanh toán đơn ${o.order_code}`, qty: 1, unit_price: Number(o.total_amount) }],
        total_amount: Number(o.total_amount),
        payment_method: o.payment_method === "vietqr" ? "vietqr" : "cash",
        status: "unpaid",
        note: `Phiếu thu cho đơn hàng ${o.order_code}`,
        created_by: adminId,
      })
      .select("receipt_code, public_token")
      .single();

    if (error) {
      alert(`Lỗi tạo phiếu thu: ${error.message}`);
      return;
    }
    const url = `${window.location.origin}/phieu-thu/${data.receipt_code}-${data.public_token}`;
    navigator.clipboard.writeText(url);
    alert(`Đã tạo phiếu thu ${data.receipt_code} và copy link 24h gửi khách!`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Quản lý Đơn hàng ({filtered.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Xử lý trạng thái, vận đơn GHN/GHTK, tạo phiếu thu & hủy mềm soft-void
            (cấm xóa cứng)
          </p>
        </div>
        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã đơn, SĐT, tên, mã vận đơn..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
          />
        </div>
      </div>

      {/* Status filter */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold ${
            statusFilter === "all"
              ? "bg-slate-900 text-white"
              : "bg-white border border-slate-200 text-slate-600"
          }`}
        >
          Tất cả ({orders.length})
        </button>
        {ORDER_STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setStatusFilter(s.value)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold ${
              statusFilter === s.value
                ? "bg-brand-600 text-white"
                : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Orders list */}
      <div className="space-y-3.5">
        {filtered.map((o) => {
          const st =
            ORDER_STATUSES.find((s) => s.value === o.status) ||
            ORDER_STATUSES[0];
          const draft = carrierDrafts[o.id] || {
            carrier: o.shipping_carrier || "GHN",
            tracking: o.tracking_code || "",
          };
          const isVoid = o.status === "void";

          return (
            <div
              key={o.id}
              className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-card space-y-3 ${
                isVoid ? "border-red-200 opacity-75" : "border-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-brand-700">
                      {o.order_code}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${st.cls}`}
                    >
                      {st.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold uppercase">
                      {o.payment_method}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 mt-1">
                    {o.customer_name} •{" "}
                    <a
                      href={`tel:${o.phone}`}
                      className="text-brand-700 hover:underline"
                    >
                      {o.phone}
                    </a>
                  </div>
                  <div className="text-xs text-slate-600">
                    {o.address_detail}, {o.ward}, {o.district}, {o.province}
                  </div>
                  {o.note && (
                    <div className="text-xs text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1 mt-1 inline-block">
                      Ghi chú: {o.note}
                    </div>
                  )}
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400">
                    {formatDateTimeVN(o.created_at)}
                  </div>
                  <div className="text-lg font-black text-red-600">
                    {formatVnd(o.total_amount)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Ship: {formatVnd(o.shipping_fee)}
                    {o.voucher_code ? ` • Mã: ${o.voucher_code}` : ""}
                  </div>
                </div>
              </div>

              {/* Order items */}
              <div className="bg-slate-50 rounded-xl p-3 space-y-1 text-xs">
                {(o.items || []).map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span className="text-slate-700">
                      <b>×{it.quantity}</b> {it.product_name}
                      {it.variant_name ? ` (${it.variant_name})` : ""}
                      {it.is_addon ? " [Deal sốc]" : ""}
                    </span>
                    <span className="font-bold text-slate-900 shrink-0">
                      {formatVnd(Number(it.unit_price) * it.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {isVoid && o.void_note && (
                <div className="text-xs text-red-700 bg-red-50 rounded-xl p-2.5">
                  <b>Soft-Void lúc {formatDateTimeVN(o.void_at)}:</b> {o.void_note}
                </div>
              )}

              {/* Controls */}
              {!isVoid && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100 items-center">
                  <select
                    value={o.status}
                    disabled={savingId === o.id}
                    onChange={(e) =>
                      patchOrder(o.id, { status: e.target.value })
                    }
                    className="lg:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
                  >
                    {ORDER_STATUSES.filter((s) => s.value !== "void").map((s) => (
                      <option key={s.value} value={s.value}>
                        Trạng thái: {s.label}
                      </option>
                    ))}
                  </select>

                  {/* Carrier & Tracking */}
                  <div className="lg:col-span-5 flex gap-1.5">
                    <input
                      value={draft.carrier}
                      onChange={(e) =>
                        setCarrierDrafts((p) => ({
                          ...p,
                          [o.id]: { ...draft, carrier: e.target.value },
                        }))
                      }
                      placeholder="ĐVVC (GHN/GHTK)"
                      className="w-28 px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      value={draft.tracking}
                      onChange={(e) =>
                        setCarrierDrafts((p) => ({
                          ...p,
                          [o.id]: { ...draft, tracking: e.target.value },
                        }))
                      }
                      placeholder="Mã vận đơn..."
                      className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={savingId === o.id}
                      onClick={() =>
                        patchOrder(o.id, {
                          shipping_carrier: draft.carrier,
                          tracking_code: draft.tracking,
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1"
                      title="Lưu mã vận đơn"
                    >
                      <Save className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quick buttons */}
                  <div className="lg:col-span-4 flex flex-wrap gap-1.5 justify-end">
                    <button
                      type="button"
                      onClick={() => copyShippingInfo(o)}
                      className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      {copiedId === o.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Copy giao hàng
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScanOrderTarget(o);
                        setScanUid("");
                        setScanItemIdx(0);
                        setScanWarrantyMonths(12);
                        setScanMsg(null);
                        setScannedUidsInSession([]);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Quét UID
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateReceipt(o)}
                      className="px-2.5 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Phiếu thu
                    </button>
                    <button
                      type="button"
                      disabled={savingId === o.id}
                      onClick={() =>
                        patchOrder(o.id, {
                          action: "push_carrier",
                          carrier: draft.carrier.toLowerCase().includes("ghtk")
                            ? "ghtk"
                            : "ghn",
                        })
                      }
                      className="px-2.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center gap-1"
                      title="Đẩy đơn qua API GHN / GHTK"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Đẩy GHN/GHTK
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVoidTarget(o);
                        setVoidNote("");
                      }}
                      className="px-2.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Void
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Không có đơn hàng nào phù hợp.
          </div>
        )}
      </div>

      {/* Modal Soft-Void Đơn hàng */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await patchOrder(voidTarget.id, {
                action: "void",
                void_note: voidNote,
              });
              if (ok) setVoidTarget(null);
            }}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-red-700 flex items-center gap-1.5">
                <Ban className="w-4 h-4" />
                Hủy mềm (Soft-Void) đơn {voidTarget.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Hệ thống không xóa cứng đơn hàng. Nhập lý do hủy để chuyển đơn sang
              trạng thái <b>void</b> có lưu vết đầy đủ.
            </p>
            <textarea
              required
              rows={3}
              value={voidNote}
              onChange={(e) => setVoidNote(e.target.value)}
              placeholder="Lý do soft-void đơn hàng (VD: Đơn trùng, khách đặt nhầm) *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-red-200 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-red-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Xác nhận Soft-Void đơn hàng
            </button>
          </form>
        </div>
      )}

      {/* Modal Quét mã UID xuất bán gắn đơn hàng (tự kích hoạt sau 7 ngày) */}
      {scanOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setScanSaving(true);
              setScanMsg(null);
              try {
                const chosenItem = (scanOrderTarget.items || [])[scanItemIdx];
                const res = await fetch("/api/admin/warranties/scan-sale", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    uid: scanUid,
                    order_id: scanOrderTarget.id,
                    product_id: chosenItem?.product_id || null,
                    product_name:
                      chosenItem?.product_name ||
                      `Sản phẩm đơn ${scanOrderTarget.order_code}`,
                    warranty_months: scanWarrantyMonths,
                    customer_name: scanOrderTarget.customer_name,
                    phone: scanOrderTarget.phone,
                    address: `${scanOrderTarget.address_detail}, ${scanOrderTarget.ward}, ${scanOrderTarget.district}, ${scanOrderTarget.province}`,
                    mode: "pending_7d",
                    note: `Xuất bán từ đơn hàng ${scanOrderTarget.order_code}`,
                  }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Quét UID thất bại.");
                setScannedUidsInSession((prev) => [
                  `${data.warranty.uid} (${data.warranty.product_name})`,
                  ...prev,
                ]);
                setScanUid("");
                setScanMsg({ ok: true, text: data.message });
              } catch (err) {
                setScanMsg({
                  ok: false,
                  text:
                    err instanceof Error ? err.message : "Lỗi quét mã UID.",
                });
              } finally {
                setScanSaving(false);
              }
            }}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-emerald-600" />
                Quét UID xuất bán — {scanOrderTarget.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setScanOrderTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-0.5">
              <div>
                Khách: <b>{scanOrderTarget.customer_name}</b> (
                {scanOrderTarget.phone})
              </div>
              <div>
                Hệ thống sẽ xác thực mã hóa Mask12 và tạo bảo hành trạng thái{" "}
                <b>Chờ khách kích hoạt (tự kích hoạt sau 7 ngày)</b>.
              </div>
            </div>

            {(scanOrderTarget.items || []).length > 0 && (
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Sản phẩm trong đơn
                </label>
                <select
                  value={scanItemIdx}
                  onChange={(e) => setScanItemIdx(Number(e.target.value))}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {(scanOrderTarget.items || []).map((item, idx) => (
                    <option key={item.id} value={idx}>
                      {item.product_name}
                      {item.variant_name ? ` (${item.variant_name})` : ""} ×
                      {item.quantity}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-xs font-bold text-slate-600">
                  Mã UID (12 chữ cái) *
                </label>
                <input
                  required
                  value={scanUid}
                  onChange={(e) => setScanUid(e.target.value)}
                  placeholder="KMQW-XTRZ-BNHP"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  BH (tháng)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={scanWarrantyMonths}
                  onChange={(e) =>
                    setScanWarrantyMonths(Number(e.target.value) || 12)
                  }
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <QrUidScanner
                compact
                buttonLabel="Quét camera"
                onScan={(code) => setScanUid(code)}
              />
              <button
                type="submit"
                disabled={scanSaving}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50"
              >
                {scanSaving ? "Đang xác thực..." : "Xác nhận xuất bán UID"}
              </button>
            </div>

            {scanMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  scanMsg.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-red-50 border-red-200 text-red-700"
                }`}
              >
                {scanMsg.text}
              </div>
            )}

            {scannedUidsInSession.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-500">
                  Đã quét cho đơn này ({scannedUidsInSession.length}):
                </div>
                <ul className="space-y-1 text-xs font-mono text-emerald-800 bg-emerald-50/70 rounded-xl p-2.5">
                  {scannedUidsInSession.map((item, i) => (
                    <li key={i}>✓ {item}</li>
                  ))}
                </ul>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Package,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import { QrUidScanner } from "@/components/shared/QrUidScanner";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";
import { formatDateTimeVN, formatDateVN, formatVnd } from "@/lib/format";

interface LookupHistoryTicket {
  id: string;
  ticket_code: string;
  type: "install" | "warranty" | "repair";
  issue_description: string | null;
  resolution_note: string | null;
  technician_name: string | null;
  completed_at: string | null;
  created_at: string;
  status: string;
  before_images_json: string[];
  after_images_json: string[];
}

interface LookupWarrantyItem {
  id: string;
  uid: string;
  product_name: string;
  customer_name: string;
  phone: string;
  warranty_months: number;
  activated_at: string;
  expires_at: string;
  status: string;
  replaced_by_uid: string | null;
  replaced_from_uid: string | null;
  remaining: {
    isExpired: boolean;
    label: string;
    badgeVariant: "active" | "expired" | "swapped" | "void";
  };
  history: LookupHistoryTicket[];
}

interface LookupOrderItem {
  id: string;
  order_code: string;
  customer_name: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  payment_method: string;
  total_amount: number;
  shipping_carrier: string | null;
  tracking_code: string | null;
  status: string;
  created_at: string;
  items: {
    id: string;
    product_name: string;
    variant_name: string | null;
    quantity: number;
    unit_price: number;
  }[];
}

const ORDER_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  new: { label: "Mới đặt", cls: "bg-blue-100 text-blue-800" },
  confirmed: { label: "Đã xác nhận", cls: "bg-indigo-100 text-indigo-800" },
  shipping: { label: "Đang giao hàng", cls: "bg-amber-100 text-amber-800" },
  completed: { label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", cls: "bg-slate-200 text-slate-700" },
};

const TICKET_TYPE_LABEL: Record<string, string> = {
  install: "Lắp đặt mới",
  warranty: "Bảo hành thiết bị",
  repair: "Sửa chữa / Bảo dưỡng",
};

export function LookupPageClient({
  initialTab,
  initialQuery,
}: {
  initialTab: "warranty" | "order";
  initialQuery: string;
}) {
  const [tab, setTab] = useState<"warranty" | "order">(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [warranties, setWarranties] = useState<LookupWarrantyItem[]>([]);
  const [orders, setOrders] = useState<LookupOrderItem[]>([]);
  const [zoomImg, setZoomImg] = useState<string | null>(null);

  // Form gửi yêu cầu bảo hành / sửa chữa / lắp đặt
  const [reqType, setReqType] = useState<"warranty" | "repair" | "install">(
    "warranty"
  );
  const [reqName, setReqName] = useState("");
  const [reqPhone, setReqPhone] = useState("");
  const [reqAddress, setReqAddress] = useState("");
  const [reqUid, setReqUid] = useState(initialTab === "warranty" ? initialQuery : "");
  const [reqIssue, setReqIssue] = useState("");
  const [reqImages, setReqImages] = useState<string[]>([]);
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqResult, setReqResult] = useState<{ code?: string; error?: string }>(
    {}
  );

  const runSearch = useCallback(
    async (targetTab: "warranty" | "order", qVal: string) => {
      const clean = qVal.trim();
      if (!clean) return;
      setLoading(true);
      setError("");
      setSearched(true);
      try {
        const res = await fetch(
          `/api/lookup?tab=${targetTab}&q=${encodeURIComponent(clean)}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Tra cứu thất bại.");
        if (targetTab === "warranty") {
          setWarranties(data.warranties || []);
        } else {
          setOrders(data.orders || []);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lỗi tra cứu.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialQuery) {
      runSearch(initialTab, initialQuery);
    }
  }, [initialQuery, initialTab, runSearch]);

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    setReqSubmitting(true);
    setReqResult({});
    try {
      const res = await fetch("/api/service-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: reqType,
          customer_name: reqName,
          phone: reqPhone,
          address: reqAddress,
          uid: reqUid,
          issue_description: reqIssue,
          images: reqImages,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể gửi yêu cầu.");
      setReqResult({ code: data.ticket?.ticket_code });
      setReqName("");
      setReqPhone("");
      setReqAddress("");
      setReqIssue("");
      setReqImages([]);
    } catch (err) {
      setReqResult({
        error: err instanceof Error ? err.message : "Gửi yêu cầu thất bại.",
      });
    } finally {
      setReqSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-6 space-y-6">
      <div className="text-center space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Tra cứu Bảo hành UID & Đơn hàng
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Nhập mã UID trên tem thiết bị, mã đơn hàng hoặc số điện thoại để kiểm
          tra minh bạch
        </p>
      </div>

      {/* Tabs + Search Box */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-card space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setTab("warranty");
              setSearched(false);
            }}
            className={`py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
              tab === "warranty"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Bảo hành UID
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("order");
              setSearched(false);
            }}
            className={`py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
              tab === "order"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Package className="w-4 h-4" />
            Đơn hàng
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(tab, query);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === "warranty"
                  ? "Nhập mã UID (VD: IOH-2026-0001) hoặc SĐT..."
                  : "Nhập mã đơn (VD: DH26...) hoặc SĐT đặt hàng..."
              }
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div className="flex gap-2">
            {tab === "warranty" && (
              <QrUidScanner
                buttonLabel="Quét tem UID"
                onScan={(code) => {
                  setQuery(code);
                  runSearch("warranty", code);
                }}
              />
            )}
            <button
              type="submit"
              disabled={loading}
              className="flex-1 sm:flex-none px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm disabled:opacity-50"
            >
              {loading ? "Đang tìm..." : "Tra cứu"}
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Kết quả Tab Bảo hành UID */}
        {searched && tab === "warranty" && !loading && (
          <div className="space-y-4 pt-2">
            {warranties.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 rounded-2xl">
                Không tìm thấy thiết bị bảo hành nào với từ khóa <b>{query}</b>.
              </div>
            ) : (
              warranties.map((w) => (
                <div
                  key={w.id}
                  className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/40"
                >
                  <div className="p-4 sm:p-5 bg-white space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg text-sm">
                            UID: {w.uid}
                          </span>
                          {w.remaining.badgeVariant === "active" && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {w.remaining.label}
                            </span>
                          )}
                          {w.remaining.badgeVariant === "expired" && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-extrabold">
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Đã hết hạn bảo hành
                            </span>
                          )}
                          {w.remaining.badgeVariant === "swapped" && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              Đã đổi mới 1-1
                            </span>
                          )}
                        </div>
                        <h3 className="font-extrabold text-base sm:text-lg text-slate-900 mt-2">
                          {w.product_name}
                        </h3>
                      </div>

                      <div className="text-xs text-slate-600 sm:text-right space-y-0.5">
                        <div>
                          Khách hàng: <b>{w.customer_name}</b> ({w.phone})
                        </div>
                        <div>
                          Kích hoạt: <b>{formatDateVN(w.activated_at)}</b> • Hết
                          hạn: <b>{formatDateVN(w.expires_at)}</b>
                        </div>
                      </div>
                    </div>

                    {/* Liên kết Swap UID 1-1 */}
                    {w.replaced_from_uid && (
                      <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center gap-2">
                        <ArrowLeftRight className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>
                          Thiết bị này được <b>đổi mới 1-1 từ mã UID</b>{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setQuery(w.replaced_from_uid!);
                              runSearch("warranty", w.replaced_from_uid!);
                            }}
                            className="font-mono font-extrabold underline"
                          >
                            {w.replaced_from_uid}
                          </button>{" "}
                          (giữ nguyên hạn bảo hành còn lại).
                        </span>
                      </div>
                    )}
                    {w.replaced_by_uid && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                        <ArrowLeftRight className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Thiết bị đã được đổi mới 1-1 sang mã UID{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setQuery(w.replaced_by_uid!);
                              runSearch("warranty", w.replaced_by_uid!);
                            }}
                            className="font-mono font-extrabold underline"
                          >
                            {w.replaced_by_uid}
                          </button>
                          .
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Timeline Lịch sử Lắp đặt / Bảo hành / Sửa chữa */}
                  <div className="p-4 sm:p-5 border-t border-slate-200 space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5" />
                      Lịch sử Lắp đặt / Bảo hành / Sửa chữa ({w.history.length})
                    </h4>

                    {w.history.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Chưa ghi nhận lượt bảo hành hoặc sửa chữa nào.
                      </p>
                    ) : (
                      <div className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-brand-200">
                        {w.history.map((h) => (
                          <div
                            key={h.id}
                            className="relative bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2 shadow-xs"
                          >
                            <span className="w-3 h-3 rounded-full bg-brand-600 ring-4 ring-brand-50 absolute -left-[22px] top-4" />
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-md">
                                {TICKET_TYPE_LABEL[h.type] || h.type} •{" "}
                                {h.ticket_code}
                              </span>
                              <span className="text-slate-500 inline-flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {formatDateTimeVN(h.completed_at || h.created_at)}
                              </span>
                            </div>

                            {h.technician_name && (
                              <div className="text-xs text-slate-700 flex items-center gap-1.5">
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                Kỹ thuật viên xử lý:{" "}
                                <b>{h.technician_name}</b>
                              </div>
                            )}

                            {h.resolution_note && (
                              <p className="text-sm text-slate-800 bg-slate-50 rounded-xl p-2.5 leading-relaxed">
                                {h.resolution_note}
                              </p>
                            )}

                            {/* Ảnh Trước / Sau (bấm zoom) */}
                            {(h.before_images_json.length > 0 ||
                              h.after_images_json.length > 0) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                {h.before_images_json.length > 0 && (
                                  <div className="space-y-1">
                                    <div className="text-[11px] font-bold text-slate-500">
                                      Ảnh trước khi xử lý:
                                    </div>
                                    <div className="flex gap-2 flex-wrap">
                                      {h.before_images_json.map((url, idx) => (
                                        <button
                                          key={idx}
                                          type="button"
                                          onClick={() => setZoomImg(url)}
                                          className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 hover:opacity-90"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={url}
                                            alt="Trước xử lý"
                                            className="w-full h-full object-cover"
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {h.after_images_json.length > 0 && (
                                  <div className="space-y-1">
                                    <div className="text-[11px] font-bold text-emerald-700">
                                      Ảnh sau nghiệm thu:
                                    </div>
                                    <div className="flex gap-2 flex-wrap">
                                      {h.after_images_json.map((url, idx) => (
                                        <button
                                          key={idx}
                                          type="button"
                                          onClick={() => setZoomImg(url)}
                                          className="w-16 h-16 rounded-xl overflow-hidden border border-emerald-200 hover:opacity-90"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={url}
                                            alt="Sau nghiệm thu"
                                            className="w-full h-full object-cover"
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Kết quả Tab Đơn hàng */}
        {searched && tab === "order" && !loading && (
          <div className="space-y-3 pt-2">
            {orders.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 rounded-2xl">
                Không tìm thấy đơn hàng nào với từ khóa <b>{query}</b>.
              </div>
            ) : (
              orders.map((o) => {
                const st = ORDER_STATUS_LABEL[o.status] || {
                  label: o.status,
                  cls: "bg-slate-100 text-slate-700",
                };
                return (
                  <div
                    key={o.id}
                    className="rounded-2xl border border-slate-200 p-4 bg-white space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-brand-700">
                          {o.order_code}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {formatDateTimeVN(o.created_at)}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        Người nhận: <b>{o.customer_name}</b> ({o.phone})
                      </span>
                      <span>
                        Khu vực: {o.ward}, {o.district}, {o.province}
                      </span>
                      {o.tracking_code && (
                        <span className="text-brand-700 font-bold">
                          Vận đơn ({o.shipping_carrier || "Ship"}):{" "}
                          {o.tracking_code}
                        </span>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-2 space-y-1">
                      {o.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex justify-between text-xs text-slate-700"
                        >
                          <span>
                            {item.product_name}
                            {item.variant_name ? ` (${item.variant_name})` : ""} ×
                            {item.quantity}
                          </span>
                          <span className="font-semibold">
                            {formatVnd(item.unit_price * item.quantity)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5">
                        <span>Tổng cộng</span>
                        <span className="text-red-600">
                          {formatVnd(o.total_amount)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Form Gửi yêu cầu Bảo hành / Sửa chữa / Lắp đặt (bắn Telegram tức thì) */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            Gửi yêu cầu Bảo hành / Sửa chữa / Lắp đặt
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Mô tả tình trạng lỗi hoặc nhu cầu lắp đặt, đính kèm ảnh chụp thực tế
            để kỹ thuật IOHOME tiếp nhận ngay lập tức.
          </p>
        </div>

        <form onSubmit={handleSubmitRequest} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["warranty", "Bảo hành"],
                ["repair", "Sửa chữa"],
                ["install", "Lắp đặt mới"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setReqType(val)}
                className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition ${
                  reqType === val
                    ? "bg-brand-600 text-white border-brand-600"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              type="text"
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              placeholder="Họ và tên *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
            <input
              required
              type="tel"
              value={reqPhone}
              onChange={(e) => setReqPhone(e.target.value)}
              placeholder="Số điện thoại *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={reqUid}
              onChange={(e) => setReqUid(e.target.value)}
              placeholder="Mã UID trên tem thiết bị (nếu có)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm uppercase outline-none focus:border-brand-500"
            />
            <input
              type="text"
              value={reqAddress}
              onChange={(e) => setReqAddress(e.target.value)}
              placeholder="Địa chỉ (nếu cần thợ đến tận nơi)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <textarea
            required
            rows={3}
            value={reqIssue}
            onChange={(e) => setReqIssue(e.target.value)}
            placeholder="Mô tả chi tiết lỗi hoặc yêu cầu hỗ trợ *"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
          />

          <R2ImageUploader
            folder="service-requests"
            images={reqImages}
            onChange={setReqImages}
            maxFiles={4}
            allowCamera
            label="Ảnh chụp hiện trường / tem thiết bị (tùy chọn)"
          />

          <button
            type="submit"
            disabled={reqSubmitting}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {reqSubmitting ? "Đang gửi yêu cầu..." : "Gửi yêu cầu kỹ thuật"}
          </button>

          {reqResult.code && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Đã tạo phiếu yêu cầu mã <b>{reqResult.code}</b> thành công! Kỹ
                thuật IOHOME sẽ liên hệ hỗ trợ sớm nhất.
              </span>
            </div>
          )}
          {reqResult.error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {reqResult.error}
            </div>
          )}
        </form>
      </div>

      {/* Lightbox Zoom Ảnh Trước / Sau */}
      {zoomImg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setZoomImg(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImg(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomImg}
            alt="Ảnh hiện trường"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

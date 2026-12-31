"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Mail,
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
  brand?: "iohome" | "aivision" | "sefort";
  product_name: string;
  product_description?: string | null;
  product_image_url?: string | null;
  product_slug?: string | null;
  customer_name: string;
  phone: string;
  warranty_months: number;
  activated_at: string;
  expires_at: string;
  sold_at?: string | null;
  auto_activate_at?: string | null;
  activation_source?: string;
  status: string;
  replaced_by_uid: string | null;
  replaced_from_uid: string | null;
  remaining: {
    isExpired: boolean;
    label: string;
    badgeVariant: "pending" | "active" | "expired" | "swapped" | "void";
  };
  history: LookupHistoryTicket[];
}

interface LookupOrderDevice {
  id: string;
  uid: string;
  product_name: string;
  brand: string;
  product_image_url?: string | null;
  product_description?: string | null;
  product_slug?: string | null;
  warranty_months: number;
  activated_at: string;
  expires_at: string;
  status: string;
  remaining_label: string;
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
  total_amount: number | null;
  shipping_carrier: string | null;
  tracking_code: string | null;
  status: string;
  created_at: string;
  items: {
    id: string;
    product_name: string;
    variant_name: string | null;
    quantity: number;
    unit_price: number | null;
    product_image_url?: string | null;
    product_description?: string | null;
    product_slug?: string | null;
  }[];
  devices?: LookupOrderDevice[];
}

interface LookupPoOrderItem {
  po_code: string;
  customer_name: string;
  phone: string;
  sold_at: string;
  devices: LookupOrderDevice[];
}

const ORDER_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  new: { label: "Mới đặt", cls: "bg-blue-100 text-blue-800" },
  confirmed: { label: "Đã xác nhận", cls: "bg-indigo-100 text-indigo-800" },
  shipping: { label: "Đang giao hàng", cls: "bg-amber-100 text-amber-800" },
  delivered: { label: "Đã giao hàng", cls: "bg-orange-100 text-orange-800" },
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
  initialTab: "warranty" | "activate" | "order";
  initialQuery: string;
}) {
  const [tab, setTab] = useState<"warranty" | "activate" | "order">(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [orderPhone, setOrderPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [warranties, setWarranties] = useState<LookupWarrantyItem[]>([]);
  const [orders, setOrders] = useState<LookupOrderItem[]>([]);
  const [poOrders, setPoOrders] = useState<LookupPoOrderItem[]>([]);
  const [canViewPrices, setCanViewPrices] = useState(false);
  const [zoomImg, setZoomImg] = useState<string | null>(null);

  // State tab Kích hoạt bảo hành điện tử (Email OTP)
  const [actStep, setActStep] = useState<"form" | "otp" | "done">("form");
  const [actUid, setActUid] = useState(initialQuery);
  const [actName, setActName] = useState("");
  const [actPhone, setActPhone] = useState("");
  const [actEmail, setActEmail] = useState("");
  const [actAddress, setActAddress] = useState("");
  const [actOtp, setActOtp] = useState("");
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState("");
  const [actInfo, setActInfo] = useState<{
    uid: string;
    brand?: string;
    product_name: string;
    product_description?: string | null;
    product_image_url?: string | null;
    warranty_months: number;
    message: string;
  } | null>(null);
  const [actSuccess, setActSuccess] = useState<{
    uid: string;
    brand?: string;
    product_name: string;
    product_description?: string | null;
    product_image_url?: string | null;
    product_slug?: string | null;
    customer_name: string;
    email: string;
    activated_at: string;
    expires_at: string;
    warranty_months: number;
    remaining: { label: string };
  } | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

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
    async (targetTab: "warranty" | "order", qVal: string, phoneVal?: string) => {
      const clean = qVal.trim();
      if (!clean) return;
      if (targetTab === "order" && !(phoneVal || "").trim()) {
        setError(
          "Vui lòng nhập kèm Số điện thoại đặt hàng để xác thực tra cứu đơn."
        );
        return;
      }
      setLoading(true);
      setError("");
      setSearched(true);
      try {
        const params = new URLSearchParams({
          tab: targetTab,
          q: clean,
        });
        if (targetTab === "order" && phoneVal) {
          params.set("phone", phoneVal.trim());
        }
        const res = await fetch(`/api/lookup?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Tra cứu thất bại.");
        if (targetTab === "warranty") {
          setWarranties(data.warranties || []);
        } else {
          setOrders(data.orders || []);
          setPoOrders(data.po_orders || []);
          setCanViewPrices(Boolean(data.can_view_prices));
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
    if (initialQuery && initialTab === "warranty") {
      runSearch("warranty", initialQuery);
    }
  }, [initialQuery, initialTab, runSearch]);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setActBusy(true);
    setActError("");
    try {
      const res = await fetch("/api/warranty-activation/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: actUid,
          customer_name: actName,
          phone: actPhone,
          email: actEmail,
          address: actAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể gửi mã OTP.");
      setActInfo({
        uid: data.uid,
        brand: data.brand,
        product_name: data.product_name,
        product_description: data.product_description || null,
        product_image_url: data.product_image_url || null,
        warranty_months: data.warranty_months,
        message: data.message,
      });
      setActUid(data.uid);
      setActOtp("");
      setActStep("otp");
      setResendCooldown(60);
    } catch (err) {
      setActError(err instanceof Error ? err.message : "Lỗi gửi mã OTP.");
    } finally {
      setActBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setActBusy(true);
    setActError("");
    try {
      const res = await fetch("/api/warranty-activation/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: actUid,
          email: actEmail,
          otp: actOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xác thực OTP thất bại.");
      setActSuccess(data.warranty);
      setActStep("done");
    } catch (err) {
      setActError(err instanceof Error ? err.message : "Lỗi xác thực OTP.");
    } finally {
      setActBusy(false);
    }
  }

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
          Quét mã UID trên tem thiết bị để kiểm tra bảo hành, hoặc nhập Mã đơn +
          SĐT để xem đơn hàng bảo mật
        </p>
      </div>

      {/* Tabs + Search Box / Activation Flow */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-card space-y-4">
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setTab("warranty");
              setSearched(false);
            }}
            className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              tab === "warranty"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Tra cứu BH</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("activate");
              setActError("");
            }}
            className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              tab === "activate"
                ? "bg-white text-emerald-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>Kích hoạt BH</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("order");
              setSearched(false);
            }}
            className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              tab === "order"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Package className="w-4 h-4 shrink-0" />
            <span>Đơn hàng</span>
          </button>
        </div>

        {/* === TAB KÍCH HOẠT BẢO HÀNH ĐIỆN TỬ (EMAIL OTP) === */}
        {tab === "activate" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs sm:text-sm text-emerald-900 space-y-1">
              <div className="font-extrabold flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                Kích hoạt bảo hành điện tử chính hãng qua Email OTP
              </div>
              <p className="text-emerald-800/90 leading-relaxed">
                Quét mã UID trên tem sản phẩm IOHOME và xác nhận mã OTP gửi về
                Email để gắn thông tin chủ sở hữu. Nếu không tự kích hoạt, hệ
                thống sẽ <b>tự động kích hoạt bảo hành sau 7 ngày</b> kể từ ngày
                xuất bán.
              </p>
            </div>

            {actStep === "form" && (
              <form onSubmit={handleRequestOtp} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    required
                    type="text"
                    value={actUid}
                    onChange={(e) => setActUid(e.target.value)}
                    placeholder="Nhập mã UID 12 chữ (VD: KMQW-XTRZ-BNHP) *"
                    className="flex-1 px-3.5 py-3 rounded-xl border border-slate-200 text-sm font-mono uppercase outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  />
                  <QrUidScanner
                    buttonLabel="Quét tem UID"
                    onScan={(code) => setActUid(code)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    value={actName}
                    onChange={(e) => setActName(e.target.value)}
                    placeholder="Họ và tên khách hàng *"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
                  />
                  <input
                    required
                    type="tel"
                    value={actPhone}
                    onChange={(e) => setActPhone(e.target.value)}
                    placeholder="Số điện thoại *"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="email"
                    value={actEmail}
                    onChange={(e) => setActEmail(e.target.value)}
                    placeholder="Email nhận mã xác nhận OTP *"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
                  />
                  <input
                    type="text"
                    value={actAddress}
                    onChange={(e) => setActAddress(e.target.value)}
                    placeholder="Địa chỉ lắp đặt (tùy chọn)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
                  />
                </div>

                {actError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
                    {actError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={actBusy}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Mail className="w-4 h-4" />
                  {actBusy
                    ? "Đang kiểm tra UID & gửi OTP..."
                    : "Gửi mã OTP xác nhận qua Email"}
                </button>
              </form>
            )}

            {actStep === "otp" && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {actInfo && (
                  <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-900 flex items-start gap-3">
                    {actInfo.product_image_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={actInfo.product_image_url}
                        alt={actInfo.product_name}
                        className="w-16 h-16 rounded-xl object-cover border border-blue-200 bg-white shrink-0"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold">{actInfo.message}</div>
                      <div>
                        Thiết bị: <b>{actInfo.product_name}</b> • UID:{" "}
                        <span className="font-mono font-extrabold">
                          {actInfo.uid}
                        </span>{" "}
                        • Bảo hành <b>{actInfo.warranty_months} tháng</b>
                      </div>
                      {actInfo.product_description && (
                        <p className="text-xs text-blue-800/80 line-clamp-2">
                          {actInfo.product_description}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Nhập mã OTP gồm 6 chữ số đã gửi tới {actEmail} *
                  </label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={actOtp}
                    onChange={(e) =>
                      setActOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="Nhập 6 chữ số OTP..."
                    className="w-full sm:w-64 px-4 py-3 rounded-xl border border-slate-300 text-center font-mono text-xl font-extrabold tracking-[0.4em] outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </div>

                {actError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
                    {actError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={actBusy || actOtp.length !== 6}
                    className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {actBusy ? "Đang xác thực..." : "Xác nhận kích hoạt bảo hành"}
                  </button>

                  <button
                    type="button"
                    disabled={actBusy || resendCooldown > 0}
                    onClick={handleRequestOtp}
                    className="px-4 py-3 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-50"
                  >
                    {resendCooldown > 0
                      ? `Gửi lại OTP (${resendCooldown}s)`
                      : "Gửi lại mã OTP"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActStep("form");
                      setActError("");
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline ml-1"
                  >
                    Đổi email / thông tin
                  </button>
                </div>
              </form>
            )}

            {actStep === "done" && actSuccess && (
              <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-base sm:text-lg">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  Kích hoạt bảo hành điện tử thành công!
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-slate-800 bg-white rounded-xl p-4 border border-emerald-200">
                  <div>
                    Mã UID:{" "}
                    <b className="font-mono text-brand-700">{actSuccess.uid}</b>
                  </div>
                  <div>
                    Trạng thái:{" "}
                    <b className="text-emerald-700">
                      {actSuccess.remaining.label}
                    </b>
                  </div>
                  <div className="sm:col-span-2">
                    Sản phẩm: <b>{actSuccess.product_name}</b>
                  </div>
                  <div>
                    Khách hàng: <b>{actSuccess.customer_name}</b>
                  </div>
                  <div>
                    Email xác thực: <b>{actSuccess.email}</b>
                  </div>
                  <div>
                    Ngày kích hoạt: <b>{formatDateVN(actSuccess.activated_at)}</b>
                  </div>
                  <div>
                    Hạn bảo hành:{" "}
                    <b className="text-emerald-700">
                      {formatDateVN(actSuccess.expires_at)} (
                      {actSuccess.warranty_months} tháng)
                    </b>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTab("warranty");
                      setQuery(actSuccess.uid);
                      runSearch("warranty", actSuccess.uid);
                    }}
                    className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
                  >
                    Xem hồ sơ bảo hành UID
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActStep("form");
                      setActUid("");
                      setActOtp("");
                      setActSuccess(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                  >
                    Kích hoạt thêm thiết bị khác
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab !== "activate" && (
          <div className="space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch(tab, query, tab === "order" ? orderPhone : undefined);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    tab === "warranty"
                      ? "Nhập hoặc quét mã UID trên tem (VD: XWAZ-UXCB-KSTP)..."
                      : "Mã đơn hàng / Mã PO (VD: DH26... hoặc PO-20261225-002) *"
                  }
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              {tab === "order" && (
                <div className="sm:w-56">
                  <input
                    required
                    type="tel"
                    value={orderPhone}
                    onChange={(e) => setOrderPhone(e.target.value)}
                    placeholder="SĐT đặt hàng (bắt buộc) *"
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              )}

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
            <p className="text-[11px] text-slate-400">
              {tab === "warranty"
                ? "🔒 Bảo mật thông tin: Chỉ tra cứu theo đúng Mã UID trên tem; tên & SĐT chủ sở hữu được che mờ."
                : "🔒 Bảo mật đơn hàng: Yêu cầu khớp đúng cả Mã đơn / Mã PO và Số điện thoại đặt hàng; thông tin cá nhân được che mờ."}
            </p>
          </div>
        )}

        {error && tab !== "activate" && (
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
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {w.product_image_url && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={w.product_image_url}
                            alt={w.product_name}
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 bg-slate-50 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-extrabold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg text-xs sm:text-sm whitespace-nowrap">
                              UID: {w.uid}
                            </span>
                            {w.brand === "aivision" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/logos/aivision.png"
                                  alt="AI VISION"
                                  className="h-5 w-auto object-contain"
                                />
                              </span>
                            )}
                            {w.brand === "sefort" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/logos/sefort.png"
                                  alt="SEFORT"
                                  className="h-5 w-auto object-contain"
                                />
                              </span>
                            )}
                            {w.remaining.badgeVariant === "pending" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold whitespace-nowrap">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                {w.remaining.label}
                              </span>
                            )}
                            {w.remaining.badgeVariant === "active" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold whitespace-nowrap">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                {w.remaining.label}
                              </span>
                            )}
                            {w.remaining.badgeVariant === "expired" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-xs font-extrabold whitespace-nowrap">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                Đã hết hạn bảo hành
                              </span>
                            )}
                            {w.remaining.badgeVariant === "swapped" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold whitespace-nowrap">
                                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                                Đã đổi mới 1-1
                              </span>
                            )}
                          </div>
                          <h3 className="font-extrabold text-base sm:text-lg text-slate-900 mt-2 break-words">
                            {w.product_name}
                          </h3>
                          {w.product_description && (
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed line-clamp-3">
                              {w.product_description}
                            </p>
                          )}
                          {w.product_slug && (
                            <Link
                              href={`/san-pham/${w.product_slug}`}
                              className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline mt-1.5"
                            >
                              Xem chi tiết & Hướng dẫn lắp đặt
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 sm:pt-0 sm:border-t-0 sm:text-right sm:shrink-0 space-y-0.5">
                        <div>
                          Khách hàng: <b>{w.customer_name}</b>
                          {w.phone ? ` (${w.phone})` : ""}
                        </div>
                        {w.status === "pending" && w.auto_activate_at ? (
                          <div className="text-amber-700 font-semibold">
                            Tự kích hoạt ngày:{" "}
                            <b>{formatDateVN(w.auto_activate_at)}</b>
                          </div>
                        ) : (
                          <div>
                            Kích hoạt: <b>{formatDateVN(w.activated_at)}</b> • Hết
                            hạn: <b>{formatDateVN(w.expires_at)}</b>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Nút kích hoạt bằng Email OTP nếu thiết bị đang chờ kích hoạt */}
                    {w.status === "pending" && (
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs text-emerald-900">
                          Sản phẩm chính hãng IOHOME đang chờ kích hoạt bảo hành
                          điện tử ({w.warranty_months} tháng).
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActUid(w.uid);
                            setActStep("form");
                            setActError("");
                            setTab("activate");
                          }}
                          className="shrink-0 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Kích hoạt bằng Email OTP ngay
                        </button>
                      </div>
                    )}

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

        {/* Kết quả Tab Đơn hàng (gồm Đơn đặt web & Đơn sỉ/Dự án theo mã PO) */}
        {searched && tab === "order" && !loading && (
          <div className="space-y-3 pt-2">
            {orders.length === 0 && poOrders.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 rounded-2xl">
                Không tìm thấy đơn hàng nào với từ khóa <b>{query}</b>.
              </div>
            ) : (
              <>
                {poOrders.map((po, idx) => (
                  <div
                    key={`${po.po_code}-${idx}`}
                    className="rounded-2xl border border-brand-200 p-4 bg-white space-y-3 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-brand-700">
                          {po.po_code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          Đơn xuất bán / Dự án ({po.devices.length} thiết bị)
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        Ngày xuất: {formatDateVN(po.sold_at)}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        Khách hàng: <b>{po.customer_name}</b>
                        {po.phone ? ` (${po.phone})` : ""}
                      </span>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Danh sách thiết bị & Bảo hành UID ({po.devices.length})
                      </div>
                      {po.devices.map((d) => (
                        <div
                          key={d.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setTab("warranty");
                                setQuery(d.uid);
                                runSearch("warranty", d.uid);
                              }}
                              className="font-mono font-extrabold text-brand-700 hover:underline"
                            >
                              {d.uid}
                            </button>
                            <span className="font-semibold text-slate-800">
                              {d.product_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                d.status === "pending"
                                  ? "bg-amber-100 text-amber-900"
                                  : d.status === "active"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {d.remaining_label}
                            </span>
                            <span className="text-slate-500">
                              HH: {formatDateVN(d.expires_at)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {orders.map((o) => {
                  const st = ORDER_STATUS_LABEL[o.status] || {
                    label: o.status,
                    cls: "bg-slate-100 text-slate-700",
                  };
                  const locationText = [o.ward, o.district, o.province]
                    .map((s) => (s || "").trim())
                    .filter(Boolean)
                    .join(", ");
                  const orderDevices = Array.isArray(o.devices) ? o.devices : [];
                  return (
                    <div
                      key={o.id}
                      className="rounded-2xl border border-slate-200 p-4 bg-white space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-brand-700">
                            {o.order_code}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${st.cls}`}
                          >
                            {st.label}
                          </span>
                          {orderDevices.length > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brand-50 text-brand-700">
                              {orderDevices.length} thiết bị bảo hành UID
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500">
                          {formatDateTimeVN(o.created_at)}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Người nhận: <b>{o.customer_name}</b>
                          {o.phone ? ` (${o.phone})` : ""}
                        </span>
                        {locationText && <span>Khu vực: {locationText}</span>}
                        {o.tracking_code && (
                          <span className="text-brand-700 font-bold">
                            Vận đơn ({o.shipping_carrier || "Ship"}):{" "}
                            {o.tracking_code}
                          </span>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-2.5 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Sản phẩm trong đơn ({o.items.length})
                        </div>
                        {o.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"
                          >
                            {item.product_image_url && (
                              <button
                                type="button"
                                onClick={() => setZoomImg(item.product_image_url || null)}
                                className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0 hover:opacity-90"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.product_image_url}
                                  alt={item.product_name}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            )}
                            <div className="flex-1 min-w-0 space-y-0.5">
                              <div className="flex items-start justify-between gap-2 text-xs">
                                <div className="font-bold text-slate-900">
                                  {item.product_slug ? (
                                    <Link
                                      href={`/san-pham/${item.product_slug}`}
                                      className="hover:text-brand-700 hover:underline"
                                    >
                                      {item.product_name}
                                    </Link>
                                  ) : (
                                    item.product_name
                                  )}
                                  {item.variant_name
                                    ? ` (${item.variant_name})`
                                    : ""}{" "}
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 font-extrabold text-[11px]">
                                    ×{item.quantity}
                                  </span>
                                </div>
                                {canViewPrices &&
                                  item.unit_price !== null &&
                                  item.unit_price > 0 && (
                                    <span className="font-bold text-slate-800 shrink-0">
                                      {formatVnd(item.unit_price * item.quantity)}
                                    </span>
                                  )}
                              </div>
                              {item.product_description && (
                                <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                                  {item.product_description}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                        {canViewPrices &&
                          o.total_amount !== null &&
                          o.total_amount > 0 && (
                            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-100">
                              <span className="inline-flex items-center gap-1.5">
                                Tổng cộng
                                <span className="px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-bold">
                                  Chỉ Admin thấy
                                </span>
                              </span>
                              <span className="text-red-600">
                                {formatVnd(o.total_amount)}
                              </span>
                            </div>
                          )}
                      </div>

                      {orderDevices.length > 0 && (
                        <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Danh sách thiết bị &amp; Bảo hành UID ({orderDevices.length}) — bấm mã UID để xem chi tiết
                          </div>
                          {orderDevices.map((d) => (
                            <div
                              key={d.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2"
                            >
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTab("warranty");
                                    setQuery(d.uid);
                                    runSearch("warranty", d.uid);
                                  }}
                                  className="font-mono font-extrabold text-brand-700 hover:underline shrink-0"
                                >
                                  {d.uid}
                                </button>
                                <span className="font-semibold text-slate-800 truncate">
                                  {d.product_name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    d.status === "pending"
                                      ? "bg-amber-100 text-amber-900"
                                      : d.status === "active"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {d.remaining_label}
                                </span>
                                <span className="text-slate-500">
                                  HH: {formatDateVN(d.expires_at)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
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

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  MapPin,
  QrCode,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { ALL_PROVINCE_NAMES, VIETNAM_PROVINCES } from "@/lib/vietnam-address";
import { formatVnd } from "@/lib/format";
import { getBankNameByBin } from "@/lib/vietqr";
import type { PublicSettings, Voucher } from "@/types/database";

interface OrderConfirmation {
  order_code: string;
  total_amount: number;
  payment_method: "cod" | "vietqr";
  customer_name: string;
  phone: string;
  vietqr_url: string | null;
  bank_info: {
    bank_bin: string;
    bank_account: string;
    bank_owner: string;
  } | null;
}

export function CheckoutPageClient({
  vouchers,
  settings,
}: {
  vouchers: Voucher[];
  settings: PublicSettings;
}) {
  const {
    items,
    subtotal,
    selectedVoucherCode,
    setSelectedVoucherCode,
    clearCart,
    hydrated,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [province, setProvince] = useState("TP. Hồ Chí Minh");
  const [district, setDistrict] = useState("Quận 1");
  const [ward, setWard] = useState("Phường Bến Nghé");
  const [addressDetail, setAddressDetail] = useState("");
  const [note, setNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "vietqr">("cod");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState("");

  const provinceObj = useMemo(
    () => VIETNAM_PROVINCES.find((p) => p.name === province),
    [province]
  );
  const districtObj = useMemo(
    () => provinceObj?.districts.find((d) => d.name === district),
    [provinceObj, district]
  );

  const activeVoucher = useMemo(() => {
    if (!selectedVoucherCode) return null;
    const found = vouchers.find(
      (v) => v.code.toUpperCase() === selectedVoucherCode.toUpperCase()
    );
    if (!found || subtotal < found.min_order) return null;
    return found;
  }, [vouchers, selectedVoucherCode, subtotal]);

  const discountAmount = useMemo(() => {
    if (!activeVoucher) return 0;
    if (activeVoucher.discount_type === "fixed") {
      return Math.min(subtotal, Number(activeVoucher.discount_value));
    }
    if (activeVoucher.discount_type === "percent") {
      return Math.round((subtotal * Number(activeVoucher.discount_value)) / 100);
    }
    return 0;
  }, [activeVoucher, subtotal]);

  const hasFreeship =
    activeVoucher?.discount_type === "freeship" ||
    items.some((i) => i.is_freeship) ||
    subtotal >= settings.freeship_threshold;

  const shippingFee = hasFreeship ? 0 : settings.flat_shipping_fee;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  function copyText(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 2000);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName,
          phone,
          province,
          district,
          ward,
          address_detail: addressDetail,
          note,
          payment_method: paymentMethod,
          voucher_code: activeVoucher?.code || "",
          items: items.map((i) => ({
            product_id: i.product_id,
            variant_id: i.variant_id,
            quantity: i.quantity,
            is_addon: i.is_addon,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể tạo đơn hàng.");

      setConfirmation({
        order_code: data.order.order_code,
        total_amount: Number(data.order.total_amount),
        payment_method: data.order.payment_method,
        customer_name: data.order.customer_name,
        phone: data.order.phone,
        vietqr_url: data.vietqr_url,
        bank_info: data.bank_info,
      });
      clearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đặt hàng thất bại.");
    } finally {
      setSubmitting(false);
    }
  }

  // Màn hình xác nhận đặt hàng + VietQR động
  if (confirmation) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
        <div className="bg-white rounded-3xl border border-emerald-200 p-6 sm:p-8 shadow-card text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Đặt hàng thành công!
          </h1>
          <p className="text-sm text-slate-600">
            Cảm ơn <b>{confirmation.customer_name}</b>! Mã đơn hàng của bạn là{" "}
            <span className="font-mono font-extrabold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg">
              {confirmation.order_code}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            Nhân viên IOHOME đã nhận thông báo đơn hàng và sẽ gọi xác nhận qua số{" "}
            <b>{confirmation.phone}</b>.
          </p>
        </div>

        {/* Khối chuyển khoản VietQR động */}
        {confirmation.payment_method === "vietqr" && confirmation.vietqr_url && (
          <div className="bg-white rounded-3xl border-2 border-brand-200 p-6 shadow-card space-y-4">
            <div className="text-center space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-bold">
                <QrCode className="w-4 h-4" />
                Quét mã VietQR — Tự điền sẵn số tiền & nội dung
              </span>
              <h2 className="font-extrabold text-lg text-slate-900">
                Chuyển khoản nhanh 24/7
              </h2>
            </div>

            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={confirmation.vietqr_url}
                alt={`VietQR ${confirmation.order_code}`}
                className="w-64 sm:w-72 rounded-2xl border border-slate-200 shadow-sm"
              />
            </div>

            {confirmation.bank_info && (
              <div className="bg-slate-50 rounded-2xl p-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Ngân hàng</span>
                  <span className="font-bold text-slate-900">
                    {getBankNameByBin(confirmation.bank_info.bank_bin)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Chủ tài khoản</span>
                  <span className="font-bold text-slate-900 uppercase">
                    {confirmation.bank_info.bank_owner.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Số tài khoản</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-slate-900">
                      {confirmation.bank_info.bank_account}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(confirmation.bank_info!.bank_account, "acc")
                      }
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-brand-50 text-brand-700"
                    >
                      {copiedKey === "acc" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Số tiền</span>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-red-600">
                      {formatVnd(confirmation.total_amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(String(confirmation.total_amount), "amt")
                      }
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-brand-50 text-brand-700"
                    >
                      {copiedKey === "amt" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Nội dung CK</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-brand-700">
                      {confirmation.order_code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(confirmation.order_code, "code")}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-brand-50 text-brand-700"
                    >
                      {copiedKey === "code" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href={`/tra-cuu?tab=order&q=${encodeURIComponent(confirmation.order_code)}`}
            className="px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold"
          >
            Tra cứu trạng thái đơn hàng
          </Link>
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-bold"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center text-slate-500">
        Đang tải thông tin đặt hàng...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-bold text-slate-900">
          Chưa có sản phẩm trong giỏ hàng
        </h1>
        <Link
          href="/san-pham"
          className="inline-block px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold"
        >
          Chọn sản phẩm Smarthome
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-6xl mx-auto px-3 sm:px-4 py-6 pb-24 lg:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: Thông tin giao hàng & thanh toán */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-card">
          <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-brand-600" />
            Thông tin giao hàng nhanh
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Họ và tên người nhận *
              </label>
              <input
                required
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Nguyễn Văn An"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Số điện thoại *
              </label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="VD: 0909123456"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
              />
            </div>
          </div>

          {/* Tỉnh/Thành -> Quận/Huyện -> Phường/Xã */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tỉnh / Thành phố *
              </label>
              <select
                required
                value={province}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  setProvince(nextProv);
                  const found = VIETNAM_PROVINCES.find(
                    (p) => p.name === nextProv
                  );
                  if (found && found.districts.length > 0) {
                    setDistrict(found.districts[0].name);
                    setWard(found.districts[0].wards[0] || "");
                  } else {
                    setDistrict("");
                    setWard("");
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-brand-500"
              >
                {ALL_PROVINCE_NAMES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Quận / Huyện *
              </label>
              {provinceObj ? (
                <select
                  required
                  value={district}
                  onChange={(e) => {
                    const nextDist = e.target.value;
                    setDistrict(nextDist);
                    const dFound = provinceObj.districts.find(
                      (d) => d.name === nextDist
                    );
                    setWard(dFound?.wards[0] || "");
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-brand-500"
                >
                  {provinceObj.districts.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Nhập Quận / Huyện"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Phường / Xã *
              </label>
              {districtObj && districtObj.wards.length > 0 ? (
                <select
                  required
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-brand-500"
                >
                  {districtObj.wards.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  type="text"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  placeholder="Nhập Phường / Xã"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Số nhà, tên đường, chung cư *
            </label>
            <input
              required
              type="text"
              value={addressDetail}
              onChange={(e) => setAddressDetail(e.target.value)}
              placeholder="VD: 128 Nguyễn Thị Minh Khai, Căn hộ B12.05"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Ghi chú đơn hàng (tùy chọn)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Giao giờ hành chính, cần kỹ thuật gọi tư vấn đấu nối..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {/* Phương thức thanh toán */}
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-card">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-brand-600" />
            Phương thức thanh toán
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={`p-4 rounded-2xl border-2 cursor-pointer transition flex items-start gap-3 ${
                paymentMethod === "cod"
                  ? "border-brand-600 bg-brand-50/50"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="payment_method"
                checked={paymentMethod === "cod"}
                onChange={() => setPaymentMethod("cod")}
                className="mt-1 accent-brand-600"
              />
              <div>
                <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-emerald-600" />
                  Thanh toán COD
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kiểm tra ngoại quan hàng rồi thanh toán tiền mặt cho shipper.
                </p>
              </div>
            </label>

            <label
              className={`p-4 rounded-2xl border-2 cursor-pointer transition flex items-start gap-3 ${
                paymentMethod === "vietqr"
                  ? "border-brand-600 bg-brand-50/50"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="payment_method"
                checked={paymentMethod === "vietqr"}
                onChange={() => setPaymentMethod("vietqr")}
                className="mt-1 accent-brand-600"
              />
              <div>
                <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-brand-600" />
                  Chuyển khoản VietQR
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hiện ngay mã QR động điền sẵn số tiền & mã đơn để quét trên app
                  ngân hàng.
                </p>
              </div>
            </label>
          </div>
        </div>
      </div>

      {/* Right: Tóm tắt đơn hàng */}
      <div className="lg:col-span-5">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-card sticky top-24">
          <h2 className="font-extrabold text-slate-900">
            Đơn hàng của bạn ({items.reduce((s, i) => s + i.quantity, 0)} SP)
          </h2>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1 divide-y divide-slate-100">
            {items.map((item) => (
              <div
                key={item.key}
                className="pt-2.5 first:pt-0 flex items-center gap-3"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.image_url}
                  alt={item.product_name}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-100 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-800 line-clamp-1">
                    {item.product_name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {item.variant_name ? `${item.variant_name} • ` : ""}SL:{" "}
                    {item.quantity}
                  </div>
                </div>
                <div className="text-xs font-extrabold text-slate-900 shrink-0">
                  {formatVnd(item.unit_price * item.quantity)}
                </div>
              </div>
            ))}
          </div>

          {/* Chọn nhanh voucher */}
          {vouchers.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-slate-600">
                Chọn Voucher 1 chạm:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {vouchers.map((v) => {
                  const ok = subtotal >= v.min_order;
                  const picked =
                    selectedVoucherCode.toUpperCase() === v.code.toUpperCase();
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={!ok}
                      onClick={() =>
                        setSelectedVoucherCode(picked ? "" : v.code)
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        picked
                          ? "bg-orange-600 text-white border-orange-600"
                          : ok
                          ? "bg-orange-50 text-orange-800 border-orange-200"
                          : "bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed"
                      }`}
                    >
                      {v.code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="border-t border-slate-100 pt-3 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Tạm tính</span>
              <span className="font-semibold">{formatVnd(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Giảm giá ({activeVoucher?.code})</span>
                <span className="font-bold">-{formatVnd(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Phí giao hàng</span>
              <span className="font-semibold">
                {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-100">
              <span>Tổng cộng</span>
              <span className="text-red-600 text-xl">
                {formatVnd(totalAmount)}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-accent-600 hover:bg-accent-500 text-white font-extrabold text-sm shadow transition disabled:opacity-50"
          >
            {submitting
              ? "Đang gửi đơn hàng..."
              : `Xác nhận đặt hàng (${formatVnd(totalAmount)})`}
          </button>

          <div className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            Bảo hành điện tử UID chính hãng • Hỗ trợ kỹ thuật 1-1
          </div>
        </div>
      </div>
    </form>
  );
}

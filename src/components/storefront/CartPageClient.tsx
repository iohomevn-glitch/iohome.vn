"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Minus,
  Plus,
  ShoppingBag,
  Ticket,
  Trash2,
  Truck,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatVnd } from "@/lib/format";
import type { PublicSettings, Voucher } from "@/types/database";

export function CartPageClient({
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
    updateQty,
    removeItem,
    hydrated,
  } = useCart();

  const [manualCode, setManualCode] = useState(selectedVoucherCode);
  const [voucherMsg, setVoucherMsg] = useState("");

  const activeVoucher = useMemo(() => {
    if (!selectedVoucherCode) return null;
    const found = vouchers.find(
      (v) => v.code.toUpperCase() === selectedVoucherCode.toUpperCase()
    );
    if (!found) return null;
    if (subtotal < found.min_order) return null;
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

  const shippingFee = items.length === 0 ? 0 : hasFreeship ? 0 : settings.flat_shipping_fee;
  const total = Math.max(0, subtotal - discountAmount + shippingFee);
  const needForFreeship = Math.max(0, settings.freeship_threshold - subtotal);

  function applyManualVoucher(e: React.FormEvent) {
    e.preventDefault();
    const code = manualCode.trim().toUpperCase();
    if (!code) {
      setSelectedVoucherCode("");
      setVoucherMsg("");
      return;
    }
    const v = vouchers.find((x) => x.code.toUpperCase() === code);
    if (!v) {
      setVoucherMsg("Mã giảm giá không tồn tại hoặc đã hết hạn.");
      return;
    }
    if (subtotal < v.min_order) {
      setVoucherMsg(
        `Mã ${v.code} áp dụng cho đơn từ ${formatVnd(v.min_order)} trở lên.`
      );
      return;
    }
    setSelectedVoucherCode(v.code);
    setVoucherMsg(`Đã áp dụng mã ${v.code} thành công!`);
  }

  if (!hydrated) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 text-center text-slate-500">
        Đang tải giỏ hàng...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-brand-50 text-brand-600 mx-auto flex items-center justify-center">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Giỏ hàng của bạn đang trống
        </h1>
        <p className="text-sm text-slate-500">
          Khám phá các thiết bị Nhà Thông Minh Tuya, Công tắc Wi-Fi/Zigbee, Khóa
          cửa vân tay & Camera AI VISION chính hãng.
        </p>
        <Link
          href="/san-pham"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-600 text-white font-bold text-sm hover:bg-brand-700"
        >
          Mua sắm ngay <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-6 pb-24 lg:pb-8 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Giỏ hàng ({items.reduce((s, i) => s + i.quantity, 0)} sản phẩm)
        </h1>
        <Link
          href="/san-pham"
          className="text-xs sm:text-sm font-semibold text-brand-600 hover:underline"
        >
          + Mua thêm sản phẩm
        </Link>
      </div>

      {/* Thanh tiến độ Freeship */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-emerald-900">
        <Truck className="w-5 h-5 text-emerald-600 shrink-0" />
        {hasFreeship ? (
          <span>
            Tuyệt vời! Đơn hàng của bạn được <b>MIỄN PHÍ VẬN CHUYỂN</b>.
          </span>
        ) : (
          <span>
            Mua thêm <b>{formatVnd(needForFreeship)}</b> để được{" "}
            <b>Miễn phí vận chuyển toàn quốc</b> (hoặc chọn mã <b>FREESHIP</b>).
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Danh sách sản phẩm */}
        <div className="lg:col-span-7 space-y-3">
          {items.map((item) => (
            <div
              key={item.key}
              className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex gap-3.5 shadow-card"
            >
              <Link
                href={`/san-pham/${item.slug}`}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-100"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.image_url}
                  alt={item.product_name}
                  className="w-full h-full object-cover"
                />
              </Link>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/san-pham/${item.slug}`}
                      className="text-sm font-bold text-slate-900 hover:text-brand-600 line-clamp-2 leading-snug"
                    >
                      {item.product_name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {item.variant_name && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                          {item.variant_name}
                        </span>
                      )}
                      {item.is_addon && (
                        <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-700 text-[10px] font-extrabold">
                          Deal sốc mua kèm
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                    aria-label="Xóa sản phẩm"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-red-600 text-sm sm:text-base">
                    {formatVnd(item.unit_price)}
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, item.quantity - 1)}
                      className="p-1.5 text-slate-600 hover:text-slate-900"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, item.quantity + 1)}
                      className="p-1.5 text-slate-600 hover:text-slate-900"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Tóm tắt & Voucher */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-card">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Ticket className="w-4 h-4 text-accent-600" />
              Mã giảm giá / Voucher 1 chạm
            </h2>

            {vouchers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {vouchers.map((v) => {
                  const eligible = subtotal >= v.min_order;
                  const picked =
                    selectedVoucherCode.toUpperCase() === v.code.toUpperCase();
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={!eligible}
                      onClick={() => {
                        if (picked) {
                          setSelectedVoucherCode("");
                          setManualCode("");
                          setVoucherMsg("");
                        } else {
                          setSelectedVoucherCode(v.code);
                          setManualCode(v.code);
                          setVoucherMsg(`Đang áp dụng mã ${v.code}`);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-left text-xs transition ${
                        picked
                          ? "bg-orange-600 text-white border-orange-600 font-bold"
                          : eligible
                          ? "bg-orange-50 text-orange-900 border-dashed border-orange-300 hover:bg-orange-100"
                          : "bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed"
                      }`}
                    >
                      <div className="flex items-center gap-1 font-extrabold">
                        {v.code}
                        {picked && <Check className="w-3.5 h-3.5" />}
                      </div>
                      <div className="text-[10px] opacity-90">{v.title}</div>
                    </button>
                  );
                })}
              </div>
            )}

            <form onSubmit={applyManualVoucher} className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Nhập mã voucher..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                Áp dụng
              </button>
            </form>
            {voucherMsg && (
              <p className="text-xs text-brand-700 font-medium">{voucherMsg}</p>
            )}

            <div className="border-t border-slate-100 pt-3 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Tạm tính</span>
                <span className="font-semibold text-slate-900">
                  {formatVnd(subtotal)}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Giảm giá ({activeVoucher?.code})</span>
                  <span className="font-bold">-{formatVnd(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Phí vận chuyển dự kiến</span>
                <span className="font-semibold text-slate-900">
                  {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-100">
                <span>Tổng thanh toán</span>
                <span className="text-red-600 text-lg">{formatVnd(total)}</span>
              </div>
            </div>

            <Link
              href="/dat-hang"
              className="block w-full text-center py-3.5 rounded-xl bg-accent-600 hover:bg-accent-500 text-white font-extrabold text-sm shadow transition"
            >
              Tiến hành đặt hàng (Không cần tài khoản)
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Checkout Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 px-4 pt-2.5 pb-safe shadow-sticky flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] text-slate-500">Tổng thanh toán</div>
          <div className="text-lg font-extrabold text-red-600">
            {formatVnd(total)}
          </div>
        </div>
        <Link
          href="/dat-hang"
          className="px-6 py-3 rounded-xl bg-accent-600 text-white font-extrabold text-sm shadow"
        >
          Đặt hàng ngay
        </Link>
      </div>
    </div>
  );
}

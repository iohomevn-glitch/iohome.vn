"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Printer,
  QrCode,
} from "lucide-react";
import type { PublicSettings, ReceiptItem, ReceiptStatus } from "@/types/database";
import { formatDateTimeVN, formatVnd } from "@/lib/format";
import { buildVietQrUrl, getBankNameByBin } from "@/lib/vietqr";

export interface PublicReceiptData {
  receipt_code: string;
  customer_name: string;
  phone: string;
  address: string | null;
  items_json: ReceiptItem[];
  total_amount: number;
  payment_method: "cash" | "vietqr";
  account_type?: "personal" | "company";
  buyer_company_name?: string | null;
  buyer_tax_code?: string | null;
  buyer_invoice_email?: string | null;
  status: ReceiptStatus;
  paid_at: string | null;
  void_at: string | null;
  void_note: string | null;
  note: string | null;
  link_expires_at: string;
  created_at: string;
}

export function PublicReceiptView({
  receipt,
  settings,
}: {
  receipt: PublicReceiptData;
  settings: PublicSettings;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [savingImg, setSavingImg] = useState(false);
  const [copied, setCopied] = useState("");

  const items = Array.isArray(receipt.items_json) ? receipt.items_json : [];
  const isPaid = receipt.status === "paid";
  const isVoid = receipt.status === "void";
  const isCompanyAccount = receipt.account_type === "company";

  const activeBankBin = isCompanyAccount
    ? settings.company_bank_bin || settings.bank_bin
    : settings.bank_bin;
  const activeBankAccount = isCompanyAccount
    ? (settings.company_bank_account || "").trim()
    : (settings.bank_account || "").trim();
  const activeBankOwner = isCompanyAccount
    ? (
        settings.company_bank_owner ||
        settings.company_legal_name ||
        ""
      )
        .trim()
        .toUpperCase()
    : (settings.bank_owner || "").trim().toUpperCase();

  const vietQrUrl =
    !isPaid && !isVoid && activeBankAccount
      ? buildVietQrUrl({
          bankBin: activeBankBin,
          accountNo: activeBankAccount,
          accountName: activeBankOwner,
          amount: receipt.total_amount,
          addInfo: receipt.receipt_code,
        })
      : null;

  function copyVal(val: string, key: string) {
    navigator.clipboard.writeText(val);
    setCopied(key);
    setTimeout(() => setCopied(""), 2000);
  }

  async function handleSavePng() {
    if (!cardRef.current) return;
    setSavingImg(true);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(cardRef.current, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        cacheBust: true,
      });
      const link = document.createElement("a");
      link.download = `Phieu-Thu-${receipt.receipt_code}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      alert("Không thể xuất ảnh tự động trên trình duyệt này, vui lòng dùng nút In PDF hoặc chụp màn hình.");
    } finally {
      setSavingImg(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Thanh nút Lưu ảnh / In PDF */}
      <div className="no-print flex items-center justify-between gap-2">
        <Link
          href="/"
          className="text-xs font-bold text-brand-700 hover:underline"
        >
          ← IOHOME.VN
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={savingImg}
            onClick={handleSavePng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 shadow-xs disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {savingImg ? "Đang tạo ảnh..." : "Lưu ảnh"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 shadow-xs"
          >
            <Printer className="w-4 h-4" />
            In PDF
          </button>
        </div>
      </div>

      {/* Phiếu thu chính */}
      <div
        ref={cardRef}
        className="print-card relative bg-white rounded-3xl border border-slate-200 shadow-card overflow-hidden"
      >
        {/* Header thương hiệu */}
        <div className="p-5 sm:p-6 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-2xl p-1.5 shadow-sm shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-iohome.png"
                alt="IOHOME.VN"
                className="h-10 w-auto object-contain"
              />
            </div>
            <div>
              <div className="font-extrabold text-base sm:text-lg leading-tight">
                {isCompanyAccount && settings.company_legal_name
                  ? settings.company_legal_name
                  : "IOHOME.VN"}
              </div>
              {isCompanyAccount && settings.company_tax_code && (
                <div className="text-[11px] text-amber-300 font-mono font-bold">
                  MST: {settings.company_tax_code}
                </div>
              )}
              <div className="text-[11px] text-slate-300">
                {settings.address}
              </div>
              <div className="text-[11px] text-slate-300">
                Hotline: {settings.hotline}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
              {isCompanyAccount ? "Phiếu thu Công ty (VAT)" : "Phiếu thu điện tử"}
            </div>
            <div className="font-mono font-extrabold text-base text-amber-300">
              {receipt.receipt_code}
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 relative">
          {/* Dấu đóng mộc ĐÃ THANH TOÁN hoặc ĐÃ HỦY */}
          {isPaid && (
            <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-500 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-lg font-black tracking-wide text-emerald-800 uppercase">
                    ĐÃ THANH TOÁN
                  </div>
                  <div className="text-xs text-emerald-700">
                    Xác nhận lúc: <b>{formatDateTimeVN(receipt.paid_at)}</b> •{" "}
                    {receipt.payment_method === "cash"
                      ? "Tiền mặt"
                      : "Chuyển khoản VietQR"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {isVoid && (
            <div className="rounded-2xl bg-red-50 border-2 border-red-400 p-4 flex items-start gap-3">
              <Ban className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-base font-black text-red-700 uppercase">
                  PHIẾU THU ĐÃ HỦY (VOID)
                </div>
                <div className="text-xs text-red-700 mt-0.5">
                  Thời gian hủy: {formatDateTimeVN(receipt.void_at)}
                  {receipt.void_note ? ` • Lý do: ${receipt.void_note}` : ""}
                </div>
              </div>
            </div>
          )}

          {!isPaid && !isVoid && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-bold text-amber-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                {receipt.status === "cash_reported"
                  ? "Kỹ thuật đã báo thu tiền mặt (Chờ Admin xác nhận)"
                  : "Trạng thái: Chờ thanh toán"}
              </span>
              <span className="text-xs text-slate-500">
                {formatDateTimeVN(receipt.created_at)}
              </span>
            </div>
          )}

          {/* Thông tin khách hàng */}
          <div className="text-sm space-y-1.5 bg-slate-50 rounded-2xl p-4 border border-slate-100">
            {receipt.buyer_company_name && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Đơn vị / Công ty:</span>
                <span className="font-extrabold text-indigo-900 text-right">
                  {receipt.buyer_company_name}
                </span>
              </div>
            )}
            {receipt.buyer_tax_code && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Mã số thuế (MST):</span>
                <span className="font-mono font-bold text-slate-900">
                  {receipt.buyer_tax_code}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Người nộp tiền:</span>
              <span className="font-bold text-slate-900">
                {receipt.customer_name}
              </span>
            </div>
            {receipt.phone && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Số điện thoại:</span>
                <span className="font-semibold text-slate-800">
                  {receipt.phone}
                </span>
              </div>
            )}
            {receipt.buyer_invoice_email && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Email hóa đơn VAT:</span>
                <span className="font-medium text-slate-800 text-right">
                  {receipt.buyer_invoice_email}
                </span>
              </div>
            )}
            {receipt.address && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Địa chỉ:</span>
                <span className="text-slate-700 text-right">
                  {receipt.address}
                </span>
              </div>
            )}
          </div>

          {/* Chi tiết khoản thu */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="text-left px-3.5 py-2.5 font-bold">
                    Nội dung khoản thu
                  </th>
                  <th className="text-center px-2 py-2.5 font-bold w-12">SL</th>
                  <th className="text-right px-3.5 py-2.5 font-bold">
                    Thành tiền
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3.5 py-2.5 text-slate-800 font-medium">
                      {item.name}
                      <div className="text-[11px] text-slate-400">
                        Đơn giá: {formatVnd(item.unit_price)}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center font-semibold text-slate-700">
                      {item.qty}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-bold text-slate-900">
                      {formatVnd(item.unit_price * item.qty)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td
                    colSpan={2}
                    className="px-3.5 py-3 font-extrabold text-slate-900 text-base"
                  >
                    TỔNG CỘNG
                  </td>
                  <td className="px-3.5 py-3 text-right font-black text-red-600 text-xl">
                    {formatVnd(receipt.total_amount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {receipt.note && (
            <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5">
              <b>Ghi chú:</b> {receipt.note}
            </div>
          )}

          {/* Mã VietQR khi chưa thanh toán */}
          {!isPaid && !isVoid && isCompanyAccount && !activeBankAccount && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 text-center">
              Phiếu thu Công ty đang chờ cấu hình <b>Số TK Ngân hàng Công ty</b>{" "}
              (liên hệ Hotline <b>{settings.hotline}</b> để nhận thông tin chuyển
              khoản công ty).
            </div>
          )}

          {vietQrUrl && (
            <div
              className={`rounded-2xl border-2 p-4 space-y-3 text-center ${
                isCompanyAccount
                  ? "border-indigo-200 bg-indigo-50/40"
                  : "border-brand-200 bg-brand-50/40"
              }`}
            >
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${
                  isCompanyAccount ? "text-indigo-800" : "text-brand-800"
                }`}
              >
                <QrCode className="w-4 h-4" />
                {isCompanyAccount
                  ? "Quét mã VietQR — Chuyển khoản Tài khoản Công ty (VAT)"
                  : "Quét mã VietQR để chuyển khoản nhanh"}
              </div>

              <div className="flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={vietQrUrl}
                  alt={`VietQR ${receipt.receipt_code}`}
                  className="w-60 rounded-2xl border border-slate-200 bg-white shadow-xs"
                />
              </div>

              <div className="text-xs text-slate-700 space-y-1.5 max-w-xs mx-auto text-left bg-white rounded-xl p-3 border border-slate-200">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Ngân hàng:</span>
                  <b className="text-right">{getBankNameByBin(activeBankBin)}</b>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">Số TK:</span>
                  <button
                    type="button"
                    onClick={() => copyVal(activeBankAccount, "acc")}
                    className="inline-flex items-center gap-1 font-mono font-bold text-brand-700"
                  >
                    {activeBankAccount}
                    {copied === "acc" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Chủ TK:</span>
                  <b className="text-right uppercase">{activeBankOwner}</b>
                </div>
                {isCompanyAccount && settings.company_tax_code && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">MST bên thu:</span>
                    <b className="font-mono">{settings.company_tax_code}</b>
                  </div>
                )}
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">Nội dung:</span>
                  <button
                    type="button"
                    onClick={() => copyVal(receipt.receipt_code, "code")}
                    className="inline-flex items-center gap-1 font-mono font-bold text-brand-700"
                  >
                    {receipt.receipt_code}
                    {copied === "code" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="text-[11px] text-slate-400 text-center pt-2 border-t border-slate-100">
            Liên kết bảo mật có hiệu lực đến{" "}
            <b>{formatDateTimeVN(receipt.link_expires_at)}</b>.
          </div>
        </div>
      </div>
    </div>
  );
}

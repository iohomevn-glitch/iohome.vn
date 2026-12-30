"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import type { PublicSettings } from "@/types/database";
import { formatDateTimeVN, formatVnd } from "@/lib/format";
import { buildVietQrUrl, getBankNameByBin } from "@/lib/vietqr";

export interface PublicTicketData {
  ticket_code: string;
  type: "install" | "warranty" | "repair";
  uids_json: string[];
  customer_name: string;
  phone: string;
  address: string | null;
  issue_description: string | null;
  resolution_note: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  fee_amount: number;
  status: string;
  before_images_json: string[];
  after_images_json: string[];
  link_expires_at: string;
  created_at: string;
}

const TYPE_MAP = {
  install: "Biên bản Lắp đặt Smarthome",
  warranty: "Biên bản Bảo hành Thiết bị",
  repair: "Biên bản Sửa chữa / Bảo dưỡng",
};

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  new: { label: "Mới tiếp nhận", cls: "bg-blue-100 text-blue-800" },
  in_progress: { label: "Đang xử lý", cls: "bg-amber-100 text-amber-800" },
  waiting_parts: { label: "Chờ linh kiện", cls: "bg-purple-100 text-purple-800" },
  completed: { label: "Đã nghiệm thu", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", cls: "bg-slate-200 text-slate-700" },
};

export function PublicTicketView({
  ticket,
  settings,
}: {
  ticket: PublicTicketData;
  settings: PublicSettings;
}) {
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const st = STATUS_MAP[ticket.status] || {
    label: ticket.status,
    cls: "bg-slate-100 text-slate-700",
  };
  const uids = Array.isArray(ticket.uids_json) ? ticket.uids_json : [];
  const beforeImgs = Array.isArray(ticket.before_images_json)
    ? ticket.before_images_json
    : [];
  const afterImgs = Array.isArray(ticket.after_images_json)
    ? ticket.after_images_json
    : [];

  const vietQrUrl =
    ticket.fee_amount > 0 && settings.bank_account
      ? buildVietQrUrl({
          bankBin: settings.bank_bin,
          accountNo: settings.bank_account,
          accountName: settings.bank_owner,
          amount: ticket.fee_amount,
          addInfo: ticket.ticket_code,
        })
      : null;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Top Action Bar */}
      <div className="no-print flex items-center justify-between gap-2">
        <Link
          href="/"
          className="text-xs font-bold text-brand-700 hover:underline"
        >
          ← IOHOME.VN
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-xs"
        >
          <Printer className="w-4 h-4" />
          In biên bản / PDF
        </button>
      </div>

      {/* Main Document */}
      <div className="print-card bg-white rounded-3xl border border-slate-200 shadow-card overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-brand-700 to-brand-900 text-white p-5 sm:p-6 flex flex-wrap items-start justify-between gap-3">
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
              <div className="font-extrabold text-lg tracking-tight">
                IOHOME.VN
              </div>
              <div className="text-xs text-brand-100">{settings.address}</div>
              <div className="text-xs text-brand-100">
                Hotline: {settings.hotline}
              </div>
            </div>
          </div>
          <div className="sm:text-right">
            <span
              className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold ${st.cls}`}
            >
              {st.label}
            </span>
            <div className="font-mono font-extrabold text-base mt-1.5">
              {ticket.ticket_code}
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Wrench className="w-5 h-5 text-brand-600" />
              {TYPE_MAP[ticket.type] || "Phiếu dịch vụ kỹ thuật"}
            </h1>
            <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Ngày lập: {formatDateTimeVN(ticket.created_at)}
              {ticket.completed_at && (
                <span>
                  {" "}
                  • Nghiệm thu: <b>{formatDateTimeVN(ticket.completed_at)}</b>
                </span>
              )}
            </div>
          </div>

          {/* Thông tin khách & kỹ thuật viên */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                Thông tin khách hàng
              </div>
              <div className="font-bold text-slate-900">
                {ticket.customer_name}
              </div>
              <div className="text-slate-600">SĐT: {ticket.phone}</div>
              {ticket.address && (
                <div className="text-xs text-slate-600 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                  <span>{ticket.address}</span>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-brand-50/50 border border-brand-100 space-y-1">
              <div className="text-[11px] font-bold uppercase text-brand-500">
                Kỹ thuật viên phụ trách
              </div>
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-brand-600" />
                {ticket.technician_name || "Đội kỹ thuật IOHOME"}
              </div>
              {ticket.technician_phone && (
                <div className="text-slate-600 text-xs">
                  Liên hệ: {ticket.technician_phone}
                </div>
              )}
            </div>
          </div>

          {/* Mô tả yêu cầu & Nội dung đã xử lý */}
          {ticket.issue_description && (
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase text-slate-400">
                Tình trạng ban đầu / Yêu cầu
              </div>
              <p className="text-sm text-slate-700 bg-slate-50 rounded-xl p-3">
                {ticket.issue_description}
              </p>
            </div>
          )}

          {ticket.resolution_note && (
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Nội dung kỹ thuật đã xử lý & nghiệm thu
              </div>
              <p className="text-sm text-slate-900 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 leading-relaxed whitespace-pre-line">
                {ticket.resolution_note}
              </p>
            </div>
          )}

          {/* Danh sách mã UID bảo hành */}
          {uids.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand-600" />
                Danh sách mã UID thiết bị gắn với phiếu ({uids.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {uids.map((uid) => (
                  <Link
                    key={uid}
                    href={`/tra-cuu?uid=${encodeURIComponent(uid)}`}
                    className="px-3 py-1.5 rounded-xl bg-brand-50 border border-brand-200 font-mono text-xs font-extrabold text-brand-800 hover:bg-brand-100"
                  >
                    {uid} → Tra cứu BH
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Ảnh trước & sau nghiệm thu */}
          {(beforeImgs.length > 0 || afterImgs.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {beforeImgs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-600">
                    Ảnh hiện trường TRƯỚC khi làm
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {beforeImgs.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setZoomImg(url)}
                        className="aspect-square rounded-xl overflow-hidden border border-slate-200"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt="Ảnh trước"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {afterImgs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-emerald-700">
                    Ảnh nghiệm thu SAU khi hoàn thành
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {afterImgs.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setZoomImg(url)}
                        className="aspect-square rounded-xl overflow-hidden border border-emerald-200"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt="Ảnh sau"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Chi phí & VietQR nếu có */}
          {ticket.fee_amount > 0 && (
            <div className="rounded-2xl border-2 border-brand-200 bg-brand-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-800">
                  Chi phí dịch vụ / linh kiện
                </span>
                <span className="text-xl font-extrabold text-red-600">
                  {formatVnd(ticket.fee_amount)}
                </span>
              </div>

              {vietQrUrl && (
                <div className="flex flex-col sm:flex-row items-center gap-4 pt-2 border-t border-brand-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={vietQrUrl}
                    alt="VietQR thanh toán dịch vụ"
                    className="w-44 rounded-xl border border-slate-200 bg-white"
                  />
                  <div className="text-xs text-slate-700 space-y-1 text-center sm:text-left">
                    <div className="font-bold text-brand-800 flex items-center justify-center sm:justify-start gap-1">
                      <QrCode className="w-4 h-4" /> Quét mã VietQR để thanh toán
                    </div>
                    <div>{getBankNameByBin(settings.bank_bin)}</div>
                    <div>
                      STK: <b className="font-mono">{settings.bank_account}</b>
                    </div>
                    <div className="uppercase">
                Chủ TK: {settings.bank_owner.toUpperCase()}
              </div>
                    <div>
                      Nội dung: <b className="font-mono">{ticket.ticket_code}</b>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="text-[11px] text-slate-400 text-center pt-2 border-t border-slate-100">
            Liên kết bảo mật có hiệu lực đến{" "}
            <b>{formatDateTimeVN(ticket.link_expires_at)}</b>. Sau thời gian này
            link tự động khóa để bảo vệ thông tin khách hàng.
          </div>
        </div>
      </div>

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
            alt="Zoom ảnh"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

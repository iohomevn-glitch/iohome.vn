"use client";

import React, { useState } from "react";
import {
  Ban,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { VnNumberInput } from "@/components/shared/VnNumberInput";
import type {
  Profile,
  PublicSettings,
  Receipt,
  ReceiptItem,
} from "@/types/database";
import {
  formatDateTimeVN,
  formatVnd,
  generateBusinessCode,
} from "@/lib/format";
import { buildVietQrUrl, getBankNameByBin } from "@/lib/vietqr";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  unpaid: { label: "Chờ thanh toán", cls: "bg-amber-100 text-amber-800" },
  cash_reported: {
    label: "Thợ báo đã thu tiền mặt",
    cls: "bg-blue-100 text-blue-800",
  },
  paid: { label: "ĐÃ THANH TOÁN", cls: "bg-emerald-100 text-emerald-800" },
  void: { label: "Đã hủy (Void)", cls: "bg-red-100 text-red-700" },
};

export function ReceiptsManager({
  initialReceipts,
  settings,
  currentProfile,
}: {
  initialReceipts: Receipt[];
  settings: PublicSettings;
  currentProfile: Profile;
}) {
  const isAdmin = currentProfile.role === "admin";
  const [receipts, setReceipts] = useState<Receipt[]>(initialReceipts);
  const [creating, setCreating] = useState(false);
  const [qrModal, setQrModal] = useState<Receipt | null>(null);
  const [voidModal, setVoidModal] = useState<Receipt | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [saving, setSaving] = useState(false);

  // Form tạo phiếu thu lẻ (thu cọc / chốt Zalo / công ty VAT)
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"vietqr" | "cash">("vietqr");
  const [accountType, setAccountType] = useState<"personal" | "company">("personal");
  const [buyerCompanyName, setBuyerCompanyName] = useState("");
  const [buyerTaxCode, setBuyerTaxCode] = useState("");
  const [buyerInvoiceEmail, setBuyerInvoiceEmail] = useState("");
  const [note, setNote] = useState("");
  const [lineItems, setLineItems] = useState<ReceiptItem[]>([
    { name: "Đặt cọc / Thanh toán thiết bị Smarthome", qty: 1, unit_price: 500000 },
  ]);

  function getPublicUrl(r: Receipt) {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_SITE_URL || "https://iohome.vn";
    return `${origin}/phieu-thu/${r.receipt_code}-${r.public_token}`;
  }

  function copyLink(r: Receipt) {
    navigator.clipboard.writeText(getPublicUrl(r));
    setCopiedId(r.id);
    setTimeout(() => setCopiedId(""), 2000);
  }

  async function runAction(
    id: string,
    payload: Record<string, unknown>,
    successAlert?: string
  ) {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/receipts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Thao tác thất bại.");
      setReceipts((prev) => prev.map((r) => (r.id === id ? data.receipt : r)));
      if (successAlert || data.message) {
        alert(successAlert || data.message);
      }
      return true;
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi xử lý phiếu thu.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateManualReceipt(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const validLines = lineItems.filter((l) => l.name.trim());
      const total = validLines.reduce(
        (s, l) => s + Number(l.unit_price || 0) * Math.max(1, Number(l.qty || 1)),
        0
      );
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("receipts")
        .insert({
          receipt_code: generateBusinessCode("PT"),
          customer_name: customerName.trim(),
          phone: phone.trim(),
          address: address.trim() || null,
          items_json: validLines,
          total_amount: total,
          payment_method: paymentMethod,
          account_type: accountType,
          buyer_company_name:
            accountType === "company" ? buyerCompanyName.trim() || null : null,
          buyer_tax_code:
            accountType === "company" ? buyerTaxCode.trim() || null : null,
          buyer_invoice_email:
            accountType === "company" ? buyerInvoiceEmail.trim() || null : null,
          status: "unpaid",
          note: note.trim() || null,
          created_by: currentProfile.id,
        })
        .select("*")
        .single();

      if (error || !data) throw new Error(error?.message || "Tạo phiếu thu lỗi.");
      setReceipts((prev) => [data as Receipt, ...prev]);
      setCreating(false);
      setCustomerName("");
      setPhone("");
      setAddress("");
      setAccountType("personal");
      setBuyerCompanyName("");
      setBuyerTaxCode("");
      setBuyerInvoiceEmail("");
      setNote("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi tạo phiếu thu.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmVoid(e: React.FormEvent) {
    e.preventDefault();
    if (!voidModal) return;
    const ok = await runAction(voidModal.id, {
      action: "void",
      void_note: voidReason,
    });
    if (ok) {
      setVoidModal(null);
      setVoidReason("");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            {isAdmin ? "Quản lý Phiếu thu điện tử" : "Thu tiền phiếu của tôi"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {isAdmin
              ? "Tạo phiếu thu lẻ / từ đơn / từ phiếu dịch vụ, xác nhận thanh toán, gia hạn 24h & hủy mềm soft-void"
              : "Bật mã VietQR để khách quét hoặc báo đã thu tiền mặt chờ Admin xác nhận"}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Tạo phiếu thu lẻ
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {receipts.map((r) => {
          const st = STATUS_BADGE[r.status] || STATUS_BADGE.unpaid;
          const isExpired = new Date(r.link_expires_at).getTime() <= Date.now();
          return (
            <div
              key={r.id}
              className={`bg-white rounded-2xl border p-4 shadow-card space-y-3 ${
                r.status === "void"
                  ? "border-red-200 opacity-75"
                  : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-brand-700 text-sm">
                      {r.receipt_code}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}
                    >
                      {st.label}
                    </span>
                    {r.account_type === "company" && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-100 text-indigo-800">
                        TK Công ty (VAT)
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 mt-1">
                    {r.customer_name} • {r.phone}
                  </div>
                  {(r.buyer_company_name || r.buyer_tax_code) && (
                    <div className="text-xs font-semibold text-indigo-800">
                      {r.buyer_company_name}
                      {r.buyer_tax_code ? ` • MST: ${r.buyer_tax_code}` : ""}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Tạo lúc: {formatDateTimeVN(r.created_at)}
                    {r.paid_at ? ` • Thu lúc: ${formatDateTimeVN(r.paid_at)}` : ""}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-black text-red-600">
                    {formatVnd(r.total_amount)}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    {r.payment_method}
                  </div>
                </div>
              </div>

              {r.status === "void" && r.void_note && (
                <div className="text-xs text-red-700 bg-red-50 rounded-xl p-2.5">
                  <b>Lý do hủy (void):</b> {r.void_note} ({formatDateTimeVN(r.void_at)})
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                {r.status !== "paid" && r.status !== "void" && (
                  <button
                    type="button"
                    onClick={() => setQrModal(r)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Bật mã VietQR
                  </button>
                )}

                {/* Thợ báo đã thu tiền mặt */}
                {!isAdmin && r.status === "unpaid" && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      runAction(r.id, { action: "report_cash" })
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    Báo đã thu tiền mặt
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => copyLink(r)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
                >
                  {copiedId === r.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Đã copy link
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy link 24h
                    </>
                  )}
                </button>

                <a
                  href={getPublicUrl(r)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Xem
                </a>
              </div>

              {/* Admin-only financial actions */}
              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {r.status !== "paid" && r.status !== "void" && (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          runAction(r.id, {
                            action: "mark_paid",
                            payment_method: "vietqr",
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Xác nhận thu (VietQR)
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          runAction(r.id, {
                            action: "mark_paid",
                            payment_method: "cash",
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        Xác nhận thu (Tiền mặt)
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => runAction(r.id, { action: "extend_24h" })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {isExpired ? "Hết hạn — Gia hạn 24h" : "+24h"}
                  </button>

                  {r.status !== "void" && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoidModal(r);
                        setVoidReason("");
                      }}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Hủy phiếu
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {receipts.length === 0 && (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Chưa có phiếu thu nào.
          </div>
        )}
      </div>

      {/* Modal bật VietQR thu tiền ngay tại hiện trường */}
      {qrModal && (() => {
        const isCompanyRec = qrModal.account_type === "company";
        const activeBin = isCompanyRec
          ? settings.company_bank_bin || settings.bank_bin
          : settings.bank_bin;
        const activeAcc = isCompanyRec
          ? settings.company_bank_account || ""
          : settings.bank_account;
        const activeOwner = isCompanyRec
          ? (
              settings.company_bank_owner ||
              settings.company_legal_name ||
              ""
            ).toUpperCase()
          : settings.bank_owner.toUpperCase();

        return (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setQrModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-sm p-5 text-center space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-extrabold text-brand-700">
                  {qrModal.receipt_code}
                </span>
                {isCompanyRec && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                    TK Công ty
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-2xl font-black text-red-600">
              {formatVnd(qrModal.total_amount)}
            </div>
            {activeAcc ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={buildVietQrUrl({
                    bankBin: activeBin,
                    accountNo: activeAcc,
                    accountName: activeOwner,
                    amount: Number(qrModal.total_amount),
                    addInfo: qrModal.receipt_code,
                  })}
                  alt="VietQR"
                  className="w-64 mx-auto rounded-2xl border border-slate-200"
                />
                <div className="text-xs text-slate-600">
                  {getBankNameByBin(activeBin)} •{" "}
                  <b className="font-mono">{activeAcc}</b>
                  <br />
                  <span className="font-semibold uppercase">{activeOwner}</span>
                </div>
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Chưa cấu hình <b>Số TK Ngân hàng Công ty</b> tại{" "}
                <code>/admin/settings</code> nên chưa tạo được mã VietQR Công ty.
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Modal Soft-Void Phiếu thu (bắt buộc nhập lý do) */}
      {voidModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVoid}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-red-700 flex items-center gap-1.5">
                <Ban className="w-4 h-4" />
                Hủy mềm (Soft-Void) {voidModal.receipt_code}
              </h3>
              <button
                type="button"
                onClick={() => setVoidModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Dữ liệu tài chính không được xóa cứng. Phiếu thu sẽ chuyển sang
              trạng thái <b>void</b> và lưu vết thời gian + lý do hủy.
            </p>
            <textarea
              required
              rows={3}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Nhập lý do hủy phiếu thu (bắt buộc) *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-red-200 text-sm outline-none focus:border-red-500"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm"
            >
              Xác nhận hủy phiếu (Soft-Void)
            </button>
          </form>
        </div>
      )}

      {/* Modal Tạo phiếu thu lẻ (Admin) */}
      {creating && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateManualReceipt}
            className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h2 className="font-extrabold text-slate-900">
                Tạo phiếu thu lẻ (Cọc / Chốt Zalo)
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chọn TK Cá nhân hay TK Công ty (VAT) */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAccountType("personal")}
                className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold transition ${
                  accountType === "personal"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                TK Cá nhân (Không VAT)
              </button>
              <button
                type="button"
                onClick={() => setAccountType("company")}
                className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold transition ${
                  accountType === "company"
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                }`}
              >
                TK Công ty (Xuất VAT)
              </button>
            </div>

            {accountType === "company" && (
              <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="text-xs font-bold text-indigo-900">
                  Thông tin Công ty khách hàng (bên mua — tùy chọn)
                </div>
                <input
                  placeholder="Tên Công ty khách hàng (VD: CÔNG TY TNHH ABC)"
                  value={buyerCompanyName}
                  onChange={(e) => setBuyerCompanyName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    placeholder="Mã số thuế (MST)"
                    value={buyerTaxCode}
                    onChange={(e) => setBuyerTaxCode(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-mono"
                  />
                  <input
                    type="email"
                    placeholder="Email nhận hóa đơn VAT"
                    value={buyerInvoiceEmail}
                    onChange={(e) => setBuyerInvoiceEmail(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Tên khách hàng *"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                required
                placeholder="Số điện thoại *"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <input
              placeholder="Địa chỉ (tùy chọn)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Chi tiết khoản thu
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setLineItems((prev) => [
                      ...prev,
                      { name: "", qty: 1, unit_price: 0 },
                    ])
                  }
                  className="text-xs font-bold text-brand-600"
                >
                  + Thêm dòng
                </button>
              </div>
              {lineItems.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    required
                    placeholder="Nội dung"
                    value={line.name}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, name: e.target.value } : x
                        )
                      )
                    }
                    className="col-span-6 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                  <VnNumberInput
                    value={line.qty}
                    onValueChange={(_, num) =>
                      setLineItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, qty: Math.max(1, num || 1) } : x
                        )
                      )
                    }
                    className="col-span-2 px-2 py-2 rounded-lg border border-slate-200 text-xs text-center font-bold"
                  />
                  <VnNumberInput
                    value={line.unit_price}
                    onValueChange={(_, num) =>
                      setLineItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, unit_price: num } : x
                        )
                      )
                    }
                    placeholder="VD: 500.000"
                    className="col-span-3 px-2 py-2 rounded-lg border border-slate-200 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLineItems((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as "vietqr" | "cash")
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="vietqr">Chuyển khoản VietQR</option>
                <option value="cash">Tiền mặt</option>
              </select>
              <input
                placeholder="Ghi chú phiếu thu"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 text-white font-bold text-sm"
            >
              {saving ? "Đang tạo..." : "Tạo phiếu thu"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

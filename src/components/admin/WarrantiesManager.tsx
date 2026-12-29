"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Plus,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DeviceWarranty, Product, Profile } from "@/types/database";
import { QrUidScanner } from "@/components/shared/QrUidScanner";
import { addMonthsToDate, calculateWarrantyRemaining } from "@/lib/warranty";
import { formatDateVN, normalizePhone } from "@/lib/format";

export function WarrantiesManager({
  initialWarranties,
  products,
  currentProfile,
}: {
  initialWarranties: DeviceWarranty[];
  products: Pick<Product, "id" | "name" | "warranty_months">[];
  currentProfile: Profile;
}) {
  const isAdmin = currentProfile.role === "admin";
  const [list, setList] = useState<DeviceWarranty[]>(initialWarranties);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  // Form kích hoạt UID mới (Admin & Thợ)
  const [uid, setUid] = useState("");
  const [productId, setProductId] = useState(products[0]?.id || "");
  const [customProductName, setCustomProductName] = useState(
    products[0]?.name || ""
  );
  const [warrantyMonths, setWarrantyMonths] = useState(
    products[0]?.warranty_months || 12
  );
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");

  // Modal Đổi mới 1-1 Swap UID (Chỉ Admin)
  const [swapTarget, setSwapTarget] = useState<DeviceWarranty | null>(null);
  const [newSwapUid, setNewSwapUid] = useState("");
  const [swapNote, setSwapNote] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.uid.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        w.customer_name.toLowerCase().includes(q) ||
        w.product_name.toLowerCase().includes(q)
    );
  }, [list, search]);

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback("");
    try {
      const cleanUid = uid.trim().toUpperCase();
      if (!cleanUid) throw new Error("Vui lòng nhập hoặc quét mã UID.");
      const now = new Date();
      const months = Math.max(1, Number(warrantyMonths) || 12);
      const expiresAt = addMonthsToDate(now, months).toISOString();

      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("device_warranties")
        .insert({
          uid: cleanUid,
          product_id: productId || null,
          product_name: customProductName.trim() || "Thiết bị Smarthome IOHOME",
          customer_name: customerName.trim(),
          phone: normalizePhone(phone.trim()),
          address: address.trim() || null,
          warranty_months: months,
          activated_at: now.toISOString(),
          expires_at: expiresAt,
          status: "active",
          note: note.trim() || null,
        })
        .select("*")
        .single();

      if (error) throw new Error(error.message);
      setList((prev) => [data as DeviceWarranty, ...prev]);
      setUid("");
      setNote("");
      setFeedback(`Đã kích hoạt bảo hành UID ${cleanUid} (${months} tháng) thành công!`);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Kích hoạt bảo hành thất bại."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSwapUid(e: React.FormEvent) {
    e.preventDefault();
    if (!swapTarget || !isAdmin) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/warranties/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_uid: swapTarget.uid,
          new_uid: newSwapUid.trim().toUpperCase(),
          note: swapNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Swap UID thất bại.");

      setList((prev) => [
        data.new_warranty as DeviceWarranty,
        ...prev.map((w) =>
          w.id === swapTarget.id
            ? {
                ...w,
                status: "swapped" as const,
                replaced_by_uid: newSwapUid.trim().toUpperCase(),
              }
            : w
        ),
      ]);
      setSwapTarget(null);
      setNewSwapUid("");
      setSwapNote("");
      setFeedback(data.message);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi đổi mới 1-1.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Bảo hành điện tử theo mã UID
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          {isAdmin
            ? "Kích hoạt bảo hành bằng quét camera QR/Barcode & duyệt đổi mới 1-1 (Swap UID)"
            : "Quét mã QR / nhập mã UID kích hoạt bảo hành tại công trình (không được sửa ngày hết hạn)"}
        </p>
      </div>

      {/* Form Kích hoạt bảo hành UID */}
      <form
        onSubmit={handleActivate}
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-brand-600" />
            Kích hoạt bảo hành UID mới
          </h2>
          <QrUidScanner
            compact
            buttonLabel="Quét tem UID bằng camera"
            onScan={(code) => setUid(code)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="Mã UID thiết bị *"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
          />
          <select
            value={productId}
            onChange={(e) => {
              const id = e.target.value;
              setProductId(id);
              const found = products.find((p) => p.id === id);
              if (found) {
                setCustomProductName(found.name);
                setWarrantyMonths(found.warranty_months);
              }
            }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="">-- Nhập tên thiết bị thủ công --</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.warranty_months}T)
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            min={1}
            max={60}
            value={warrantyMonths}
            onChange={(e) => setWarrantyMonths(Number(e.target.value || 12))}
            placeholder="Số tháng BH"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            value={customProductName}
            onChange={(e) => setCustomProductName(e.target.value)}
            placeholder="Tên sản phẩm hiển thị *"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Tên khách hàng *"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            required
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="SĐT khách hàng *"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Địa chỉ lắp đặt (tùy chọn)"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú kích hoạt (tùy chọn)"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <ShieldCheck className="w-4 h-4" />
          {saving ? "Đang lưu..." : "Kích hoạt bảo hành"}
        </button>

        {feedback && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {feedback}
          </p>
        )}
      </form>

      {/* Danh sách UID */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-extrabold text-slate-900">
            Danh sách thiết bị đã kích hoạt ({filtered.length})
          </h2>
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm UID, SĐT, khách hàng..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filtered.map((w) => {
            const rem = calculateWarrantyRemaining(w.expires_at, w.status);
            return (
              <div
                key={w.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-brand-700 text-sm">
                      {w.uid}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        rem.badgeVariant === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : rem.badgeVariant === "swapped"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {rem.label}
                    </span>
                    {w.replaced_from_uid && (
                      <span className="text-[11px] text-blue-700 font-semibold">
                        Đổi từ {w.replaced_from_uid}
                      </span>
                    )}
                    {w.replaced_by_uid && (
                      <span className="text-[11px] text-amber-800 font-semibold">
                        → Đã đổi sang {w.replaced_by_uid}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {w.product_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Khách: <b>{w.customer_name}</b> ({w.phone}) • KH:{" "}
                    {formatDateVN(w.activated_at)} → HH:{" "}
                    <b>{formatDateVN(w.expires_at)}</b>
                  </div>
                </div>

                {isAdmin && w.status === "active" && (
                  <button
                    type="button"
                    onClick={() => {
                      setSwapTarget(w);
                      setNewSwapUid("");
                      setSwapNote("");
                    }}
                    className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold shrink-0"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Đổi mới 1-1 (Swap UID)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Đổi mới 1-1 Swap UID (Chỉ Admin) */}
      {swapTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSwapUid}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-amber-600" />
                Đổi mới 1-1 (Swap UID)
              </h3>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div>
                UID cũ bị lỗi: <b className="font-mono">{swapTarget.uid}</b>
              </div>
              <div>Thiết bị: {swapTarget.product_name}</div>
              <div>
                Hạn BH giữ nguyên đến:{" "}
                <b>{formatDateVN(swapTarget.expires_at)}</b>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">
                Nhập hoặc quét mã UID thiết bị đổi mới *
              </label>
              <div className="flex gap-2">
                <input
                  required
                  value={newSwapUid}
                  onChange={(e) => setNewSwapUid(e.target.value)}
                  placeholder="VD: IOH-2026-9999"
                  className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
                <QrUidScanner
                  compact
                  buttonLabel="Quét"
                  onScan={(c) => setNewSwapUid(c)}
                />
              </div>
            </div>

            <input
              value={swapNote}
              onChange={(e) => setSwapNote(e.target.value)}
              placeholder="Lý do đổi mới (VD: Lỗi mạch cảm ứng)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm"
            >
              {saving ? "Đang xử lý..." : "Xác nhận đổi mới 1-1"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

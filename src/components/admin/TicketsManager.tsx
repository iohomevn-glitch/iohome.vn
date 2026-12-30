"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { VnNumberInput } from "@/components/shared/VnNumberInput";
import type {
  Profile,
  ServiceTicket,
  TicketStatus,
  TicketType,
} from "@/types/database";
import {
  formatDateTimeVN,
  formatVnd,
  generateBusinessCode,
} from "@/lib/format";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";
import { QrUidScanner } from "@/components/shared/QrUidScanner";

const STATUS_OPTIONS: { value: TicketStatus; label: string; cls: string }[] = [
  { value: "new", label: "Mới", cls: "bg-blue-100 text-blue-800" },
  { value: "in_progress", label: "Đang làm", cls: "bg-amber-100 text-amber-800" },
  {
    value: "waiting_parts",
    label: "Chờ linh kiện",
    cls: "bg-purple-100 text-purple-800",
  },
  {
    value: "completed",
    label: "Hoàn thành",
    cls: "bg-emerald-100 text-emerald-800",
  },
  { value: "cancelled", label: "Đã hủy", cls: "bg-slate-200 text-slate-700" },
];

const TYPE_LABEL: Record<TicketType, string> = {
  install: "Lắp đặt",
  warranty: "Bảo hành",
  repair: "Sửa chữa",
};

export function TicketsManager({
  initialTickets,
  technicians,
  currentProfile,
}: {
  initialTickets: ServiceTicket[];
  technicians: Profile[];
  currentProfile: Profile;
}) {
  const isAdmin = currentProfile.role === "admin";
  const [tickets, setTickets] = useState<ServiceTicket[]>(initialTickets);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [editing, setEditing] = useState<ServiceTicket | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [newUidInput, setNewUidInput] = useState("");

  // Form tạo phiếu mới (chỉ Admin)
  const [createForm, setCreateForm] = useState({
    type: "install" as TicketType,
    customer_name: "",
    phone: "",
    address: "",
    issue_description: "",
    technician_id: technicians[0]?.id || "",
    fee_amount: 0,
    uids: "",
  });

  const filtered = useMemo(() => {
    if (statusFilter === "open") {
      return tickets.filter((t) =>
        ["new", "in_progress", "waiting_parts"].includes(t.status)
      );
    }
    if (statusFilter === "all") return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  function getPublicUrl(t: ServiceTicket) {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_SITE_URL || "https://iohome.vn";
    return `${origin}/phieu/${t.ticket_code}-${t.public_token}`;
  }

  function copyPublicLink(t: ServiceTicket) {
    navigator.clipboard.writeText(getPublicUrl(t));
    setCopiedId(t.id);
    setTimeout(() => setCopiedId(""), 2000);
  }

  async function handleSaveEdit() {
    if (!editing) return;
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch(`/api/admin/tickets/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editing.status,
          resolution_note: editing.resolution_note || "",
          internal_note: editing.internal_note || "",
          uids_json: editing.uids_json || [],
          before_images_json: editing.before_images_json || [],
          after_images_json: editing.after_images_json || [],
          ...(isAdmin
            ? {
                type: editing.type,
                fee_amount: editing.fee_amount,
                technician_id: editing.technician_id,
                address: editing.address || "",
                issue_description: editing.issue_description || "",
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu thất bại.");

      setTickets((prev) =>
        prev.map((t) => (t.id === editing.id ? data.ticket : t))
      );
      setEditing(data.ticket);
      setMsg(
        data.auto_activated_count > 0
          ? `Đã lưu phiếu và tự động kích hoạt bảo hành cho ${data.auto_activated_count} mã UID!`
          : "Đã cập nhật phiếu dịch vụ thành công!"
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Lỗi cập nhật.");
    } finally {
      setSaving(false);
    }
  }

  async function handleExtend24h(ticketId: string) {
    const res = await fetch(`/api/admin/tickets/${ticketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "extend_24h" }),
    });
    const data = await res.json();
    if (res.ok && data.ticket) {
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? data.ticket : t))
      );
      if (editing?.id === ticketId) setEditing(data.ticket);
      setMsg("Đã gia hạn link công khai thêm 24 giờ!");
    } else {
      alert(data.error || "Không thể gia hạn link.");
    }
  }

  async function handleCreateReceiptFromTicket(t: ServiceTicket) {
    if (!isAdmin) return;
    const amount = Number(t.fee_amount || 0);
    const supabase = createSupabaseBrowserClient();
    const receiptCode = generateBusinessCode("PT");
    const { data, error } = await supabase
      .from("receipts")
      .insert({
        receipt_code: receiptCode,
        ticket_id: t.id,
        customer_name: t.customer_name,
        phone: t.phone,
        address: t.address,
        items_json: [
          {
            name: `Dịch vụ ${TYPE_LABEL[t.type]} (${t.ticket_code})`,
            qty: 1,
            unit_price: amount,
          },
        ],
        total_amount: amount,
        payment_method: "vietqr",
        status: "unpaid",
        note: `Tạo từ phiếu dịch vụ ${t.ticket_code}`,
        created_by: currentProfile.id,
      })
      .select("receipt_code, public_token")
      .single();

    if (error) {
      alert(`Lỗi tạo phiếu thu: ${error.message}`);
      return;
    }

    const origin = window.location.origin;
    const link = `${origin}/phieu-thu/${data.receipt_code}-${data.public_token}`;
    navigator.clipboard.writeText(link);
    alert(
      `Đã tạo phiếu thu ${data.receipt_code} (${formatVnd(
        amount
      )}) và sao chép sẵn link 24h gửi khách!`
    );
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const tech = technicians.find((t) => t.id === createForm.technician_id);
      const uidsArr = createForm.uids
        .split(/[\s,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      const { data, error } = await supabase
        .from("service_tickets")
        .insert({
          ticket_code: generateBusinessCode("DV"),
          type: createForm.type,
          customer_name: createForm.customer_name.trim(),
          phone: createForm.phone.trim(),
          address: createForm.address.trim() || null,
          issue_description: createForm.issue_description.trim() || null,
          technician_id: tech?.id || null,
          technician_name: tech?.full_name || null,
          technician_phone: tech?.phone || null,
          fee_amount: Math.max(0, Number(createForm.fee_amount) || 0),
          uids_json: uidsArr,
          status: "new",
        })
        .select("*")
        .single();

      if (error || !data) throw new Error(error?.message || "Tạo phiếu lỗi.");
      setTickets((prev) => [data as ServiceTicket, ...prev]);
      setCreating(false);
      setCreateForm({
        type: "install",
        customer_name: "",
        phone: "",
        address: "",
        issue_description: "",
        technician_id: technicians[0]?.id || "",
        fee_amount: 0,
        uids: "",
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi tạo phiếu.");
    } finally {
      setSaving(false);
    }
  }

  function addUidToEditing(uidRaw: string) {
    if (!editing) return;
    const clean = uidRaw.trim().toUpperCase();
    if (!clean) return;
    const current = Array.isArray(editing.uids_json) ? editing.uids_json : [];
    if (!current.includes(clean)) {
      setEditing({ ...editing, uids_json: [...current, clean] });
    }
    setNewUidInput("");
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            {isAdmin
              ? "Phiếu Lắp đặt / Bảo hành / Sửa chữa"
              : "Phiếu kỹ thuật được phân công"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {isAdmin
              ? "Phân công thợ, theo dõi ảnh hiện trường R2, gia hạn link 24h & tạo phiếu thu"
              : "Chụp ảnh trước-sau lên R2, quét UID kích hoạt bảo hành, gọi khách & mở bản đồ"}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Tạo phiếu mới
          </button>
        )}
      </div>

      {/* Status Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {[
          { key: "open", label: "Đang mở" },
          { key: "all", label: "Tất cả" },
          ...STATUS_OPTIONS.map((s) => ({ key: s.value, label: s.label })),
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setStatusFilter(f.key)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
              statusFilter === f.key
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Ticket Cards (Mobile-first 1-hand layout) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filtered.map((t) => {
          const st =
            STATUS_OPTIONS.find((s) => s.value === t.status) ||
            STATUS_OPTIONS[0];
          const mapsUrl = t.address
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                t.address
              )}`
            : null;
          const isExpired = new Date(t.link_expires_at).getTime() <= Date.now();

          return (
            <div
              key={t.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-extrabold text-brand-700 text-sm">
                      {t.ticket_code}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                      {TYPE_LABEL[t.type]}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}
                    >
                      {st.label}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 mt-1">
                    {t.customer_name} •{" "}
                    <span className="text-brand-700">{t.phone}</span>
                  </div>
                </div>
                {Number(t.fee_amount) > 0 && (
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400">Chi phí</div>
                    <div className="font-extrabold text-red-600 text-sm">
                      {formatVnd(t.fee_amount)}
                    </div>
                  </div>
                )}
              </div>

              {t.address && (
                <div className="text-xs text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{t.address}</span>
                </div>
              )}

              {t.issue_description && (
                <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-2.5 line-clamp-2">
                  {t.issue_description}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Thợ: <b>{t.technician_name || "Chưa gán"}</b>
                </span>
                <span>
                  UID: <b>{(t.uids_json || []).length}</b> • Ảnh:{" "}
                  <b>
                    {(t.before_images_json || []).length}/
                    {(t.after_images_json || []).length}
                  </b>
                </span>
              </div>

              {/* 1-hand quick actions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <a
                  href={`tel:${t.phone.replace(/\s+/g, "")}`}
                  className="py-2 px-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-emerald-100"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Gọi khách
                </a>

                {mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-2.5 rounded-xl bg-sky-50 text-sky-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-sky-100"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Bản đồ
                  </a>
                ) : (
                  <span className="py-2 px-2.5 rounded-xl bg-slate-50 text-slate-400 text-xs font-medium text-center">
                    Chưa có ĐC
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => copyPublicLink(t)}
                  className="py-2 px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-slate-200"
                >
                  {copiedId === t.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Đã copy
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Link 24h
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMsg("");
                    setEditing(t);
                  }}
                  className="py-2 px-2.5 rounded-xl bg-brand-600 text-white text-xs font-bold flex items-center justify-center gap-1 hover:bg-brand-700"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Xử lý
                </button>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => handleExtend24h(t.id)}
                    className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {isExpired ? "Link hết hạn — Gia hạn 24h" : "Gia hạn +24h"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateReceiptFromTicket(t)}
                    className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Tạo nhanh Phiếu thu
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Không có phiếu dịch vụ nào trong mục này.
          </div>
        )}
      </div>

      {/* Modal Xử lý Phiếu (Mobile-first Fullscreen Sheet) */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl max-h-[94vh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="font-mono font-extrabold text-sm">
                  {editing.ticket_code} • {TYPE_LABEL[editing.type]}
                </div>
                <div className="text-[11px] text-slate-300">
                  {editing.customer_name} — {editing.phone}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Trạng thái & Phân công */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Trạng thái phiếu
                  </label>
                  <select
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        status: e.target.value as TicketStatus,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                {isAdmin && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Phân công kỹ thuật viên
                    </label>
                    <select
                      value={editing.technician_id || ""}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          technician_id: e.target.value || null,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="">-- Chưa phân công --</option>
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.full_name} ({tech.phone || tech.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {isAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Báo giá công + linh kiện (VNĐ)
                    </label>
                    <VnNumberInput
                      value={editing.fee_amount}
                      onValueChange={(_, num) =>
                        setEditing({
                          ...editing,
                          fee_amount: num,
                        })
                      }
                      placeholder="VD: 350.000"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <a
                      href={getPublicUrl(editing)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 px-3 rounded-xl border border-brand-200 bg-brand-50 text-brand-700 text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Mở link 24h
                    </a>
                    {editing.type === "warranty" && (
                      <Link
                        href="/admin/warranties"
                        className="py-2.5 px-3 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold"
                      >
                        Đổi 1-1 UID
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {/* Gắn mã UID bằng nhập tay hoặc quét QR Camera */}
              <div className="p-3.5 rounded-2xl bg-brand-50/50 border border-brand-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-brand-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand-600" />
                    Mã UID thiết bị ({(editing.uids_json || []).length})
                  </div>
                  {editing.type === "install" && (
                    <span className="text-[10px] font-semibold text-emerald-700">
                      Hoàn thành sẽ tự kích hoạt BH
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(editing.uids_json || []).map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-brand-200 font-mono text-xs font-bold text-brand-800"
                    >
                      {u}
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            uids_json: (editing.uids_json || []).filter(
                              (x) => x !== u
                            ),
                          })
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newUidInput}
                    onChange={(e) => setNewUidInput(e.target.value)}
                    placeholder="Nhập UID (VD: IOH-2026-0005)"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => addUidToEditing(newUidInput)}
                    className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    Thêm
                  </button>
                  <QrUidScanner
                    compact
                    buttonLabel="Quét QR"
                    onScan={(code) => addUidToEditing(code)}
                  />
                </div>
              </div>

              {/* Tách 2 ô ghi chú: Khách thấy vs Nội bộ */}
              <div>
                <label className="block text-xs font-bold text-emerald-800 mb-1">
                  Nội dung xử lý / nghiệm thu (KHÁCH HÀNG SẼ THẤY trên trang tra
                  cứu & link phiếu)
                </label>
                <textarea
                  rows={3}
                  value={editing.resolution_note || ""}
                  onChange={(e) =>
                    setEditing({ ...editing, resolution_note: e.target.value })
                  }
                  placeholder="Mô tả rõ hạng mục đã lắp đặt, sửa chữa, bàn giao..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Ghi chú nội bộ (CHỈ Admin & Kỹ thuật viên thấy — Ẩn hoàn toàn
                  với khách)
                </label>
                <textarea
                  rows={2}
                  value={editing.internal_note || ""}
                  onChange={(e) =>
                    setEditing({ ...editing, internal_note: e.target.value })
                  }
                  placeholder="Lưu ý kỹ thuật nội bộ, linh kiện đã xuất kho..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-brand-500"
                />
              </div>

              {/* Ảnh Trước & Sau upload thẳng R2 từ camera */}
              <R2ImageUploader
                folder="tickets/before"
                images={editing.before_images_json || []}
                onChange={(urls) =>
                  setEditing({ ...editing, before_images_json: urls })
                }
                maxFiles={6}
                allowCamera
                label="Ảnh hiện trường TRƯỚC khi làm"
              />

              <R2ImageUploader
                folder="tickets/after"
                images={editing.after_images_json || []}
                onChange={(urls) =>
                  setEditing({ ...editing, after_images_json: urls })
                }
                maxFiles={6}
                allowCamera
                label="Ảnh nghiệm thu SAU khi hoàn thành"
              />

              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Hạn link công khai: {formatDateTimeVN(editing.link_expires_at)}
              </div>

              {msg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  {msg}
                </div>
              )}
            </div>

            <div className="p-3.5 border-t border-slate-200 bg-slate-50 flex gap-2 pb-safe">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-bold"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveEdit}
                className="flex-1 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? "Đang lưu..." : "Lưu cập nhật phiếu"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tạo phiếu mới (Admin) */}
      {creating && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTicket}
            className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h2 className="font-extrabold text-slate-900">
                Tạo phiếu dịch vụ mới
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(["install", "warranty", "repair"] as TicketType[]).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setCreateForm({ ...createForm, type: tp })}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    createForm.type === tp
                      ? "bg-brand-600 text-white border-brand-600"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {TYPE_LABEL[tp]}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Tên khách hàng *"
                value={createForm.customer_name}
                onChange={(e) =>
                  setCreateForm({ ...createForm, customer_name: e.target.value })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                required
                placeholder="Số điện thoại *"
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm({ ...createForm, phone: e.target.value })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <input
              placeholder="Địa chỉ công trình"
              value={createForm.address}
              onChange={(e) =>
                setCreateForm({ ...createForm, address: e.target.value })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />

            <textarea
              rows={2}
              placeholder="Mô tả công việc / tình trạng thiết bị"
              value={createForm.issue_description}
              onChange={(e) =>
                setCreateForm({
                  ...createForm,
                  issue_description: e.target.value,
                })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Phân công thợ
                </label>
                <select
                  value={createForm.technician_id}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      technician_id: e.target.value,
                    })
                  }
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">-- Chưa phân công --</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Dự kiến chi phí (VNĐ)
                </label>
                <VnNumberInput
                  value={createForm.fee_amount}
                  onValueChange={(_, num) =>
                    setCreateForm({
                      ...createForm,
                      fee_amount: num,
                    })
                  }
                  placeholder="VD: 350.000"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
                />
              </div>
            </div>

            <input
              placeholder="Danh sách UID ban đầu (cách nhau dấu phẩy, tùy chọn)"
              value={createForm.uids}
              onChange={(e) =>
                setCreateForm({ ...createForm, uids: e.target.value })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm uppercase"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 text-white font-bold text-sm"
            >
              {saving ? "Đang tạo..." : "Tạo phiếu dịch vụ"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

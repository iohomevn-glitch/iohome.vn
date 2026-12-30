"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, RotateCcw, Save, X } from "lucide-react";

export function WarrantyHardwareOverrideEditor({
  warrantyId,
  initialMainboard,
  initialLens,
  initialShellMaterial,
  initialNote,
  hasOverride,
}: {
  warrantyId: string;
  initialMainboard: string | null;
  initialLens: string | null;
  initialShellMaterial: string | null;
  initialNote: string | null;
  hasOverride: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mainboard, setMainboard] = useState(initialMainboard || "");
  const [lens, setLens] = useState(initialLens || "");
  const [shellMaterial, setShellMaterial] = useState(initialShellMaterial || "");
  const [note, setNote] = useState(initialNote || "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submitUpdate(payload: {
    hardware_mainboard: string;
    hardware_lens: string;
    hardware_shell_material: string;
    hardware_note: string;
  }) {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/warranties/${warrantyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_hardware",
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "Lưu thông số thất bại." });
        return;
      }
      setMsg({ ok: true, text: data.message || "Đã cập nhật!" });
      setOpen(false);
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "Lỗi kết nối máy chủ." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await submitUpdate({
      hardware_mainboard: mainboard,
      hardware_lens: lens,
      hardware_shell_material: shellMaterial,
      hardware_note: note,
    });
  }

  async function handleReset() {
    setMainboard("");
    setLens("");
    setShellMaterial("");
    setNote("");
    await submitUpdate({
      hardware_mainboard: "",
      hardware_lens: "",
      hardware_shell_material: "",
      hardware_note: "",
    });
  }

  return (
    <div className="pt-2 border-t border-white/10 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">
          {hasOverride
            ? "Đang áp dụng thông số ghi đè riêng cho máy này (VD sau khi thay main/ống kính)."
            : "Tự động lấy theo giai đoạn xuất xưởng của SKU. Chỉ sửa riêng khi máy thay linh kiện."}
        </span>
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setMsg(null);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200 text-[11px] font-bold transition"
        >
          {open ? (
            <>
              <X className="w-3.5 h-3.5" />
              Đóng
            </>
          ) : (
            <>
              <Edit3 className="w-3.5 h-3.5" />
              {hasOverride ? "Sửa ghi đè máy này" : "Sửa riêng máy này"}
            </>
          )}
        </button>
      </div>

      {msg && (
        <div
          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold ${
            msg.ok
              ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
              : "bg-red-500/20 text-red-200 border border-red-400/30"
          }`}
        >
          {msg.text}
        </div>
      )}

      {open && (
        <form
          onSubmit={handleSave}
          className="p-3 rounded-xl bg-white/5 border border-white/15 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">
                Mainboard riêng (bỏ trống = theo SKU/Đợt)
              </label>
              <input
                type="text"
                value={mainboard}
                onChange={(e) => setMainboard(e.target.value)}
                placeholder="VD: GK7205V200 / T31N"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">
                Ống kính riêng
              </label>
              <input
                type="text"
                value={lens}
                onChange={(e) => setLens(e.target.value)}
                placeholder="VD: 3.6mm F1.6 / 4.0mm"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">
                Chất liệu vỏ riêng
              </label>
              <input
                type="text"
                value={shellMaterial}
                onChange={(e) => setShellMaterial(e.target.value)}
                placeholder="VD: Vỏ kim loại / Vỏ nhựa ABS"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1">
              Ghi chú thay đổi linh kiện / lô đặc biệt
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Thay main bảo hành T12/2026 hoặc đổi ống kính 6mm theo yêu cầu khách..."
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {hasOverride ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-200 text-[11px] font-bold disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Đặt lại theo chuẩn SKU/Đợt
              </button>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Đang lưu..." : "Lưu thông số riêng"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

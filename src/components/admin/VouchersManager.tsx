"use client";

import React, { useState } from "react";
import { Edit3, Plus, Save, Trash2, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Voucher } from "@/types/database";
import { formatDateVN, formatVnd } from "@/lib/format";
import { VnNumberInput } from "@/components/shared/VnNumberInput";

export function VouchersManager({
  initialVouchers,
}: {
  initialVouchers: Voucher[];
}) {
  const [vouchers, setVouchers] = useState<Voucher[]>(initialVouchers);
  const [editing, setEditing] = useState<Partial<Voucher> | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.code || !editing.title) return;
    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const payload = {
        code: editing.code.trim().toUpperCase(),
        title: editing.title.trim(),
        discount_type: editing.discount_type || "fixed",
        discount_value: Number(editing.discount_value || 0),
        min_order: Number(editing.min_order || 0),
        max_uses: editing.max_uses ? Number(editing.max_uses) : null,
        show_on_product: Boolean(editing.show_on_product),
        expires_at: editing.expires_at
          ? new Date(editing.expires_at).toISOString()
          : null,
        is_active: editing.is_active !== false,
      };

      if (editing.id) {
        const { data, error } = await supabase
          .from("vouchers")
          .update(payload)
          .eq("id", editing.id)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message);
        setVouchers((prev) =>
          prev.map((v) => (v.id === editing.id ? (data as Voucher) : v))
        );
      } else {
        const { data, error } = await supabase
          .from("vouchers")
          .insert(payload)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message);
        setVouchers((prev) => [data as Voucher, ...prev]);
      }
      setEditing(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi lưu voucher.");
    } finally {
      setSaving(false);
    }
  }

  async function removeVoucher(id: string) {
    if (!confirm("Xóa mã giảm giá này?")) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.from("vouchers").delete().eq("id", id);
    setVouchers((prev) => prev.filter((v) => v.id !== id));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Quản lý Voucher 1 chạm ({vouchers.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Cấu hình mã giảm tiền, giảm %, freeship và cờ hiển thị ngay dưới giá
            sản phẩm
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              code: "",
              title: "",
              discount_type: "fixed",
              discount_value: 50000,
              min_order: 500000,
              max_uses: 200,
              show_on_product: true,
              is_active: true,
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
        >
          <Plus className="w-4 h-4" />
          Tạo Voucher
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {vouchers.map((v) => (
          <div
            key={v.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono font-extrabold text-accent-600 text-base">
                  {v.code}
                </div>
                <div className="text-sm font-bold text-slate-900">{v.title}</div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...v,
                      expires_at: v.expires_at ? v.expires_at.slice(0, 16) : "",
                    })
                  }
                  className="p-1.5 rounded-lg bg-brand-50 text-brand-700"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeVoucher(v.id)}
                  className="p-1.5 rounded-lg bg-red-50 text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <div>
                Giảm:{" "}
                <b>
                  {v.discount_type === "freeship"
                    ? "Miễn phí ship"
                    : v.discount_type === "percent"
                    ? `${v.discount_value}%`
                    : formatVnd(v.discount_value)}
                </b>{" "}
                • Đơn từ: <b>{formatVnd(v.min_order)}</b>
              </div>
              <div>
                Đã dùng: <b>{v.used_count}</b>
                {v.max_uses ? `/${v.max_uses}` : ""} • HSD:{" "}
                {v.expires_at ? formatDateVN(v.expires_at) : "Không giới hạn"}
              </div>
            </div>
            <div className="flex gap-1.5 pt-1 text-[10px] font-bold">
              {v.show_on_product && (
                <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                  Hiện trên trang SP
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded ${
                  v.is_active
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {v.is_active ? "Đang bật" : "Đang tắt"}
              </span>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-slate-900">
                {editing.id ? "Sửa Voucher" : "Tạo Voucher mới"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              required
              placeholder="Mã Voucher (VD: IOHOME50K) *"
              value={editing.code || ""}
              onChange={(e) =>
                setEditing({ ...editing, code: e.target.value.toUpperCase() })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
            />
            <input
              required
              placeholder="Mô tả hiển thị (VD: Giảm 50K đơn từ 500K) *"
              value={editing.title || ""}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={editing.discount_type || "fixed"}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    discount_type: e.target.value as Voucher["discount_type"],
                  })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="fixed">Giảm tiền (VNĐ)</option>
                <option value="percent">Giảm phần trăm (%)</option>
                <option value="freeship">Miễn phí ship</option>
              </select>
              <VnNumberInput
                placeholder="Giá trị giảm"
                value={editing.discount_value ?? 0}
                allowDecimal={editing.discount_type === "percent"}
                onValueChange={(_, num) =>
                  setEditing({
                    ...editing,
                    discount_value: num,
                  })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <VnNumberInput
                placeholder="Đơn tối thiểu (VNĐ)"
                value={editing.min_order ?? 0}
                onValueChange={(_, num) =>
                  setEditing({
                    ...editing,
                    min_order: num,
                  })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
              />
              <VnNumberInput
                placeholder="Số lượt tối đa"
                value={editing.max_uses ?? ""}
                emptyWhenZero
                onValueChange={(str, num) =>
                  setEditing({
                    ...editing,
                    max_uses: str ? num : null,
                  })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">
                Hạn sử dụng (để trống nếu không giới hạn)
              </label>
              <input
                type="datetime-local"
                value={editing.expires_at || ""}
                onChange={(e) =>
                  setEditing({ ...editing, expires_at: e.target.value })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(editing.show_on_product)}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      show_on_product: e.target.checked,
                    })
                  }
                />
                Hiện 1 chạm dưới giá SP
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.is_active !== false}
                  onChange={(e) =>
                    setEditing({ ...editing, is_active: e.target.checked })
                  }
                />
                Kích hoạt
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              Lưu Voucher
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

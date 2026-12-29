"use client";

import React, { useState } from "react";
import { Edit3, Plus, Save, Trash2, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Category } from "@/types/database";
import { slugifyVN } from "@/lib/format";

export function CategoriesManager({
  initialCategories,
}: {
  initialCategories: Category[];
}) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [saving, setSaving] = useState(false);

  const parents = categories.filter((c) => !c.parent_id);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name) return;
    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const payload = {
        parent_id: editing.parent_id || null,
        name: editing.name.trim(),
        slug: (editing.slug?.trim() || slugifyVN(editing.name)).toLowerCase(),
        icon_url: editing.icon_url?.trim() || null,
        sort_order: Number(editing.sort_order || 0),
        show_on_home: Boolean(editing.show_on_home),
        is_active: editing.is_active !== false,
      };

      if (editing.id) {
        const { data, error } = await supabase
          .from("categories")
          .update(payload)
          .eq("id", editing.id)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message);
        setCategories((prev) =>
          prev.map((c) => (c.id === editing.id ? (data as Category) : c))
        );
      } else {
        const { data, error } = await supabase
          .from("categories")
          .insert(payload)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message);
        setCategories((prev) => [...prev, data as Category]);
      }
      setEditing(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi lưu danh mục.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Xóa danh mục này?")) return;
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) return alert(error.message);
    setCategories((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Cây Danh mục Smarthome ({categories.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Quản lý danh mục cha-con đa cấp cho Mega Menu Desktop & Drawer Mobile
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: "",
              slug: "",
              parent_id: null,
              sort_order: categories.length + 1,
              show_on_home: false,
              is_active: true,
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
        >
          <Plus className="w-4 h-4" />
          Thêm danh mục
        </button>
      </div>

      <div className="space-y-3">
        {parents.map((parent) => {
          const children = categories.filter((c) => c.parent_id === parent.id);
          return (
            <div
              key={parent.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-card"
            >
              <div className="px-4 py-3 bg-slate-50 flex items-center justify-between gap-2 border-b border-slate-100">
                <div>
                  <span className="text-xs font-mono text-slate-400 mr-2">
                    #{parent.sort_order}
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {parent.name}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">
                    /{parent.slug}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditing(parent)}
                    className="p-1.5 rounded-lg bg-brand-50 text-brand-700"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(parent.id)}
                    className="p-1.5 rounded-lg bg-red-50 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {children.length > 0 && (
                <div className="divide-y divide-slate-100">
                  {children.map((sub) => (
                    <div
                      key={sub.id}
                      className="px-4 py-2.5 pl-8 flex items-center justify-between text-sm"
                    >
                      <div>
                        <span className="text-xs text-slate-400 mr-2">
                          #{sub.sort_order}
                        </span>
                        <span className="font-medium text-slate-800">
                          ↳ {sub.name}
                        </span>
                        <span className="ml-2 text-xs text-slate-400">
                          /{sub.slug}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(sub)}
                          className="p-1.5 rounded-lg hover:bg-brand-50 text-brand-700"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sub.id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-slate-900">
                {editing.id ? "Sửa danh mục" : "Thêm danh mục"}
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
              placeholder="Tên danh mục *"
              value={editing.name || ""}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  name: e.target.value,
                  slug: editing.id ? editing.slug : slugifyVN(e.target.value),
                })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <input
              placeholder="Slug URL"
              value={editing.slug || ""}
              onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={editing.parent_id || ""}
              onChange={(e) =>
                setEditing({ ...editing, parent_id: e.target.value || null })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">-- Danh mục gốc (Cha) --</option>
              {parents
                .filter((p) => p.id !== editing.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    Thuộc: {p.name}
                  </option>
                ))}
            </select>
            <input
              type="number"
              placeholder="Thứ tự sắp xếp"
              value={editing.sort_order ?? 0}
              onChange={(e) =>
                setEditing({ ...editing, sort_order: Number(e.target.value) })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <div className="flex gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(editing.show_on_home)}
                  onChange={(e) =>
                    setEditing({ ...editing, show_on_home: e.target.checked })
                  }
                />
                Hiện trang chủ
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.is_active !== false}
                  onChange={(e) =>
                    setEditing({ ...editing, is_active: e.target.checked })
                  }
                />
                Đang kích hoạt
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              Lưu danh mục
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

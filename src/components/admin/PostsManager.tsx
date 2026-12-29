"use client";

import React, { useState } from "react";
import { Edit3, Plus, Save, Trash2, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Post, Product } from "@/types/database";
import { formatDateVN, slugifyVN } from "@/lib/format";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";

export function PostsManager({
  initialPosts,
  products,
}: {
  initialPosts: Post[];
  products: Pick<Product, "id" | "name">[];
}) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [editing, setEditing] = useState<Partial<Post> | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.title) return;
    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const payload = {
        type: editing.type === "policy" ? "policy" : "blog",
        title: editing.title.trim(),
        slug: (editing.slug?.trim() || slugifyVN(editing.title)).toLowerCase(),
        thumbnail_url: editing.thumbnail_url || null,
        excerpt: editing.excerpt?.trim() || null,
        content: editing.content || "",
        related_product_ids_json: editing.related_product_ids_json || [],
        is_published: editing.is_published !== false,
      };

      if (editing.id) {
        const { data, error } = await supabase
          .from("posts")
          .update(payload)
          .eq("id", editing.id)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message);
        setPosts((prev) =>
          prev.map((p) => (p.id === editing.id ? (data as Post) : p))
        );
      } else {
        const { data, error } = await supabase
          .from("posts")
          .insert(payload)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message);
        setPosts((prev) => [data as Post, ...prev]);
      }
      setEditing(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi lưu bài viết.");
    } finally {
      setSaving(false);
    }
  }

  async function removePost(id: string) {
    if (!confirm("Xóa bài viết này?")) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.from("posts").delete().eq("id", id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Blog Hướng dẫn & Trang Chính sách ({posts.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Viết bài chuẩn SEO, gắn sản phẩm gợi ý và cập nhật các trang chính
            sách
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              type: "blog",
              title: "",
              slug: "",
              thumbnail_url: null,
              excerpt: "",
              content: "",
              related_product_ids_json: [],
              is_published: true,
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
        >
          <Plus className="w-4 h-4" />
          Viết bài mới
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-card">
        {posts.map((p) => (
          <div
            key={p.id}
            className="p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                    p.type === "policy"
                      ? "bg-purple-100 text-purple-800"
                      : "bg-sky-100 text-sky-800"
                  }`}
                >
                  {p.type === "policy" ? "Chính sách" : "Blog"}
                </span>
                <span className="font-bold text-slate-900 truncate">
                  {p.title}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                /{p.type === "policy" ? "chinh-sach" : "blog"}/{p.slug} •{" "}
                {formatDateVN(p.created_at)} •{" "}
                {p.is_published ? "Đang hiển thị" : "Bản nháp"}
              </div>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(p)}
                className="p-2 rounded-lg bg-brand-50 text-brand-700"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => removePost(p.id)}
                className="p-2 rounded-lg bg-red-50 text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-extrabold">
                {editing.id ? "Chỉnh sửa bài viết" : "Thêm bài viết mới"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={editing.type || "blog"}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      type: e.target.value as "blog" | "policy",
                    })
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="blog">Bài viết Blog</option>
                  <option value="policy">Trang Chính sách</option>
                </select>
                <input
                  required
                  placeholder="Tiêu đề bài viết *"
                  value={editing.title || ""}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      title: e.target.value,
                      slug: editing.id ? editing.slug : slugifyVN(e.target.value),
                    })
                  }
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <input
                placeholder="Slug URL (VD: bao-hanh, huong-dan-lap-cong-tac)"
                value={editing.slug || ""}
                onChange={(e) =>
                  setEditing({ ...editing, slug: e.target.value })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              <R2ImageUploader
                folder="posts"
                images={editing.thumbnail_url ? [editing.thumbnail_url] : []}
                onChange={(urls) =>
                  setEditing({ ...editing, thumbnail_url: urls[0] || null })
                }
                maxFiles={1}
                label="Ảnh đại diện bài viết (R2)"
              />

              <textarea
                rows={2}
                placeholder="Mô tả ngắn (Meta SEO excerpt)"
                value={editing.excerpt || ""}
                onChange={(e) =>
                  setEditing({ ...editing, excerpt: e.target.value })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              <textarea
                required
                rows={8}
                placeholder="Nội dung chi tiết bài viết..."
                value={editing.content || ""}
                onChange={(e) =>
                  setEditing({ ...editing, content: e.target.value })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              {/* Gắn sản phẩm gợi ý trong bài */}
              {editing.type !== "policy" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Gắn sản phẩm gợi ý cuối bài viết:
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200">
                    {products.map((prod) => {
                      const list = editing.related_product_ids_json || [];
                      const checked = list.includes(prod.id);
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              related_product_ids_json: checked
                                ? list.filter((x) => x !== prod.id)
                                : [...list, prod.id],
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            checked
                              ? "bg-brand-600 text-white border-brand-600"
                              : "bg-white text-slate-700 border-slate-200"
                          }`}
                        >
                          {prod.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={editing.is_published !== false}
                  onChange={(e) =>
                    setEditing({ ...editing, is_published: e.target.checked })
                  }
                />
                Xuất bản công khai ngay
              </label>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                Lưu bài viết
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Flame, Plus, Save, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Banner } from "@/types/database";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";

export function BannersManager({
  initialBanners,
  initialFlashSaleEnd,
}: {
  initialBanners: Banner[];
  initialFlashSaleEnd: string | null;
}) {
  const [banners, setBanners] = useState<Banner[]>(initialBanners);
  const [flashEnd, setFlashEnd] = useState(
    initialFlashSaleEnd ? initialFlashSaleEnd.slice(0, 16) : ""
  );
  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("/san-pham");
  const [sortOrder, setSortOrder] = useState(banners.length + 1);
  const [images, setImages] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  async function saveFlashSaleTime() {
    setSaving(true);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase
      .from("settings")
      .update({
        flash_sale_end_at: flashEnd ? new Date(flashEnd).toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    setSaving(false);
    if (error) alert(error.message);
    else alert("Đã cập nhật khung giờ đếm ngược Flash Sale!");
  }

  async function addBanner(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || images.length === 0) {
      alert("Vui lòng nhập tiêu đề và tải lên ảnh banner lên R2.");
      return;
    }
    setSaving(true);
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("banners")
      .insert({
        title: title.trim(),
        image_url: images[0],
        link_url: linkUrl.trim() || "/san-pham",
        sort_order: sortOrder,
        is_active: true,
      })
      .select("*")
      .single();
    setSaving(false);
    if (error || !data) return alert(error?.message || "Lỗi thêm banner.");
    setBanners((prev) => [...prev, data as Banner]);
    setTitle("");
    setImages([]);
    setSortOrder((s) => s + 1);
  }

  async function toggleBanner(b: Banner) {
    const supabase = createSupabaseBrowserClient();
    await supabase
      .from("banners")
      .update({ is_active: !b.is_active })
      .eq("id", b.id);
    setBanners((prev) =>
      prev.map((x) => (x.id === b.id ? { ...x, is_active: !x.is_active } : x))
    );
  }

  async function deleteBanner(id: string) {
    if (!confirm("Xóa banner này?")) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.from("banners").delete().eq("id", id);
    setBanners((prev) => prev.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Banner Trang chủ & Khung giờ Flash Sale
        </h1>
      </div>

      {/* Khung giờ Flash Sale */}
      <div className="bg-white rounded-2xl border border-orange-200 p-5 shadow-card space-y-3">
        <h2 className="font-extrabold text-slate-900 flex items-center gap-2 text-sm">
          <Flame className="w-4 h-4 text-accent-600" />
          Thời điểm kết thúc Flash Sale (Đồng hồ đếm ngược trang chủ)
        </h2>
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="datetime-local"
            value={flashEnd}
            onChange={(e) => setFlashEnd(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <button
            type="button"
            disabled={saving}
            onClick={saveFlashSaleTime}
            className="px-5 py-2.5 rounded-xl bg-accent-600 hover:bg-accent-500 text-white text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            Lưu khung giờ Flash Sale
          </button>
        </div>
      </div>

      {/* Thêm Banner */}
      <form
        onSubmit={addBanner}
        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3"
      >
        <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-brand-600" />
          Thêm Banner mới
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Tiêu đề hiển thị trên banner *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="number"
            placeholder="Thứ tự"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value || 0))}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <input
          placeholder="Đường dẫn khi bấm vào banner (VD: /san-pham?tag=an-ninh)"
          value={linkUrl}
          onChange={(e) => setLinkUrl(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
        />
        <R2ImageUploader
          folder="banners"
          images={images}
          onChange={setImages}
          maxFiles={1}
          label="Ảnh banner (Upload R2)"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold"
        >
          Thêm Banner
        </button>
      </form>

      {/* Danh sách Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {banners.map((b) => (
          <div
            key={b.id}
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-card"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={b.image_url}
              alt={b.title}
              className="w-full aspect-[16/7] object-cover"
            />
            <div className="p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-900 truncate">
                  #{b.sort_order} • {b.title}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {b.link_url || "/"}
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleBanner(b)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                    b.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {b.is_active ? "Đang bật" : "Đang ẩn"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteBanner(b.id)}
                  className="p-1.5 rounded-lg bg-red-50 text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

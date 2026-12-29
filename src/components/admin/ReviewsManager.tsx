"use client";

import React, { useState } from "react";
import { Check, EyeOff, Star, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Review } from "@/types/database";
import { formatDateTimeVN } from "@/lib/format";

export function ReviewsManager({
  initialReviews,
}: {
  initialReviews: Review[];
}) {
  const [reviews, setReviews] = useState<Review[]>(initialReviews);

  async function toggleApprove(r: Review) {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase
      .from("reviews")
      .update({ is_approved: !r.is_approved })
      .eq("id", r.id);
    if (error) return alert(error.message);
    setReviews((prev) =>
      prev.map((x) => (x.id === r.id ? { ...x, is_approved: !x.is_approved } : x))
    );
  }

  async function removeReview(id: string) {
    if (!confirm("Xóa đánh giá này?")) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.from("reviews").delete().eq("id", id);
    setReviews((prev) => prev.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Quản lý Đánh giá khách hàng ({reviews.length})
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Duyệt hiển thị các đánh giá sao kèm ảnh thực tế lên trang sản phẩm
        </p>
      </div>

      <div className="space-y-3">
        {reviews.map((r) => {
          const imgs = Array.isArray(r.images_json) ? r.images_json : [];
          return (
            <div
              key={r.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900">
                      {r.customer_name}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-500 text-xs font-bold">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      {r.rating}/5
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        r.is_approved
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {r.is_approved ? "Đang hiển thị" : "Chờ duyệt"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Sản phẩm: <b>{r.product?.name || r.product_id}</b> •{" "}
                    {formatDateTimeVN(r.created_at)}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleApprove(r)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                      r.is_approved
                        ? "bg-slate-100 text-slate-700"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {r.is_approved ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> Ẩn
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" /> Duyệt hiện
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeReview(r.id)}
                    className="p-1.5 rounded-xl bg-red-50 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {r.comment && (
                <p className="text-sm text-slate-700 bg-slate-50 rounded-xl p-3">
                  {r.comment}
                </p>
              )}

              {imgs.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {imgs.map((url, idx) => (
                    <a
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt="Ảnh đánh giá"
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {reviews.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Chưa có đánh giá nào.
          </div>
        )}
      </div>
    </div>
  );
}

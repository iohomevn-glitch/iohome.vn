import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getPublishedPosts } from "@/lib/data";
import { formatDateVN } from "@/lib/format";

export const metadata: Metadata = {
  title: "Blog Hướng dẫn & Tư vấn Smarthome",
  description:
    "Kinh nghiệm chọn công tắc Wi-Fi/Zigbee, hướng dẫn lắp đặt an toàn và giải pháp Nhà Thông Minh Tuya từ IOHOME.VN.",
};

export const dynamic = "force-dynamic";

export default async function BlogListPage() {
  const posts = await getPublishedPosts("blog");

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Hướng dẫn & Tư vấn Nhà Thông Minh
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Kiến thức thực tế về Tuya, Smart Life, Zigbee 3.0, khóa vân tay và giải
          pháp nhà trọ thông minh.
        </p>
      </div>

      {posts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
          Chưa có bài viết nào được đăng.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((post) => (
            <Link
              key={post.id}
              href={`/blog/${post.slug}`}
              className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-card hover:shadow-md transition flex flex-col"
            >
              <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={post.thumbnail_url || "/banner-smarthome-2030.svg"}
                  alt={post.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400 mb-1">
                    {formatDateVN(post.created_at)}
                  </div>
                  <h2 className="font-bold text-slate-900 group-hover:text-brand-600 line-clamp-2">
                    {post.title}
                  </h2>
                  {post.excerpt && (
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-3">
                      {post.excerpt}
                    </p>
                  )}
                </div>
                <span className="text-xs font-bold text-brand-600 inline-flex items-center gap-1">
                  Đọc chi tiết <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

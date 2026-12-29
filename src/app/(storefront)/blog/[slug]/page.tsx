import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import type { Post, Product } from "@/types/database";
import { formatDateVN } from "@/lib/format";
import { ProductCard } from "@/components/storefront/ProductCard";

export const dynamic = "force-dynamic";

async function loadPost(slug: string): Promise<{
  post: Post | null;
  relatedProducts: Product[];
}> {
  if (!isSupabaseConfigured()) return { post: null, relatedProducts: [] };
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select("*")
    .eq("slug", slug)
    .eq("type", "blog")
    .eq("is_published", true)
    .single();
  if (!data) return { post: null, relatedProducts: [] };

  const post = data as Post;
  const ids = Array.isArray(post.related_product_ids_json)
    ? post.related_product_ids_json
    : [];

  let relatedProducts: Product[] = [];
  if (ids.length > 0) {
    const { data: prods } = await supabase
      .from("products")
      .select("*")
      .in("id", ids)
      .eq("is_active", true);
    relatedProducts = (prods || []) as Product[];
  }
  return { post, relatedProducts };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { post } = await loadPost(slug);
  if (!post) return { title: "Không tìm thấy bài viết" };
  return {
    title: post.title,
    description: post.excerpt || post.content.slice(0, 160),
  };
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { post, relatedProducts } = await loadPost(slug);
  if (!post) notFound();

  return (
    <article className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <nav className="text-xs text-slate-500 flex items-center gap-1.5">
        <Link href="/" className="hover:text-brand-600">
          Trang chủ
        </Link>
        <span>/</span>
        <Link href="/blog" className="hover:text-brand-600">
          Blog
        </Link>
        <span>/</span>
        <span className="text-slate-800 line-clamp-1">{post.title}</span>
      </nav>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 shadow-card space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-brand-600">
            Hướng dẫn Smarthome • {formatDateVN(post.created_at)}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
            {post.title}
          </h1>
          {post.excerpt && (
            <p className="text-sm sm:text-base text-slate-600">{post.excerpt}</p>
          )}
        </div>

        {post.thumbnail_url && (
          <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.thumbnail_url}
              alt={post.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="prose prose-slate max-w-none text-sm sm:text-base leading-relaxed whitespace-pre-line text-slate-800">
          {post.content}
        </div>
      </div>

      {/* Sản phẩm gợi ý trong bài viết */}
      {relatedProducts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900">
            Thiết bị gợi ý trong bài viết
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

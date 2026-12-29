import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import type { Post } from "@/types/database";

export const dynamic = "force-dynamic";

async function loadPolicy(slug: string): Promise<Post | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select("*")
    .eq("slug", slug)
    .eq("type", "policy")
    .eq("is_published", true)
    .single();
  return (data as Post | null) || null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadPolicy(slug);
  if (!post) return { title: "Chính sách IOHOME.VN" };
  return {
    title: post.title,
    description: post.excerpt || post.title,
  };
}

export default async function PolicyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await loadPolicy(slug);
  if (!post) notFound();

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
      <nav className="text-xs text-slate-500 flex items-center gap-1.5">
        <Link href="/" className="hover:text-brand-600">
          Trang chủ
        </Link>
        <span>/</span>
        <span>Chính sách</span>
        <span>/</span>
        <span className="text-slate-800">{post.title}</span>
      </nav>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-card space-y-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          {post.title}
        </h1>
        {post.excerpt && (
          <p className="text-sm text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
            {post.excerpt}
          </p>
        )}
        <div className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line">
          {post.content}
        </div>
      </div>
    </div>
  );
}

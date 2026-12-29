import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Post, Product } from "@/types/database";
import { PostsManager } from "@/components/admin/PostsManager";

export const dynamic = "force-dynamic";

export default async function AdminPostsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const [postsRes, prodsRes] = await Promise.all([
    supabase.from("posts").select("*").order("created_at", { ascending: false }),
    supabase.from("products").select("id, name").eq("is_active", true),
  ]);

  return (
    <PostsManager
      initialPosts={(postsRes.data || []) as Post[]}
      products={(prodsRes.data || []) as Pick<Product, "id" | "name">[]}
    />
  );
}

import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Review } from "@/types/database";
import { ReviewsManager } from "@/components/admin/ReviewsManager";

export const dynamic = "force-dynamic";

export default async function AdminReviewsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("reviews")
    .select("*, product:products(name, slug)")
    .order("created_at", { ascending: false })
    .limit(150);

  return <ReviewsManager initialReviews={(data || []) as Review[]} />;
}

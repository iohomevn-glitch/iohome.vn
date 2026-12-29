import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Banner } from "@/types/database";
import { BannersManager } from "@/components/admin/BannersManager";

export const dynamic = "force-dynamic";

export default async function AdminBannersPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const [bannersRes, settingsRes] = await Promise.all([
    supabase.from("banners").select("*").order("sort_order", { ascending: true }),
    supabase.from("settings").select("flash_sale_end_at").eq("id", 1).single(),
  ]);

  return (
    <BannersManager
      initialBanners={(bannersRes.data || []) as Banner[]}
      initialFlashSaleEnd={settingsRes.data?.flash_sale_end_at || null}
    />
  );
}

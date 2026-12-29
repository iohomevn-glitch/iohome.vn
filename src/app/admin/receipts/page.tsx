import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPublicSettings } from "@/lib/data";
import type { Receipt } from "@/types/database";
import { ReceiptsManager } from "@/components/admin/ReceiptsManager";

export const dynamic = "force-dynamic";

export default async function AdminReceiptsPage() {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");

  const supabase = await createSupabaseServerClient();
  const [receiptsRes, settings] = await Promise.all([
    supabase
      .from("receipts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    getPublicSettings(),
  ]);

  return (
    <ReceiptsManager
      initialReceipts={(receiptsRes.data || []) as Receipt[]}
      settings={settings}
      currentProfile={session.profile}
    />
  );
}

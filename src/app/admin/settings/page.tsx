import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_PUBLIC_SETTINGS } from "@/lib/data";
import type { Settings } from "@/types/database";
import { SettingsManager } from "@/components/admin/SettingsManager";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  const initial: Settings = {
    ...DEFAULT_PUBLIC_SETTINGS,
    telegram_bot_token: null,
    telegram_chat_id: null,
    shipping_api_token: null,
    shipping_shop_id: null,
    ...(data || {}),
    flat_shipping_fee: Number(data?.flat_shipping_fee ?? 30000),
    freeship_threshold: Number(data?.freeship_threshold ?? 1000000),
  };

  return <SettingsManager initialSettings={initial} />;
}

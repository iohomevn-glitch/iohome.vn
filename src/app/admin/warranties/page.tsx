import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DeviceWarranty, Product } from "@/types/database";
import { WarrantiesManager } from "@/components/admin/WarrantiesManager";

export const dynamic = "force-dynamic";

export default async function AdminWarrantiesPage() {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");

  const supabase = await createSupabaseServerClient();
  const [warrantiesRes, productsRes] = await Promise.all([
    supabase
      .from("device_warranties")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150),
    supabase
      .from("products")
      .select("id, name, warranty_months")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  return (
    <WarrantiesManager
      initialWarranties={(warrantiesRes.data || []) as DeviceWarranty[]}
      products={
        (productsRes.data || []) as Pick<
          Product,
          "id" | "name" | "warranty_months"
        >[]
      }
      currentProfile={session.profile}
    />
  );
}

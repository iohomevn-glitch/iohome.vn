import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { autoActivateDueWarranties } from "@/lib/warranty-service";
import type {
  DeviceWarranty,
  Product,
  UidSkuCatalogItem,
} from "@/types/database";
import { WarrantiesManager } from "@/components/admin/WarrantiesManager";

export const dynamic = "force-dynamic";

export default async function AdminWarrantiesPage() {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");

  // Tự động kích hoạt các thiết bị quá hạn 7 ngày chờ trước khi hiển thị
  await autoActivateDueWarranties();

  const supabase = await createSupabaseServerClient();
  const [warrantiesRes, productsRes, catalogRes] = await Promise.all([
    supabase
      .from("device_warranties")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150),
    supabase
      .from("products")
      .select("id, sku, slug, name, warranty_months")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("uid_sku_catalog")
      .select("*, product:products(id, sku, slug, name, images_json)")
      .order("updated_at", { ascending: false })
      .limit(1000),
  ]);

  return (
    <WarrantiesManager
      initialWarranties={(warrantiesRes.data || []) as DeviceWarranty[]}
      initialCatalog={(catalogRes.data || []) as UidSkuCatalogItem[]}
      products={
        (productsRes.data || []) as Pick<
          Product,
          "id" | "sku" | "slug" | "name" | "warranty_months"
        >[]
      }
      currentProfile={session.profile}
    />
  );
}

import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  InventoryBatch,
  InventoryMovement,
  InventoryStockSku,
  InventoryUidItem,
  Product,
  UidSkuCatalogItem,
} from "@/types/database";
import { InventoryManager } from "@/components/admin/InventoryManager";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");
  if (session.profile.role !== "admin") redirect("/admin");

  const supabase = createSupabaseAdminClient();

  const [uidsRes, skusRes, batchesRes, movementsRes, productsRes, catalogRes] =
    await Promise.all([
      supabase
        .from("inventory_uids")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(500),
      supabase
        .from("inventory_stock_skus")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(300),
      supabase
        .from("inventory_batches")
        .select("*")
        .order("received_at", { ascending: false })
        .limit(100),
      supabase
        .from("inventory_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("products")
        .select("id, sku, slug, name")
        .eq("is_active", true)
        .order("name", { ascending: true })
        .limit(500),
      supabase
        .from("uid_sku_catalog")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(500),
    ]);

  return (
    <InventoryManager
      initialUids={(uidsRes.data || []) as InventoryUidItem[]}
      initialAccessories={(skusRes.data || []) as InventoryStockSku[]}
      initialBatches={(batchesRes.data || []) as InventoryBatch[]}
      initialMovements={(movementsRes.data || []) as InventoryMovement[]}
      initialCatalog={(catalogRes.data || []) as UidSkuCatalogItem[]}
      products={
        (productsRes.data || []) as Pick<Product, "id" | "sku" | "slug" | "name">[]
      }
    />
  );
}

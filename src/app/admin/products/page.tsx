import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Category, Product, ProductAddon, ProductVariant } from "@/types/database";
import { ProductsManager } from "@/components/admin/ProductsManager";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const [prodsRes, varsRes, addonsRes, catsRes] = await Promise.all([
    supabase.from("products").select("*").order("created_at", { ascending: false }),
    supabase.from("product_variants").select("*"),
    supabase.from("product_addons").select("*"),
    supabase.from("categories").select("*").order("sort_order", { ascending: true }),
  ]);

  const variants = (varsRes.data || []) as ProductVariant[];
  const addons = (addonsRes.data || []) as ProductAddon[];

  const enriched = ((prodsRes.data || []) as Product[]).map((p) => ({
    ...p,
    variants: variants.filter((v) => v.product_id === p.id),
    addons: addons.filter((a) => a.main_product_id === p.id),
  }));

  return (
    <ProductsManager
      initialProducts={enriched}
      categories={(catsRes.data || []) as Category[]}
    />
  );
}

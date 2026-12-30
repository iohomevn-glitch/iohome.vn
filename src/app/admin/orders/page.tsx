import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Order, Product } from "@/types/database";
import { OrdersManager } from "@/components/admin/OrdersManager";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const [ordersRes, productsRes] = await Promise.all([
    supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .order("created_at", { ascending: false })
      .limit(150),
    supabase
      .from("products")
      .select("id, sku, name, base_price, sale_price")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  return (
    <OrdersManager
      initialOrders={(ordersRes.data || []) as Order[]}
      products={
        (productsRes.data || []) as Pick<
          Product,
          "id" | "sku" | "name" | "base_price" | "sale_price"
        >[]
      }
      adminId={admin.userId}
    />
  );
}

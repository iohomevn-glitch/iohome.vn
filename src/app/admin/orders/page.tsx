import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Order } from "@/types/database";
import { OrdersManager } from "@/components/admin/OrdersManager";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("orders")
    .select("*, items:order_items(*)")
    .order("created_at", { ascending: false })
    .limit(150);

  return (
    <OrdersManager
      initialOrders={(data || []) as Order[]}
      adminId={admin.userId}
    />
  );
}

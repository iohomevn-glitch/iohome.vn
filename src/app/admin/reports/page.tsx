import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ReportsManager } from "@/components/admin/ReportsManager";
import type { Order, Receipt } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const [ordersRes, receiptsRes] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, order_code, customer_name, phone, payment_method, subtotal, discount_amount, shipping_fee, total_amount, status, void_note, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("receipts")
      .select(
        "id, receipt_code, order_id, ticket_id, customer_name, phone, total_amount, payment_method, account_type, buyer_company_name, buyer_tax_code, status, paid_at, void_note, note, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);

  return (
    <ReportsManager
      orders={(ordersRes.data || []) as Order[]}
      receipts={(receiptsRes.data || []) as Receipt[]}
    />
  );
}

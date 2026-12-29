import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Voucher } from "@/types/database";
import { VouchersManager } from "@/components/admin/VouchersManager";

export const dynamic = "force-dynamic";

export default async function AdminVouchersPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("vouchers")
    .select("*")
    .order("min_order", { ascending: true });

  return <VouchersManager initialVouchers={(data || []) as Voucher[]} />;
}

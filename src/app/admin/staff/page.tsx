import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { StaffManager } from "@/components/admin/StaffManager";

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");
  return <StaffManager />;
}

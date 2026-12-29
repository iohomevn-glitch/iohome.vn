import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile, ServiceTicket } from "@/types/database";
import { TicketsManager } from "@/components/admin/TicketsManager";

export const dynamic = "force-dynamic";

export default async function AdminTicketsPage() {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");

  const supabase = await createSupabaseServerClient();
  // RLS tự lọc: Admin thấy tất cả, Technician chỉ thấy phiếu của mình
  const ticketsQuery = supabase
    .from("service_tickets")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const techsQuery =
    session.profile.role === "admin"
      ? supabase
          .from("profiles")
          .select("*")
          .eq("is_active", true)
          .order("full_name", { ascending: true })
      : Promise.resolve({ data: [] as Profile[] });

  const [ticketsRes, techsRes] = await Promise.all([ticketsQuery, techsQuery]);

  return (
    <TicketsManager
      initialTickets={(ticketsRes.data || []) as ServiceTicket[]}
      technicians={(techsRes.data || []) as Profile[]}
      currentProfile={session.profile}
    />
  );
}

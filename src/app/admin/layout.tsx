import React from "react";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentUserProfile();
  // Trang /admin/login không có session -> render trực tiếp children
  if (!session) {
    return <>{children}</>;
  }

  return <AdminShell profile={session.profile}>{children}</AdminShell>;
}

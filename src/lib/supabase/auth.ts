import { createSupabaseServerClient } from "./server";
import type { Profile } from "@/types/database";

export async function getCurrentUserProfile(): Promise<{
  userId: string;
  email: string | null;
  profile: Profile;
} | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active) return null;

    return {
      userId: user.id,
      email: user.email ?? null,
      profile: profile as Profile,
    };
  } catch {
    return null;
  }
}

export async function requireAdmin() {
  const session = await getCurrentUserProfile();
  if (!session || session.profile.role !== "admin") {
    return null;
  }
  return session;
}

export async function requireStaff() {
  const session = await getCurrentUserProfile();
  if (
    !session ||
    (session.profile.role !== "admin" && session.profile.role !== "technician")
  ) {
    return null;
  }
  return session;
}

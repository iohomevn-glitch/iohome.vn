import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/format";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const supabase = createSupabaseAdminClient();
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Kèm email từ Supabase Auth để Admin dễ quản lý
  const { data: authList } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const emailMap = new Map((authList?.users || []).map((u) => [u.id, u.email]));

  const staff = (profiles || []).map((p) => ({
    ...p,
    email: emailMap.get(p.id) || "",
  }));

  return NextResponse.json({ staff });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Chỉ Admin mới được tạo nhân sự." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const fullName = String(body.full_name || "").trim();
    const phone = normalizePhone(String(body.phone || "").trim());
    const role = body.role === "admin" ? "admin" : "technician";

    if (!email || password.length < 6 || !fullName) {
      return NextResponse.json(
        { error: "Vui lòng nhập email, họ tên và mật khẩu tối thiểu 6 ký tự." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        phone,
        role,
      },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || "Không thể tạo tài khoản mới." },
        { status: 400 }
      );
    }

    await supabase.from("profiles").upsert({
      id: created.user.id,
      full_name: fullName,
      phone: phone || null,
      role,
      is_active: true,
    });

    return NextResponse.json({
      id: created.user.id,
      email,
      full_name: fullName,
      phone,
      role,
      is_active: true,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tạo nhân sự." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const id = String(body.id || "");
    if (!id) {
      return NextResponse.json({ error: "Thiếu ID nhân sự." }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.full_name === "string") updates.full_name = body.full_name.trim();
    if (typeof body.phone === "string") updates.phone = normalizePhone(body.phone.trim()) || null;
    if (body.role === "admin" || body.role === "technician") {
      if (id === admin.userId && body.role !== "admin") {
        return NextResponse.json(
          { error: "Không thể tự hạ quyền Admin của chính mình." },
          { status: 400 }
        );
      }
      updates.role = body.role;
    }
    if (typeof body.is_active === "boolean") {
      if (id === admin.userId && !body.is_active) {
        return NextResponse.json(
          { error: "Không thể tự khóa tài khoản đang đăng nhập." },
          { status: 400 }
        );
      }
      updates.is_active = body.is_active;
    }

    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Đổi mật khẩu nếu có cung cấp
    if (typeof body.new_password === "string" && body.new_password.length >= 6) {
      await supabase.auth.admin.updateUserById(id, {
        password: body.new_password,
      });
    }

    return NextResponse.json({ profile: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật nhân sự." },
      { status: 500 }
    );
  }
}

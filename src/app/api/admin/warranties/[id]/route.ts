import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addMonthsToDate } from "@/lib/warranty";
import { formatDateVN } from "@/lib/format";

function parseVnDate(raw: unknown): Date | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T09:00:00+07:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền chỉnh sửa ngày bảo hành UID." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("device_warranties")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Không tìm thấy bản ghi bảo hành UID." },
        { status: 404 }
      );
    }

    const activatedDate =
      parseVnDate(body.activated_at) || new Date(existing.activated_at);
    const months = Math.max(
      1,
      Math.min(
        120,
        Number(body.warranty_months) || Number(existing.warranty_months) || 12
      )
    );
    const customExpires = parseVnDate(body.expires_at);
    const expiresDate = customExpires || addMonthsToDate(activatedDate, months);
    const reason = String(body.reason || "").trim();

    if (!reason) {
      return NextResponse.json(
        { error: "Vui lòng nhập lý do điều chỉnh ngày bảo hành (để lưu vết)." },
        { status: 400 }
      );
    }

    const now = new Date();
    let nextStatus = existing.status;
    if (body.activate_now === true || existing.status === "pending") {
      if (body.activate_now === true) {
        nextStatus = expiresDate.getTime() <= now.getTime() ? "expired" : "active";
      }
    } else if (existing.status === "active" || existing.status === "expired") {
      nextStatus = expiresDate.getTime() <= now.getTime() ? "expired" : "active";
    }

    const auditNote = `[Admin ${admin.profile.full_name} chỉnh ngày ${formatDateVN(
      now.toISOString()
    )}: ${formatDateVN(activatedDate.toISOString())} → ${formatDateVN(
      expiresDate.toISOString()
    )} (${months}T) — ${reason}]`;
    const mergedNote = existing.note
      ? `${existing.note} | ${auditNote}`
      : auditNote;

    const { data: updated, error: updateErr } = await supabase
      .from("device_warranties")
      .update({
        activated_at: activatedDate.toISOString(),
        expires_at: expiresDate.toISOString(),
        warranty_months: months,
        status: nextStatus,
        note: mergedNote,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Không thể cập nhật ngày bảo hành." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      warranty: updated,
      message: `Đã cập nhật ngày bảo hành UID ${updated.uid} (${formatDateVN(
        updated.activated_at
      )} → ${formatDateVN(updated.expires_at)}).`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật ngày BH." },
      { status: 500 }
    );
  }
}

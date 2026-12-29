import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addMonthsToDate } from "@/lib/warranty";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  const isAdmin = staff.profile.role === "admin";

  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("service_tickets")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Không tìm thấy phiếu dịch vụ." }, { status: 404 });
    }

    // Thợ chỉ được thao tác phiếu được phân công cho mình
    if (!isAdmin && existing.technician_id !== staff.userId) {
      return NextResponse.json(
        { error: "Bạn không được phân công xử lý phiếu này." },
        { status: 403 }
      );
    }

    // Hành động gia hạn link công khai 24h (chỉ Admin)
    if (body.action === "extend_24h") {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Chỉ Admin được gia hạn link công khai 24h." },
          { status: 403 }
        );
      }
      const nextExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const { data: updated, error } = await supabase
        .from("service_tickets")
        .update({ link_expires_at: nextExpires })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ticket: updated, message: "Đã gia hạn link thêm 24 giờ." });
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.status === "string") {
      updates.status = body.status;
      if (body.status === "completed" && !existing.completed_at) {
        updates.completed_at = new Date().toISOString();
      }
    }
    if (typeof body.resolution_note === "string") updates.resolution_note = body.resolution_note;
    if (typeof body.internal_note === "string") updates.internal_note = body.internal_note;
    if (Array.isArray(body.uids_json)) {
      updates.uids_json = body.uids_json
        .map((u: unknown) => String(u).trim().toUpperCase())
        .filter(Boolean);
    }
    if (Array.isArray(body.before_images_json)) updates.before_images_json = body.before_images_json;
    if (Array.isArray(body.after_images_json)) updates.after_images_json = body.after_images_json;

    // Các trường chỉ Admin mới được sửa
    if (isAdmin) {
      if (typeof body.type === "string") updates.type = body.type;
      if (typeof body.customer_name === "string") updates.customer_name = body.customer_name;
      if (typeof body.phone === "string") updates.phone = body.phone;
      if (typeof body.address === "string") updates.address = body.address;
      if (typeof body.issue_description === "string")
        updates.issue_description = body.issue_description;
      if (body.fee_amount !== undefined) updates.fee_amount = Math.max(0, Number(body.fee_amount) || 0);
      if (body.scheduled_at !== undefined) updates.scheduled_at = body.scheduled_at || null;
      if (body.technician_id !== undefined) {
        updates.technician_id = body.technician_id || null;
        if (body.technician_id) {
          const { data: tech } = await supabase
            .from("profiles")
            .select("full_name, phone")
            .eq("id", body.technician_id)
            .single();
          updates.technician_name = tech?.full_name || null;
          updates.technician_phone = tech?.phone || null;
        } else {
          updates.technician_name = null;
          updates.technician_phone = null;
        }
      }
    }

    const { data: updated, error: updateErr } = await supabase
      .from("service_tickets")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Không thể cập nhật phiếu." },
        { status: 400 }
      );
    }

    // Nếu là phiếu Lắp đặt (install) chuyển sang Hoàn thành -> tự kích hoạt bảo hành cho các UID chưa có
    let autoActivatedCount = 0;
    if (updated.type === "install" && updated.status === "completed") {
      const uids: string[] = Array.isArray(updated.uids_json) ? updated.uids_json : [];
      if (uids.length > 0) {
        const { data: existingWarranties } = await supabase
          .from("device_warranties")
          .select("uid")
          .in("uid", uids);
        const already = new Set((existingWarranties || []).map((w) => w.uid.toUpperCase()));
        const now = new Date();
        const months = Number(body.default_warranty_months) || 12;
        const expiresAt = addMonthsToDate(now, months).toISOString();

        const toInsert = uids
          .filter((u) => !already.has(u.toUpperCase()))
          .map((uid) => ({
            uid: uid.toUpperCase(),
            product_name:
              String(body.default_product_name || "").trim() ||
              `Thiết bị Smarthome (Phiếu ${updated.ticket_code})`,
            customer_name: updated.customer_name,
            phone: updated.phone,
            address: updated.address,
            warranty_months: months,
            activated_at: now.toISOString(),
            expires_at: expiresAt,
            status: "active",
            note: `Tự động kích hoạt khi hoàn thành phiếu lắp đặt ${updated.ticket_code}`,
          }));

        if (toInsert.length > 0) {
          const { error: insErr } = await supabase
            .from("device_warranties")
            .insert(toInsert);
          if (!insErr) autoActivatedCount = toInsert.length;
        }
      }
    }

    return NextResponse.json({
      ticket: updated,
      auto_activated_count: autoActivatedCount,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật phiếu dịch vụ." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addMonthsToDate } from "@/lib/warranty";
import { formatDateVN } from "@/lib/format";
import { canonicalizeUid, unmask12 } from "@/lib/uid-cipher";
import {
  findWarrantyByUidFlexible,
  getWarrantyCipherSettings,
} from "@/lib/warranty-service";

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

    const now = new Date();

    // Action 1: Soft-void 1 mã UID lỡ quét nhầm vào PO (không xóa cứng)
    if (body.action === "void") {
      const reason =
        String(body.reason || "").trim() || "Admin gỡ mã UID quét nhầm";
      const auditNote = `[Admin ${admin.profile.full_name} gỡ/void ngày ${formatDateVN(
        now.toISOString()
      )}: ${reason}]`;
      const mergedNote = existing.note
        ? `${existing.note} | ${auditNote}`
        : auditNote;

      const { data: updated, error: updErr } = await supabase
        .from("device_warranties")
        .update({ status: "void", note: mergedNote })
        .eq("id", id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return NextResponse.json(
          { error: updErr?.message || "Không thể gỡ mã UID." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        warranty: updated,
        message: `Đã gỡ (void) mã UID ${updated.uid} khỏi danh sách bảo hành.`,
      });
    }

    // Action 2: Sửa mã UID lỡ nhập/bắn nhầm ngay tại chỗ
    if (body.action === "edit_uid") {
      const rawNewUid = String(body.new_uid || "").trim();
      const allowLegacy = Boolean(body.allow_legacy);
      if (!rawNewUid) {
        return NextResponse.json(
          { error: "Vui lòng nhập mã UID mới." },
          { status: 400 }
        );
      }

      const { secretKeyHex } = await getWarrantyCipherSettings();
      let nextUid = canonicalizeUid(rawNewUid);
      let nextDecodedSerial = existing.decoded_serial;
      let nextSerialSku = existing.serial_sku;

      const decoded = secretKeyHex ? unmask12(rawNewUid, secretKeyHex) : null;
      if (decoded?.ok && decoded.data) {
        nextUid = decoded.data.uidFormatted;
        nextDecodedSerial = decoded.data.serial;
        nextSerialSku = decoded.data.serialSku;
      } else if (!allowLegacy) {
        return NextResponse.json(
          {
            error:
              decoded?.error ||
              "Mã UID mới không đúng chuẩn Mask12 (tick 'Cho phép mã chưa Mask12' nếu dùng Serial cũ).",
          },
          { status: 400 }
        );
      }

      if (nextUid !== existing.uid) {
        const dup = await findWarrantyByUidFlexible(nextUid);
        if (dup && dup.id !== existing.id) {
          return NextResponse.json(
            { error: `Mã UID ${dup.uid} đã tồn tại trên hệ thống.` },
            { status: 409 }
          );
        }
      }

      const auditNote = `[Admin ${admin.profile.full_name} sửa UID ${existing.uid} → ${nextUid} ngày ${formatDateVN(
        now.toISOString()
      )}]`;
      const mergedNote = existing.note
        ? `${existing.note} | ${auditNote}`
        : auditNote;

      const { data: updated, error: updErr } = await supabase
        .from("device_warranties")
        .update({
          uid: nextUid,
          decoded_serial: nextDecodedSerial,
          serial_sku: nextSerialSku,
          note: mergedNote,
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return NextResponse.json(
          { error: updErr?.message || "Không thể sửa mã UID." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        warranty: updated,
        message: `Đã sửa mã UID ${existing.uid} → ${updated.uid}!`,
      });
    }

    // Action 3: Cập nhật ghi đè thông số phần cứng riêng cho máy này (VD sửa bảo hành thay main/ống kính)
    if (body.action === "update_hardware") {
      const nextMainboard =
        String(body.hardware_mainboard || "").trim().slice(0, 160) || null;
      const nextLens =
        String(body.hardware_lens || "").trim().slice(0, 120) || null;
      const nextShell =
        String(body.hardware_shell_material || "").trim().slice(0, 120) || null;
      const nextHwNote =
        String(body.hardware_note || "").trim().slice(0, 300) || null;

      const summaryParts = [
        nextMainboard ? `Main: ${nextMainboard}` : null,
        nextLens ? `Ống kính: ${nextLens}` : null,
        nextShell ? `Vỏ: ${nextShell}` : null,
      ].filter(Boolean);

      const auditNote =
        summaryParts.length > 0
          ? `[Admin ${admin.profile.full_name} cập nhật phần cứng riêng ${formatDateVN(
              now.toISOString()
            )}: ${summaryParts.join(" • ")}${nextHwNote ? ` (${nextHwNote})` : ""}]`
          : `[Admin ${admin.profile.full_name} đặt lại phần cứng theo chuẩn SKU/đợt build ngày ${formatDateVN(
              now.toISOString()
            )}]`;

      const mergedNote = existing.note
        ? `${existing.note} | ${auditNote}`
        : auditNote;

      const { data: updated, error: updErr } = await supabase
        .from("device_warranties")
        .update({
          hardware_mainboard: nextMainboard,
          hardware_lens: nextLens,
          hardware_shell_material: nextShell,
          hardware_note: nextHwNote,
          note: mergedNote,
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return NextResponse.json(
          { error: updErr?.message || "Không thể lưu thông số phần cứng." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        warranty: updated,
        message:
          summaryParts.length > 0
            ? "Đã lưu thông số phần cứng riêng cho máy này!"
            : "Đã xóa ghi đè — máy đang tự động dùng theo cấu hình SKU/đợt xuất xưởng.",
      });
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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xóa mã UID bảo hành." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  try {
    const supabase = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("device_warranties")
      .select("id, uid")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Không tìm thấy bản ghi bảo hành UID." },
        { status: 404 }
      );
    }

    // Xóa OTP chưa dùng liên quan (nếu có) và xóa bản ghi UID bị bắn nhầm để có thể quét lại sau
    await supabase
      .from("warranty_activation_otps")
      .delete()
      .eq("uid", existing.uid);

    const { error: delErr } = await supabase
      .from("device_warranties")
      .delete()
      .eq("id", id);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      deleted_id: id,
      uid: existing.uid,
      message: `Đã xóa mã UID ${existing.uid}. Bạn có thể quét lại mã này mới hoàn toàn.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa mã UID." },
      { status: 500 }
    );
  }
}

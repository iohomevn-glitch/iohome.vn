import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền duyệt đổi mới 1-1 (Swap UID)." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const oldUid = String(body.old_uid || "").trim().toUpperCase();
    const newUid = String(body.new_uid || "").trim().toUpperCase();
    const note = String(body.note || "").trim();

    if (!oldUid || !newUid) {
      return NextResponse.json(
        { error: "Vui lòng nhập cả mã UID cũ và mã UID mới." },
        { status: 400 }
      );
    }
    if (oldUid === newUid) {
      return NextResponse.json(
        { error: "Mã UID mới phải khác mã UID cũ." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    const { data: oldWarranty, error: findErr } = await supabase
      .from("device_warranties")
      .select("*")
      .eq("uid", oldUid)
      .single();

    if (findErr || !oldWarranty) {
      return NextResponse.json(
        { error: `Không tìm thấy thiết bị bảo hành với mã UID ${oldUid}.` },
        { status: 404 }
      );
    }

    if (oldWarranty.status === "swapped" || oldWarranty.status === "void") {
      return NextResponse.json(
        { error: `Mã UID ${oldUid} đã ở trạng thái "${oldWarranty.status}", không thể đổi tiếp.` },
        { status: 400 }
      );
    }

    const { data: existingNew } = await supabase
      .from("device_warranties")
      .select("id")
      .eq("uid", newUid)
      .maybeSingle();

    if (existingNew) {
      return NextResponse.json(
        { error: `Mã UID mới ${newUid} đã tồn tại trong hệ thống.` },
        { status: 400 }
      );
    }

    // 1. Tạo bản ghi bảo hành cho UID mới — GIỮ NGUYÊN ngày hết hạn (expires_at) từ thiết bị cũ
    const { data: newWarranty, error: insertErr } = await supabase
      .from("device_warranties")
      .insert({
        uid: newUid,
        product_id: oldWarranty.product_id,
        product_name: oldWarranty.product_name,
        order_id: oldWarranty.order_id,
        customer_name: oldWarranty.customer_name,
        phone: oldWarranty.phone,
        address: oldWarranty.address,
        warranty_months: oldWarranty.warranty_months,
        activated_at: oldWarranty.activated_at,
        expires_at: oldWarranty.expires_at,
        status: "active",
        replaced_from_uid: oldUid,
        note: note || `Đổi mới 1-1 từ mã UID ${oldUid}, giữ nguyên hạn bảo hành còn lại.`,
      })
      .select("*")
      .single();

    if (insertErr || !newWarranty) {
      return NextResponse.json(
        { error: insertErr?.message || "Không thể tạo bảo hành cho UID mới." },
        { status: 500 }
      );
    }

    // 2. Cập nhật UID cũ sang trạng thái swapped & gắn vết replaced_by_uid
    const { error: updateErr } = await supabase
      .from("device_warranties")
      .update({
        status: "swapped",
        replaced_by_uid: newUid,
        note: `${oldWarranty.note ? `${oldWarranty.note} | ` : ""}Đã đổi mới 1-1 sang ${newUid}${
          note ? ` (${note})` : ""
        }`,
      })
      .eq("id", oldWarranty.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      message: `Đã đổi mới 1-1 từ ${oldUid} sang ${newUid} (giữ nguyên hạn bảo hành).`,
      new_warranty: newWarranty,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý Swap UID." },
      { status: 500 }
    );
  }
}

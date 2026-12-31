import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildUidHistoryEntry,
  syncProductStockToWeb,
} from "@/lib/inventory-service";
import type {
  InventoryMovementType,
  InventoryUidHistoryEntry,
  InventoryUidStatus,
} from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền thao tác kho UID." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const action = String(body.action || "");
    const reason = String(body.reason || body.note || "").trim();
    const supabase = createSupabaseAdminClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("inventory_uids")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Không tìm thấy thiết bị UID trong kho." },
        { status: 404 }
      );
    }

    const prevStatus = existing.stock_status as InventoryUidStatus;
    const prevHistory = Array.isArray(existing.history_json)
      ? (existing.history_json as InventoryUidHistoryEntry[])
      : [];
    const actor = {
      userId: admin.userId,
      email: admin.email,
      fullName: admin.profile.full_name,
    };
    const nowIso = new Date().toISOString();

    if (action === "update_info") {
      const nextCost =
        body.cost_price !== undefined && body.cost_price !== ""
          ? Math.max(0, Math.round(Number(body.cost_price) || 0))
          : Number(existing.cost_price || 0);
      const nextMain =
        body.hardware_mainboard !== undefined
          ? String(body.hardware_mainboard || "").trim() || null
          : existing.hardware_mainboard;
      const nextLens =
        body.hardware_lens !== undefined
          ? String(body.hardware_lens || "").trim() || null
          : existing.hardware_lens;
      const nextShell =
        body.hardware_shell_material !== undefined
          ? String(body.hardware_shell_material || "").trim() || null
          : existing.hardware_shell_material;
      const nextNote =
        body.note !== undefined
          ? String(body.note || "").trim() || null
          : existing.note;

      const entry = buildUidHistoryEntry({
        actor,
        action: "Cập nhật thông tin giá vốn / phần cứng",
        fromStatus: prevStatus,
        toStatus: prevStatus,
        note: reason || nextNote,
      });

      const { data: updated, error: updErr } = await supabase
        .from("inventory_uids")
        .update({
          cost_price: nextCost,
          hardware_mainboard: nextMain,
          hardware_lens: nextLens,
          hardware_shell_material: nextShell,
          note: nextNote,
          history_json: [...prevHistory, entry],
          updated_at: nowIso,
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        item: updated,
        message: `Đã cập nhật thông tin UID ${existing.uid}.`,
      });
    }

    let nextStatus: InventoryUidStatus = prevStatus;
    let movementType: InventoryMovementType = "adjust";
    let qtyDelta = 0;
    let actionLabel = "";
    let shouldVoidWarranty = false;

    if (action === "return_restock") {
      // Hàng hoàn/hủy đơn nguyên seal -> trả về tồn bán (in_stock) & tùy chọn void bảo hành cũ
      nextStatus = "in_stock";
      movementType = "return_restock";
      qtyDelta = prevStatus === "in_stock" ? 0 : 1;
      actionLabel = "Nhận hoàn kho (hàng nguyên vẹn — trả về tồn bán)";
      shouldVoidWarranty = body.void_warranty !== false;
    } else if (action === "mark_rma") {
      nextStatus = "rma_defective";
      movementType = "rma_in";
      qtyDelta = prevStatus === "in_stock" ? -1 : 0;
      actionLabel = "Chuyển sang Kho lỗi / Chờ sửa (RMA)";
    } else if (action === "rma_repaired") {
      nextStatus = "in_stock";
      movementType = "rma_repaired";
      qtyDelta = prevStatus === "in_stock" ? 0 : 1;
      actionLabel = "Sửa xong / Tân trang — nhập lại tồn kho";
    } else if (action === "mark_scrapped") {
      nextStatus = "scrapped";
      movementType = "rma_scrap";
      qtyDelta = prevStatus === "in_stock" ? -1 : 0;
      actionLabel = "Thanh lý / Hỏng không sửa được";
    } else {
      return NextResponse.json(
        { error: "Hành động không hợp lệ." },
        { status: 400 }
      );
    }

    const entry = buildUidHistoryEntry({
      actor,
      action: actionLabel,
      fromStatus: prevStatus,
      toStatus: nextStatus,
      note: reason || null,
    });

    const patchData: Record<string, unknown> = {
      stock_status: nextStatus,
      history_json: [...prevHistory, entry],
      updated_at: nowIso,
    };
    if (nextStatus === "in_stock") {
      patchData.sold_order_id = null;
      patchData.sold_at = null;
      if (shouldVoidWarranty) {
        patchData.warranty_id = null;
      }
    }

    const { data: updated, error: updErr } = await supabase
      .from("inventory_uids")
      .update(patchData)
      .eq("id", id)
      .select("*")
      .single();

    if (updErr || !updated) {
      return NextResponse.json(
        { error: updErr?.message || "Không thể cập nhật trạng thái UID." },
        { status: 400 }
      );
    }

    // Nếu hoàn đơn nguyên seal -> tự hủy (void) bản ghi bảo hành cũ để UID sẵn sàng xuất bán lại
    if (shouldVoidWarranty && existing.warranty_id) {
      const { data: oldW } = await supabase
        .from("device_warranties")
        .select("id, note, status")
        .eq("id", existing.warranty_id)
        .maybeSingle();
      if (oldW && oldW.status !== "void") {
        await supabase
          .from("device_warranties")
          .update({
            status: "void",
            note: `${oldW.note ? `${oldW.note} | ` : ""}[Hoàn kho bởi ${
              admin.profile.full_name
            }: ${reason || "Hàng hoàn nguyên seal"}]`,
          })
          .eq("id", oldW.id);
      }
    }

    await supabase.from("inventory_movements").insert({
      movement_type: movementType,
      tracking_mode: "uid",
      uid: existing.uid,
      serial_sku: existing.serial_sku,
      product_id: existing.product_id,
      item_name: existing.product_name,
      qty_delta: qtyDelta,
      unit_cost: Number(existing.cost_price || 0),
      ref_batch_id: existing.batch_id,
      ref_order_id: existing.sold_order_id,
      ref_warranty_id: existing.warranty_id,
      actor_id: admin.userId,
      actor_name: admin.profile.full_name,
      actor_email: admin.email,
      note: reason || actionLabel,
    });

    if (existing.product_id) {
      await syncProductStockToWeb(supabase, [existing.product_id]);
    }

    return NextResponse.json({
      ok: true,
      item: updated,
      message: `${actionLabel} thành công cho UID ${existing.uid}!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật kho UID." },
      { status: 500 }
    );
  }
}

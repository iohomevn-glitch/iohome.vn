import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncProductStockToWeb } from "@/lib/inventory-service";
import type { InventoryMovementType } from "@/types/database";

export async function PATCH(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền điều chỉnh tồn kho phụ kiện." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    const action = String(body.action || "adjust");
    const qty = Math.round(Number(body.quantity) || 0);
    const note = String(body.note || "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "Thiếu mã bản ghi phụ kiện." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("inventory_stock_skus")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Không tìm thấy phụ kiện trong kho." },
        { status: 404 }
      );
    }

    const prevQty = Math.max(0, Number(existing.quantity_on_hand || 0));
    let nextQty = prevQty;
    let delta = 0;
    let movementType: InventoryMovementType = "adjust";

    if (action === "outbound") {
      if (qty <= 0) {
        return NextResponse.json(
          { error: "Số lượng xuất phải > 0." },
          { status: 400 }
        );
      }
      if (qty > prevQty) {
        return NextResponse.json(
          { error: `Không đủ tồn kho (hiện còn ${prevQty} ${existing.unit}).` },
          { status: 400 }
        );
      }
      nextQty = prevQty - qty;
      delta = -qty;
      movementType = "outbound_sale";
    } else if (action === "restock") {
      if (qty <= 0) {
        return NextResponse.json(
          { error: "Số lượng hoàn/nhập phải > 0." },
          { status: 400 }
        );
      }
      nextQty = prevQty + qty;
      delta = qty;
      movementType = "return_restock";
    } else if (action === "set_stock") {
      if (qty < 0) {
        return NextResponse.json(
          { error: "Tồn kho kiểm kê không được âm." },
          { status: 400 }
        );
      }
      nextQty = qty;
      delta = nextQty - prevQty;
      movementType = "adjust";
    } else if (action === "toggle_sync") {
      const nextSync = !existing.sync_to_web;
      const { data: updated, error: updErr } = await supabase
        .from("inventory_stock_skus")
        .update({ sync_to_web: nextSync, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }
      if (existing.product_id && nextSync) {
        await syncProductStockToWeb(supabase, [existing.product_id]);
      }
      return NextResponse.json({
        ok: true,
        sku: updated,
        message: nextSync
          ? "Đã bật đồng bộ tồn kho lên Website."
          : "Đã tắt đồng bộ tồn kho lên Website.",
      });
    } else {
      return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
    }

    const { data: updated, error: updErr } = await supabase
      .from("inventory_stock_skus")
      .update({
        quantity_on_hand: nextQty,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    if (delta !== 0) {
      await supabase.from("inventory_movements").insert({
        movement_type: movementType,
        tracking_mode: "quantity",
        sku_code: existing.sku_code,
        product_id: existing.product_id,
        item_name: existing.item_name,
        qty_delta: delta,
        unit_cost: Number(existing.avg_cost_price || 0),
        actor_id: admin.userId,
        actor_name: admin.profile.full_name,
        actor_email: admin.email,
        note:
          note ||
          (action === "outbound"
            ? `Xuất kho ${qty} ${existing.unit}`
            : action === "restock"
            ? `Hoàn/nhập thêm ${qty} ${existing.unit}`
            : `Kiểm kho điều chỉnh ${prevQty} → ${nextQty} ${existing.unit}`),
      });
    }

    if (existing.product_id && existing.sync_to_web) {
      await syncProductStockToWeb(supabase, [existing.product_id]);
    }

    return NextResponse.json({
      ok: true,
      sku: updated,
      message: `Đã cập nhật tồn "${existing.item_name}": ${prevQty} → ${nextQty} ${existing.unit}!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi điều chỉnh tồn phụ kiện." },
      { status: 500 }
    );
  }
}

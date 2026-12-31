import type { SupabaseClient } from "@supabase/supabase-js";
import { canonicalizeUid, stripUidDashes } from "@/lib/uid-cipher";
import type {
  InventoryUidHistoryEntry,
  InventoryUidStatus,
  WarrantyBrand,
} from "@/types/database";

export interface InventoryActor {
  userId?: string | null;
  email?: string | null;
  fullName?: string | null;
}

export function generateBatchCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PN${yy}${mm}${dd}-${rand}`;
}

export function buildUidHistoryEntry(params: {
  actor?: InventoryActor | null;
  action: string;
  fromStatus: InventoryUidStatus | null;
  toStatus: InventoryUidStatus;
  note?: string | null;
}): InventoryUidHistoryEntry {
  return {
    at: new Date().toISOString(),
    actor_id: params.actor?.userId || null,
    actor_name:
      (params.actor?.fullName || "").trim() ||
      (params.actor?.email || "").trim() ||
      "Hệ thống",
    actor_email: params.actor?.email || null,
    action: params.action,
    from_status: params.fromStatus,
    to_status: params.toStatus,
    note: params.note ? String(params.note).trim() : null,
  };
}

/**
 * Đồng bộ 1 chiều Kho -> Website (product_variants.stock) cho các sản phẩm có liên kết product_id.
 * Tổng tồn khả dụng = (số UID trạng thái in_stock) + (tổng quantity_on_hand của các SKU phụ kiện bật sync_to_web).
 */
export async function syncProductStockToWeb(
  supabase: SupabaseClient,
  productIds: (string | null | undefined)[]
): Promise<void> {
  const uniqueIds = Array.from(
    new Set(productIds.filter((x): x is string => Boolean(x && x.trim())))
  );
  if (uniqueIds.length === 0) return;

  for (const productId of uniqueIds) {
    try {
      const [uidCountRes, skuRowsRes, variantsRes] = await Promise.all([
        supabase
          .from("inventory_uids")
          .select("id", { count: "exact", head: true })
          .eq("product_id", productId)
          .eq("stock_status", "in_stock"),
        supabase
          .from("inventory_stock_skus")
          .select("quantity_on_hand, sync_to_web")
          .eq("product_id", productId),
        supabase
          .from("product_variants")
          .select("id, stock")
          .eq("product_id", productId)
          .order("price", { ascending: true }),
      ]);

      const variants = variantsRes.data || [];
      if (variants.length === 0) continue;

      const skuRows = skuRowsRes.data || [];
      const syncedSkuQty = skuRows
        .filter((s) => s.sync_to_web !== false)
        .reduce((sum, s) => sum + Math.max(0, Number(s.quantity_on_hand || 0)), 0);

      // Kiểm tra xem sản phẩm có từng nhập vào kho UID hoặc kho phụ kiện không
      const { count: anyUidCount } = await supabase
        .from("inventory_uids")
        .select("id", { count: "exact", head: true })
        .eq("product_id", productId);

      const hasTrackedInventory =
        (anyUidCount || 0) > 0 || skuRows.some((s) => s.sync_to_web !== false);
      if (!hasTrackedInventory) continue;

      const totalAvailable = Math.max(
        0,
        Number(uidCountRes.count || 0) + syncedSkuQty
      );

      // Cập nhật biến thể chính (biến thể đầu tiên) để web & cảnh báo tồn thấp phản ánh đúng tồn kho
      await supabase
        .from("product_variants")
        .update({ stock: totalAvailable })
        .eq("id", variants[0].id);
    } catch (err) {
      console.error("[syncProductStockToWeb]", productId, err);
    }
  }
}

export interface ConsumeUidSaleResult {
  trackedInStock: boolean;
  warning: string | null;
  inheritedCostPrice: number | null;
  inheritedHardware: {
    mainboard: string | null;
    lens: string | null;
    shellMaterial: string | null;
    note: string | null;
  } | null;
}

/**
 * Tự động trừ kho UID khi xuất bán (PO / Web / Đơn sàn / Kích hoạt BH):
 * - Nếu UID có sẵn trong kho (in_stock): chuyển sang 'sold', kế thừa Giá vốn & Mainboard/Ống kính, trừ tồn & đồng bộ Web.
 * - Nếu UID tồn cũ chưa kịp nhập kho: vẫn cho xuất bán bình thường, tạo bản ghi 'sold' và ghi log outbound_untracked kèm cảnh báo mềm.
 */
export async function consumeUidOnSale(params: {
  supabase: SupabaseClient;
  uid: string;
  decodedSerial: string | null;
  serialSku: string | null;
  productId: string | null;
  productName: string;
  brand: WarrantyBrand;
  orderId: string | null;
  warrantyId: string;
  soldAtIso: string;
  actor: InventoryActor;
  note?: string | null;
}): Promise<ConsumeUidSaleResult> {
  const {
    supabase,
    uid,
    decodedSerial,
    serialSku,
    productId,
    productName,
    brand,
    orderId,
    warrantyId,
    soldAtIso,
    actor,
    note,
  } = params;

  const canon = canonicalizeUid(uid);
  const raw = stripUidDashes(uid);
  const nowIso = new Date().toISOString();

  const { data: existing } = await supabase
    .from("inventory_uids")
    .select("*")
    .or(`uid.ilike.${canon},uid.ilike.${raw}`)
    .maybeSingle();

  if (existing) {
    const prevStatus = existing.stock_status as InventoryUidStatus;
    const prevHistory = Array.isArray(existing.history_json)
      ? (existing.history_json as InventoryUidHistoryEntry[])
      : [];

    const entry = buildUidHistoryEntry({
      actor,
      action:
        prevStatus === "in_stock"
          ? "Xuất bán từ kho UID"
          : `Xuất bán (trạng thái kho cũ: ${prevStatus})`,
      fromStatus: prevStatus,
      toStatus: "sold",
      note: note || null,
    });

    const effectiveProductId = existing.product_id || productId || null;

    await supabase
      .from("inventory_uids")
      .update({
        stock_status: "sold",
        sold_order_id: orderId || existing.sold_order_id,
        warranty_id: warrantyId,
        sold_at: soldAtIso,
        product_id: effectiveProductId,
        history_json: [...prevHistory, entry],
        updated_at: nowIso,
      })
      .eq("id", existing.id);

    await supabase.from("inventory_movements").insert({
      movement_type: "outbound_sale",
      tracking_mode: "uid",
      uid: existing.uid,
      serial_sku: existing.serial_sku || serialSku,
      product_id: effectiveProductId,
      item_name: existing.product_name || productName,
      qty_delta: prevStatus === "in_stock" ? -1 : 0,
      unit_cost: Number(existing.cost_price || 0),
      ref_batch_id: existing.batch_id || null,
      ref_order_id: orderId,
      ref_warranty_id: warrantyId,
      actor_id: actor.userId || null,
      actor_name: actor.fullName || actor.email || "Hệ thống",
      actor_email: actor.email || null,
      note: note || `Xuất bán UID ${existing.uid}`,
    });

    if (effectiveProductId) {
      await syncProductStockToWeb(supabase, [effectiveProductId]);
    }

    const inheritedCost = Number(existing.cost_price || 0);
    const hasHw = Boolean(
      existing.hardware_mainboard ||
        existing.hardware_lens ||
        existing.hardware_shell_material ||
        existing.hardware_note
    );

    return {
      trackedInStock: prevStatus === "in_stock",
      warning:
        prevStatus === "in_stock"
          ? null
          : `Cảnh báo: UID ${existing.uid} trước đó ở trạng thái "${prevStatus}" trong kho (đã cập nhật sang Đã bán).`,
      inheritedCostPrice: inheritedCost > 0 ? inheritedCost : null,
      inheritedHardware: hasHw
        ? {
            mainboard: existing.hardware_mainboard || null,
            lens: existing.hardware_lens || null,
            shellMaterial: existing.hardware_shell_material || null,
            note: existing.hardware_note || null,
          }
        : null,
    };
  }

  // Hàng tồn cũ chưa từng nhập vào phiếu nhập kho -> mềm dẻo cho xuất bán & ghi log kiểm kho bổ sung
  const entry = buildUidHistoryEntry({
    actor,
    action: "Xuất bán hàng tồn cũ (chưa có phiếu nhập kho)",
    fromStatus: null,
    toStatus: "sold",
    note: note || "Ghi nhận tự động khi quét xuất bán",
  });

  await supabase.from("inventory_uids").insert({
    uid: canon,
    decoded_serial: decodedSerial,
    serial_sku: serialSku,
    product_id: productId,
    product_name: productName,
    brand,
    cost_price: 0,
    stock_status: "sold",
    sold_order_id: orderId,
    warranty_id: warrantyId,
    received_at: soldAtIso,
    sold_at: soldAtIso,
    note: "Xuất bán hàng tồn cũ chưa từng nhập phiếu kho",
    history_json: [entry],
  });

  await supabase.from("inventory_movements").insert({
    movement_type: "outbound_untracked",
    tracking_mode: "uid",
    uid: canon,
    serial_sku: serialSku,
    product_id: productId,
    item_name: productName,
    qty_delta: -1,
    unit_cost: 0,
    ref_order_id: orderId,
    ref_warranty_id: warrantyId,
    actor_id: actor.userId || null,
    actor_name: actor.fullName || actor.email || "Hệ thống",
    actor_email: actor.email || null,
    note: note
      ? `${note} (UID tồn cũ chưa nhập kho)`
      : "UID tồn cũ chưa có phiếu nhập kho — xuất bán mềm dẻo",
  });

  return {
    trackedInStock: false,
    warning: `UID ${canon} chưa có trong phiếu nhập kho (đã cho xuất bán hàng tồn cũ & ghi log kiểm kho).`,
    inheritedCostPrice: null,
    inheritedHardware: null,
  };
}

/**
 * Thu hồi máy cũ vào Kho lỗi (rma_defective) & xuất máy mới (in_stock -> sold) khi Đổi mới 1-1.
 */
export async function recordSwapInventoryMovement(params: {
  supabase: SupabaseClient;
  oldUid: string;
  newUid: string;
  oldWarrantyId: string;
  newWarrantyId: string;
  orderId: string | null;
  productId: string | null;
  productName: string;
  brand: WarrantyBrand;
  actor: InventoryActor;
  note?: string | null;
}): Promise<{ newUnitResult: ConsumeUidSaleResult }> {
  const {
    supabase,
    oldUid,
    newUid,
    oldWarrantyId,
    newWarrantyId,
    orderId,
    productId,
    productName,
    brand,
    actor,
    note,
  } = params;

  const nowIso = new Date().toISOString();
  const oldCanon = canonicalizeUid(oldUid);
  const oldRaw = stripUidDashes(oldUid);

  const { data: oldInv } = await supabase
    .from("inventory_uids")
    .select("*")
    .or(`uid.ilike.${oldCanon},uid.ilike.${oldRaw}`)
    .maybeSingle();

  const rmaEntry = buildUidHistoryEntry({
    actor,
    action: `Thu hồi Kho lỗi RMA (Đổi 1-1 sang ${newUid})`,
    fromStatus: oldInv ? (oldInv.stock_status as InventoryUidStatus) : null,
    toStatus: "rma_defective",
    note: note || null,
  });

  if (oldInv) {
    const prevHist = Array.isArray(oldInv.history_json)
      ? (oldInv.history_json as InventoryUidHistoryEntry[])
      : [];
    await supabase
      .from("inventory_uids")
      .update({
        stock_status: "rma_defective",
        history_json: [...prevHist, rmaEntry],
        updated_at: nowIso,
      })
      .eq("id", oldInv.id);
  } else {
    await supabase.from("inventory_uids").insert({
      uid: oldCanon,
      product_id: productId,
      product_name: productName,
      brand,
      cost_price: 0,
      stock_status: "rma_defective",
      warranty_id: oldWarrantyId,
      note: `Thu hồi lỗi khi đổi 1-1 sang ${newUid}`,
      history_json: [rmaEntry],
    });
  }

  await supabase.from("inventory_movements").insert({
    movement_type: "rma_in",
    tracking_mode: "uid",
    uid: oldCanon,
    serial_sku: oldInv?.serial_sku || null,
    product_id: oldInv?.product_id || productId,
    item_name: oldInv?.product_name || productName,
    qty_delta: 0,
    unit_cost: Number(oldInv?.cost_price || 0),
    ref_order_id: orderId,
    ref_warranty_id: oldWarrantyId,
    actor_id: actor.userId || null,
    actor_name: actor.fullName || actor.email || "Hệ thống",
    actor_email: actor.email || null,
    note: note || `Thu hồi máy lỗi ${oldCanon} vào Kho lỗi RMA (đổi sang ${newUid})`,
  });

  // Xuất máy mới từ kho
  const newUnitResult = await consumeUidOnSale({
    supabase,
    uid: newUid,
    decodedSerial: null,
    serialSku: oldInv?.serial_sku || null,
    productId: oldInv?.product_id || productId,
    productName,
    brand,
    orderId,
    warrantyId: newWarrantyId,
    soldAtIso: nowIso,
    actor,
    note: `Xuất máy đổi mới 1-1 thay cho ${oldCanon}`,
  });

  return { newUnitResult };
}

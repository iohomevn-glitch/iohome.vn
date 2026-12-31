import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { canonicalizeUid, mask12, unmask12 } from "@/lib/uid-cipher";
import { getWarrantyCipherSettings } from "@/lib/warranty-service";
import {
  buildUidHistoryEntry,
  syncProductStockToWeb,
} from "@/lib/inventory-service";
import { formatVnd } from "@/lib/format";
import type { ComponentRole, SkuBomLine, WarrantyBrand } from "@/types/database";

function generateAssemblyCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `LR${yy}${mm}${dd}-${rand}`;
}

/**
 * Lập Lệnh Lắp Ráp Camera từ Linh kiện (BOM):
 * - Nhận danh sách N mã UID (hoặc Serial gốc 18/21 ký tự -> tự Mask12)
 * - Tự kiểm tra tồn kho linh kiện (mặc định chặn nếu thiếu, cho Admin tick override nếu chưa kịp nhập phụ liệu nhỏ)
 * - Tự trừ kho từng linh kiện theo (N × định mức), ghi nhận sổ cái assembly_consume
 * - Tự cộng Giá vốn 1 con Camera = Tổng (giá vốn TB linh kiện × định mức) + chi phí nhân công/hộp
 * - Tự trích Mainboard / Ống kính / Vỏ từ các dòng BOM gắn xuống toàn bộ N mã UID thành phẩm -> in_stock & đồng bộ tồn Web!
 */
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền lập Lệnh lắp ráp Camera." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const serialSku = String(body.serial_sku || "")
      .trim()
      .toUpperCase()
      .replace(/[-\s]/g, "");
    const rawUids: string[] = Array.isArray(body.uids)
      ? body.uids.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : [];
    const rawBomLines: SkuBomLine[] = Array.isArray(body.bom_lines)
      ? body.bom_lines
      : [];
    const laborCostPerUnit = Math.max(
      0,
      Math.round(Number(body.labor_cost_per_unit) || 0)
    );
    const allowInsufficient = Boolean(body.allow_insufficient_stock);
    const allowLegacy = Boolean(body.allow_legacy);
    const note = String(body.note || "").trim() || null;
    const rawDate = String(body.assembled_date || "").trim();
    const assembledAt = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? new Date(`${rawDate}T09:00:00+07:00`).toISOString()
      : new Date().toISOString();

    if (!serialSku) {
      return NextResponse.json(
        { error: "Vui lòng chọn mã SKU Camera cần lắp ráp." },
        { status: 400 }
      );
    }
    if (rawUids.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập hoặc dán danh sách mã UID / Serial thành phẩm." },
        { status: 400 }
      );
    }
    if (rawUids.length > 500) {
      return NextResponse.json(
        { error: "Tối đa 500 con Camera mỗi lệnh lắp ráp." },
        { status: 400 }
      );
    }

    const validBom = rawBomLines
      .map((l) => ({
        sku_code: String(l.sku_code || "")
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "-"),
        item_name: String(l.item_name || "").trim(),
        qty_per_unit: Math.max(0, Number(l.qty_per_unit) || 0),
        component_role: (l.component_role || null) as ComponentRole | null,
      }))
      .filter((l) => l.sku_code && l.qty_per_unit > 0);

    if (validBom.length === 0) {
      return NextResponse.json(
        { error: "Lệnh lắp ráp cần có ít nhất 1 dòng linh kiện BOM (số lượng > 0)." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data: catalogRow } = await supabase
      .from("uid_sku_catalog")
      .select("*")
      .eq("serial_sku", serialSku)
      .maybeSingle();

    if (!catalogRow) {
      return NextResponse.json(
        { error: `Không tìm thấy mã SKU Camera "${serialSku}" trong Danh mục SKU Tem.` },
        { status: 404 }
      );
    }

    // 1. Giải mã / Chuẩn hóa danh sách UID thành phẩm
    const { secretKeyHex } = await getWarrantyCipherSettings();
    const errors: string[] = [];
    const seen = new Set<string>();
    const parsedUids: {
      uid: string;
      decodedSerial: string | null;
      serialSku: string;
    }[] = [];

    rawUids.forEach((rawLine, idx) => {
      const clean = rawLine.trim().toUpperCase();
      if (!clean) return;

      const isRaw18 = /^\d{12}\d{2}[A-Z]\d{3}$/.test(clean);
      const isRaw21 = /^\d{12}[A-Z]\d{2}\d{2}[A-Z]\d{3}$/.test(clean);

      if ((isRaw18 || isRaw21) && secretKeyHex) {
        const enc = mask12(clean, secretKeyHex, true);
        if (enc.ok && enc.codeFormatted) {
          if (seen.has(enc.codeFormatted)) {
            errors.push(`Dòng ${idx + 1} (${clean}): Trùng lặp.`);
            return;
          }
          seen.add(enc.codeFormatted);
          parsedUids.push({
            uid: enc.codeFormatted,
            decodedSerial: clean,
            serialSku: isRaw21 ? clean.slice(0, 15) : clean.slice(0, 12),
          });
          return;
        }
      }

      if (secretKeyHex) {
        const dec = unmask12(clean, secretKeyHex);
        if (dec.ok && dec.data) {
          if (seen.has(dec.data.uidFormatted)) {
            errors.push(`Dòng ${idx + 1} (${dec.data.uidFormatted}): Trùng lặp.`);
            return;
          }
          seen.add(dec.data.uidFormatted);
          parsedUids.push({
            uid: dec.data.uidFormatted,
            decodedSerial: dec.data.serial,
            serialSku: dec.data.serialSku,
          });
          return;
        }
      }

      if (!allowLegacy) {
        errors.push(
          `Dòng ${idx + 1} (${clean}): Không đúng chuẩn Mask12 / Serial 18-21 ký tự.`
        );
        return;
      }

      const legacyUid = clean.replace(/\s+/g, "");
      if (legacyUid.length < 4 || seen.has(legacyUid)) {
        errors.push(`Dòng ${idx + 1} (${clean}): Mã quá ngắn hoặc trùng lặp.`);
        return;
      }
      seen.add(legacyUid);
      parsedUids.push({
        uid: legacyUid,
        decodedSerial: isRaw18 || isRaw21 ? legacyUid : null,
        serialSku,
      });
    });

    if (parsedUids.length === 0) {
      return NextResponse.json(
        { error: errors[0] || "Không có mã UID hợp lệ nào.", errors },
        { status: 400 }
      );
    }

    // Kiểm tra trùng UID đã có trong kho
    const { data: existingInv } = await supabase
      .from("inventory_uids")
      .select("uid, stock_status")
      .in(
        "uid",
        parsedUids.map((p) => p.uid)
      );
    const existingSet = new Set(
      (existingInv || []).map((r) => canonicalizeUid(r.uid))
    );
    const readyUids = parsedUids.filter((p) => {
      if (existingSet.has(canonicalizeUid(p.uid))) {
        errors.push(`UID ${p.uid}: Đã tồn tại trong kho — bỏ qua.`);
        return false;
      }
      return true;
    });

    if (readyUids.length === 0) {
      return NextResponse.json(
        { error: errors[0] || "Tất cả mã UID đã có trong kho.", errors },
        { status: 409 }
      );
    }

    const unitCount = readyUids.length;

    // 2. Kiểm tra tồn kho Linh kiện theo BOM
    const bomSkuCodes = validBom.map((b) => b.sku_code);
    const { data: stockRows } = await supabase
      .from("inventory_stock_skus")
      .select("*")
      .in("sku_code", bomSkuCodes);

    const stockMap = new Map(
      (stockRows || []).map((r) => [String(r.sku_code).toUpperCase(), r])
    );

    const shortages: string[] = [];
    let bomPartsCostPerUnit = 0;

    const consumePlan: {
      bom: (typeof validBom)[number];
      stockRow: (typeof stockRows extends (infer T)[] | null ? T : never) | null;
      requiredQty: number;
      unitCost: number;
    }[] = [];

    for (const b of validBom) {
      const stockRow = stockMap.get(b.sku_code) || null;
      const requiredQty = Math.ceil(unitCount * b.qty_per_unit);
      const onHand = stockRow ? Number(stockRow.quantity_on_hand || 0) : 0;
      const unitCost = stockRow ? Number(stockRow.avg_cost_price || 0) : 0;
      bomPartsCostPerUnit += b.qty_per_unit * unitCost;

      if (!stockRow) {
        shortages.push(
          `[${b.sku_code}] ${b.item_name || b.sku_code}: Chưa có trong Kho linh kiện (cần ${requiredQty})`
        );
      } else if (onHand < requiredQty) {
        shortages.push(
          `[${b.sku_code}] ${stockRow.item_name}: Tồn ${onHand} ${stockRow.unit}, cần ${requiredQty} ${stockRow.unit} (thiếu ${requiredQty - onHand})`
        );
      }

      consumePlan.push({
        bom: b,
        stockRow,
        requiredQty,
        unitCost,
      });
    }

    if (shortages.length > 0 && !allowInsufficient) {
      return NextResponse.json(
        {
          error: `Kho linh kiện không đủ để lắp ráp ${unitCount} con Camera. Kiểm tra danh sách thiếu bên dưới (hoặc tick "Cho phép bỏ qua thiếu tồn" nếu kho chưa kịp nhập phụ liệu).`,
          shortages,
        },
        { status: 409 }
      );
    }

    // 3. Tự tính Giá vốn 1 con Camera thành phẩm & trích Mainboard / Ống kính / Vỏ từ BOM
    const unitCostPrice = Math.round(bomPartsCostPerUnit + laborCostPerUnit);
    const totalBatchCost = unitCostPrice * unitCount;

    const findRoleName = (role: ComponentRole): string | null => {
      const match = consumePlan.find(
        (c) => (c.bom.component_role || c.stockRow?.component_role) === role
      );
      if (!match) return null;
      return match.stockRow?.item_name || match.bom.item_name || match.bom.sku_code;
    };

    const derivedMainboard =
      findRoleName("mainboard") || catalogRow.default_mainboard || null;
    const derivedLens =
      findRoleName("lens") || catalogRow.default_lens || null;
    const derivedShell =
      findRoleName("shell") || catalogRow.default_shell_material || null;

    const assemblyCode = generateAssemblyCode();
    const bomSummaryText = consumePlan
      .map(
        (c) =>
          `${c.stockRow?.item_name || c.bom.item_name} ×${c.bom.qty_per_unit}`
      )
      .join(", ");

    // 4. Tạo phiếu Lệnh lắp ráp (inventory_batches)
    const { data: batch, error: batchErr } = await supabase
      .from("inventory_batches")
      .insert({
        batch_code: assemblyCode,
        batch_type: "assembly",
        supplier_name: `Lắp ráp xưởng nội bộ (${catalogRow.product_name})`,
        received_at: assembledAt,
        total_items: unitCount,
        total_cost: totalBatchCost,
        labor_cost_per_unit: laborCostPerUnit,
        note: [
          note,
          `BOM: ${bomSummaryText}`,
          shortages.length > 0 ? `⚠ Lắp vượt tồn (${shortages.length} món thiếu)` : null,
        ]
          .filter(Boolean)
          .join(" • "),
        created_by: admin.userId,
        created_by_name: admin.profile.full_name,
        created_by_email: admin.email,
      })
      .select("*")
      .single();

    if (batchErr || !batch) {
      return NextResponse.json(
        { error: batchErr?.message || "Không thể tạo lệnh lắp ráp." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const productIdsToSync: (string | null)[] = [catalogRow.product_id || null];

    // 5. Trừ kho từng linh kiện & ghi sổ cái assembly_consume
    for (const c of consumePlan) {
      if (c.stockRow) {
        const prevQty = Math.max(0, Number(c.stockRow.quantity_on_hand || 0));
        const actualDeduct = Math.min(prevQty, c.requiredQty);
        const nextQty = Math.max(0, prevQty - c.requiredQty);
        const shortfall = Math.max(0, c.requiredQty - prevQty);

        await supabase
          .from("inventory_stock_skus")
          .update({ quantity_on_hand: nextQty, updated_at: nowIso })
          .eq("id", c.stockRow.id);

        if (c.stockRow.product_id && c.stockRow.sync_to_web) {
          productIdsToSync.push(c.stockRow.product_id);
        }

        await supabase.from("inventory_movements").insert({
          movement_type: "assembly_consume",
          tracking_mode: "quantity",
          sku_code: c.bom.sku_code,
          product_id: c.stockRow.product_id || null,
          item_name: c.stockRow.item_name,
          qty_delta: -actualDeduct,
          unit_cost: c.unitCost,
          ref_batch_id: batch.id,
          actor_id: admin.userId,
          actor_name: admin.profile.full_name,
          actor_email: admin.email,
          note:
            `Lắp ráp ${assemblyCode}: ${unitCount} × ${catalogRow.product_name}` +
            (shortfall > 0
              ? ` (⚠ thiếu ${shortfall} ${c.stockRow.unit} do lắp vượt tồn)`
              : ""),
        });
      } else {
        await supabase.from("inventory_movements").insert({
          movement_type: "assembly_consume",
          tracking_mode: "quantity",
          sku_code: c.bom.sku_code,
          item_name: c.bom.item_name || c.bom.sku_code,
          qty_delta: 0,
          unit_cost: 0,
          ref_batch_id: batch.id,
          actor_id: admin.userId,
          actor_name: admin.profile.full_name,
          actor_email: admin.email,
          note: `Lắp ráp ${assemblyCode}: Cần ${c.requiredQty} nhưng linh kiện chưa nhập kho (bỏ qua theo xác nhận Admin)`,
        });
      }
    }

    // 6. Nhập N con Camera thành phẩm vào inventory_uids (in_stock)
    const actor = {
      userId: admin.userId,
      email: admin.email,
      fullName: admin.profile.full_name,
    };
    const initHistory = buildUidHistoryEntry({
      actor,
      action: `Lắp ráp thành phẩm (${assemblyCode})`,
      fromStatus: null,
      toStatus: "in_stock",
      note: [
        `Giá vốn BOM: ${formatVnd(unitCostPrice)}`,
        derivedMainboard ? `Main: ${derivedMainboard}` : null,
        derivedLens ? `Ống kính: ${derivedLens}` : null,
        note,
      ]
        .filter(Boolean)
        .join(" • "),
    });

    const uidRowsPayload = readyUids.map((u) => ({
      uid: u.uid,
      decoded_serial: u.decodedSerial,
      serial_sku: u.serialSku,
      product_id: catalogRow.product_id || null,
      product_name: catalogRow.product_name,
      brand: (catalogRow.brand as WarrantyBrand) || "aivision",
      batch_id: batch.id,
      cost_price: unitCostPrice,
      hardware_mainboard: derivedMainboard,
      hardware_lens: derivedLens,
      hardware_shell_material: derivedShell,
      hardware_note: note || `Lắp ráp theo lệnh ${assemblyCode}`,
      stock_status: "in_stock",
      received_at: assembledAt,
      note: note || `Lệnh lắp ráp ${assemblyCode}`,
      history_json: [initHistory],
    }));

    const { data: insertedUids, error: insUidErr } = await supabase
      .from("inventory_uids")
      .insert(uidRowsPayload)
      .select("*");

    if (insUidErr) {
      return NextResponse.json({ error: insUidErr.message }, { status: 400 });
    }

    await supabase.from("inventory_movements").insert(
      readyUids.map((u) => ({
        movement_type: "assembly_output",
        tracking_mode: "uid",
        uid: u.uid,
        serial_sku: u.serialSku,
        product_id: catalogRow.product_id || null,
        item_name: catalogRow.product_name,
        qty_delta: 1,
        unit_cost: unitCostPrice,
        ref_batch_id: batch.id,
        actor_id: admin.userId,
        actor_name: admin.profile.full_name,
        actor_email: admin.email,
        note: `Thành phẩm lắp ráp ${assemblyCode} (Giá vốn ${formatVnd(unitCostPrice)})`,
      }))
    );

    // 7. Đồng bộ tồn kho ra Website
    await syncProductStockToWeb(supabase, productIdsToSync);

    return NextResponse.json({
      ok: true,
      batch,
      unit_cost_price: unitCostPrice,
      items: insertedUids || [],
      shortages,
      errors,
      message:
        `Đã hoàn tất Lệnh lắp ráp ${assemblyCode}: nhập kho ${unitCount} con "${catalogRow.product_name}" ` +
        `(Giá vốn tự tính: ${formatVnd(unitCostPrice)}/con, đã trừ ${validBom.length} loại linh kiện BOM)!` +
        (shortages.length > 0 ? ` ⚠ Có ${shortages.length} linh kiện vượt tồn.` : ""),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý lệnh lắp ráp Camera." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { canonicalizeUid, mask12, unmask12 } from "@/lib/uid-cipher";
import { normalizeBrand } from "@/lib/warranty-cors";
import { getWarrantyCipherSettings } from "@/lib/warranty-service";
import {
  buildUidHistoryEntry,
  generateBatchCode,
  syncProductStockToWeb,
} from "@/lib/inventory-service";
import type { ComponentRole, WarrantyBrand } from "@/types/database";

const VALID_COMPONENT_ROLES: ComponentRole[] = [
  "mainboard",
  "lens",
  "shell",
  "poe",
  "cable",
  "power",
  "box",
  "other",
];

interface AccessoryInboundInput {
  sku_code: string;
  item_name: string;
  unit?: string;
  item_category?: "component" | "accessory";
  component_role?: ComponentRole | string | null;
  product_id?: string | null;
  quantity: number;
  unit_cost: number;
  low_stock_threshold?: number;
  sync_to_web?: boolean;
  note?: string;
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền tạo phiếu nhập kho." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const supplierName = String(body.supplier_name || "").trim();
    const batchNote = String(body.note || "").trim() || null;
    const rawReceivedDate = String(body.received_date || "").trim();
    const receivedAt = /^\d{4}-\d{2}-\d{2}$/.test(rawReceivedDate)
      ? new Date(`${rawReceivedDate}T09:00:00+07:00`).toISOString()
      : new Date().toISOString();

    const mode: "uid" | "accessory" =
      body.mode === "accessory" ? "accessory" : "uid";

    const supabase = createSupabaseAdminClient();
    const actor = {
      userId: admin.userId,
      email: admin.email,
      fullName: admin.profile.full_name,
    };

    // =========================================================================
    // MODE 1: NHẬP KHO PHỤ KIỆN / VẬT TƯ KHÔNG CÓ TEM UID (THEO SỐ LƯỢNG)
    // =========================================================================
    if (mode === "accessory") {
      const rawAccs: AccessoryInboundInput[] = Array.isArray(body.accessories)
        ? body.accessories
        : [];
      const validAccs = rawAccs
        .map((a) => {
          const itemCategory: "component" | "accessory" =
            a.item_category === "component" ? "component" : "accessory";
          const rawRole = String(a.component_role || "").trim().toLowerCase();
          const componentRole: ComponentRole | null =
            itemCategory === "component" &&
            VALID_COMPONENT_ROLES.includes(rawRole as ComponentRole)
              ? (rawRole as ComponentRole)
              : null;
          return {
            sku_code: String(a.sku_code || "")
              .trim()
              .toUpperCase()
              .replace(/\s+/g, "-"),
            item_name: String(a.item_name || "").trim(),
            unit: String(a.unit || "cái").trim() || "cái",
            item_category: itemCategory,
            component_role: componentRole,
            product_id: a.product_id ? String(a.product_id) : null,
            quantity: Math.max(1, Math.round(Number(a.quantity) || 0)),
            unit_cost: Math.max(0, Math.round(Number(a.unit_cost) || 0)),
            low_stock_threshold: Math.max(
              0,
              Math.round(Number(a.low_stock_threshold ?? 5))
            ),
            sync_to_web:
              itemCategory === "component" ? false : a.sync_to_web !== false,
            note: String(a.note || "").trim() || null,
          };
        })
        .filter((a) => a.sku_code && a.item_name && a.quantity > 0);

      if (validAccs.length === 0) {
        return NextResponse.json(
          { error: "Vui lòng nhập ít nhất 1 dòng phụ kiện (Mã SKU, Tên và Số lượng > 0)." },
          { status: 400 }
        );
      }

      const totalQty = validAccs.reduce((s, a) => s + a.quantity, 0);
      const totalCost = validAccs.reduce(
        (s, a) => s + a.quantity * a.unit_cost,
        0
      );

      const batchCode = generateBatchCode();
      const { data: batch, error: batchErr } = await supabase
        .from("inventory_batches")
        .insert({
          batch_code: batchCode,
          supplier_name: supplierName || "Nhập phụ kiện / vật tư",
          received_at: receivedAt,
          total_items: totalQty,
          total_cost: totalCost,
          note: batchNote,
          created_by: admin.userId,
          created_by_name: admin.profile.full_name,
          created_by_email: admin.email,
        })
        .select("*")
        .single();

      if (batchErr || !batch) {
        return NextResponse.json(
          { error: batchErr?.message || "Không thể tạo phiếu nhập kho." },
          { status: 400 }
        );
      }

      const updatedSkus = [];
      const productIdsToSync: (string | null)[] = [];
      const nowIso = new Date().toISOString();

      for (const acc of validAccs) {
        const { data: existingSku } = await supabase
          .from("inventory_stock_skus")
          .select("*")
          .eq("sku_code", acc.sku_code)
          .maybeSingle();

        if (existingSku) {
          const prevQty = Math.max(0, Number(existingSku.quantity_on_hand || 0));
          const prevAvg = Math.max(0, Number(existingSku.avg_cost_price || 0));
          const nextQty = prevQty + acc.quantity;
          const nextAvg =
            acc.unit_cost > 0
              ? Math.round(
                  (prevQty * prevAvg + acc.quantity * acc.unit_cost) / nextQty
                )
              : prevAvg;

          const { data: upd } = await supabase
            .from("inventory_stock_skus")
            .update({
              item_name: acc.item_name || existingSku.item_name,
              unit: acc.unit || existingSku.unit,
              item_category: acc.item_category,
              component_role: acc.component_role ?? existingSku.component_role,
              product_id: acc.product_id || existingSku.product_id,
              quantity_on_hand: nextQty,
              avg_cost_price: nextAvg,
              low_stock_threshold: acc.low_stock_threshold,
              sync_to_web: acc.sync_to_web,
              updated_at: nowIso,
            })
            .eq("id", existingSku.id)
            .select("*")
            .single();
          if (upd) updatedSkus.push(upd);
          productIdsToSync.push(acc.product_id || existingSku.product_id);
        } else {
          const { data: ins } = await supabase
            .from("inventory_stock_skus")
            .insert({
              sku_code: acc.sku_code,
              item_name: acc.item_name,
              unit: acc.unit,
              item_category: acc.item_category,
              component_role: acc.component_role,
              product_id: acc.product_id,
              quantity_on_hand: acc.quantity,
              low_stock_threshold: acc.low_stock_threshold,
              avg_cost_price: acc.unit_cost,
              sync_to_web: acc.sync_to_web,
              note: acc.note,
            })
            .select("*")
            .single();
          if (ins) updatedSkus.push(ins);
          productIdsToSync.push(acc.product_id);
        }

        await supabase.from("inventory_movements").insert({
          movement_type: "inbound",
          tracking_mode: "quantity",
          sku_code: acc.sku_code,
          product_id: acc.product_id,
          item_name: acc.item_name,
          qty_delta: acc.quantity,
          unit_cost: acc.unit_cost,
          ref_batch_id: batch.id,
          actor_id: admin.userId,
          actor_name: admin.profile.full_name,
          actor_email: admin.email,
          note:
            acc.note ||
            `Phiếu nhập ${batchCode}${supplierName ? ` — NCC: ${supplierName}` : ""}`,
        });
      }

      await syncProductStockToWeb(supabase, productIdsToSync);

      return NextResponse.json({
        ok: true,
        batch,
        accessories: updatedSkus,
        message: `Đã lập phiếu nhập ${batchCode} (+${totalQty} phụ kiện/vật tư)!`,
      });
    }

    // =========================================================================
    // MODE 2: NHẬP KHO LÔ THIẾT BỊ THEO TỪNG MÃ UID (TỰ MÃ HÓA / GIẢI MÃ MASK12)
    // =========================================================================
    const rawLines: string[] = Array.isArray(body.uids)
      ? body.uids.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : [];
    if (rawLines.length === 0) {
      return NextResponse.json(
        { error: "Danh sách mã UID / Serial nhập kho đang trống." },
        { status: 400 }
      );
    }
    if (rawLines.length > 500) {
      return NextResponse.json(
        { error: "Tối đa 500 mã UID mỗi phiếu nhập (vui lòng tách làm nhiều phiếu)." },
        { status: 400 }
      );
    }

    const allowLegacy = Boolean(body.allow_legacy);
    const defaultCostPrice = Math.max(0, Math.round(Number(body.unit_cost) || 0));
    const defaultProductId = body.product_id ? String(body.product_id) : null;
    const defaultProductName = String(body.product_name || "").trim();
    const defaultBrand: WarrantyBrand | null = body.brand
      ? normalizeBrand(String(body.brand))
      : null;
    const hwMainboard = String(body.hardware_mainboard || "").trim() || null;
    const hwLens = String(body.hardware_lens || "").trim() || null;
    const hwShell = String(body.hardware_shell_material || "").trim() || null;
    const hwNote = String(body.hardware_note || "").trim() || null;

    const { secretKeyHex } = await getWarrantyCipherSettings();

    const errors: string[] = [];
    const seen = new Set<string>();
    const parsedUids: {
      uid: string;
      decodedSerial: string | null;
      serialSku: string | null;
    }[] = [];

    rawLines.forEach((rawLine, idx) => {
      const clean = rawLine.trim().toUpperCase();
      if (!clean) return;

      // Trường hợp 1: Người dùng nhập Serial gốc 18 hoặc 21 ký tự từ xưởng -> tự Mask12 sang UID nếu có Secret Key!
      const isRawSerial18 = /^\d{12}\d{2}[A-Z]\d{3}$/.test(clean);
      const isRawSerial21 = /^\d{12}[A-Z]\d{2}\d{2}[A-Z]\d{3}$/.test(clean);
      if ((isRawSerial18 || isRawSerial21) && secretKeyHex) {
        const encoded = mask12(clean, secretKeyHex, true);
        if (encoded.ok && encoded.codeFormatted) {
          const uidFmt = encoded.codeFormatted;
          if (seen.has(uidFmt)) {
            errors.push(`Dòng ${idx + 1} (${clean}): Trùng lặp trong danh sách.`);
            return;
          }
          seen.add(uidFmt);
          parsedUids.push({
            uid: uidFmt,
            decodedSerial: clean,
            serialSku: isRawSerial21 ? clean.slice(0, 15) : clean.slice(0, 12),
          });
          return;
        }
      }

      // Trường hợp 2: Người dùng nhập mã Mask12 (XXXX-XXXX-XXXX)
      if (secretKeyHex) {
        const decoded = unmask12(clean, secretKeyHex);
        if (decoded.ok && decoded.data) {
          const uidFmt = decoded.data.uidFormatted;
          if (seen.has(uidFmt)) {
            errors.push(`Dòng ${idx + 1} (${uidFmt}): Trùng lặp trong danh sách.`);
            return;
          }
          seen.add(uidFmt);
          parsedUids.push({
            uid: uidFmt,
            decodedSerial: decoded.data.serial,
            serialSku: decoded.data.serialSku,
          });
          return;
        }
      }

      // Trường hợp 3: Legacy (mã cũ chưa Mask12)
      if (!allowLegacy) {
        errors.push(
          `Dòng ${idx + 1} (${clean}): Không đúng chuẩn Mask12 / Serial 18-21 ký tự (bật "Cho phép mã cũ chưa Mask12" nếu nhập mã ngoài chuẩn).`
        );
        return;
      }

      const legacyUid = clean.replace(/\s+/g, "");
      if (legacyUid.length < 4) {
        errors.push(`Dòng ${idx + 1} (${clean}): Mã quá ngắn (tối thiểu 4 ký tự).`);
        return;
      }
      if (seen.has(legacyUid)) {
        errors.push(`Dòng ${idx + 1} (${legacyUid}): Trùng lặp trong danh sách.`);
        return;
      }
      seen.add(legacyUid);
      parsedUids.push({
        uid: legacyUid,
        decodedSerial: isRawSerial18 || isRawSerial21 ? legacyUid : null,
        serialSku: isRawSerial21
          ? legacyUid.slice(0, 15)
          : isRawSerial18
          ? legacyUid.slice(0, 12)
          : null,
      });
    });

    if (parsedUids.length === 0) {
      return NextResponse.json(
        {
          error: errors[0] || "Không có mã UID hợp lệ nào để nhập kho.",
          errors,
        },
        { status: 400 }
      );
    }

    // Kiểm tra trùng với UID đã có sẵn trong inventory_uids
    const allCandidateUids = parsedUids.map((p) => p.uid);
    const { data: existingInvRows } = await supabase
      .from("inventory_uids")
      .select("uid, stock_status")
      .in("uid", allCandidateUids);

    const existingUidMap = new Map(
      (existingInvRows || []).map((r) => [
        canonicalizeUid(r.uid),
        r.stock_status as string,
      ])
    );

    // Tải trước Danh mục SKU Tem để tự nhận diện Tên SP, Hãng, product_id
    const serialSkus = Array.from(
      new Set(parsedUids.map((p) => p.serialSku).filter((x): x is string => Boolean(x)))
    );
    const catalogMap = new Map<
      string,
      {
        product_name: string;
        brand: WarrantyBrand;
        product_id: string | null;
        default_mainboard: string | null;
        default_lens: string | null;
        default_shell_material: string | null;
      }
    >();
    if (serialSkus.length > 0) {
      const { data: catRows } = await supabase
        .from("uid_sku_catalog")
        .select(
          "serial_sku, product_name, brand, product_id, default_mainboard, default_lens, default_shell_material"
        )
        .in("serial_sku", serialSkus);
      for (const c of catRows || []) {
        catalogMap.set(String(c.serial_sku).toUpperCase(), {
          product_name: c.product_name,
          brand: (c.brand as WarrantyBrand) || "iohome",
          product_id: c.product_id || null,
          default_mainboard: c.default_mainboard || null,
          default_lens: c.default_lens || null,
          default_shell_material: c.default_shell_material || null,
        });
      }
    }

    // Nếu chọn product_id mặc định, lấy tên sản phẩm
    let selectedWebProdName = "";
    if (defaultProductId && !defaultProductName) {
      const { data: pRow } = await supabase
        .from("products")
        .select("name")
        .eq("id", defaultProductId)
        .maybeSingle();
      if (pRow?.name) selectedWebProdName = pRow.name;
    }

    const readyToInsert = [];
    for (const item of parsedUids) {
      const dupStatus = existingUidMap.get(canonicalizeUid(item.uid));
      if (dupStatus) {
        errors.push(
          `UID ${item.uid}: Đã tồn tại trong kho (trạng thái: ${dupStatus}) — bỏ qua.`
        );
        continue;
      }

      const cat = item.serialSku
        ? catalogMap.get(item.serialSku.toUpperCase())
        : undefined;
      const finalName =
        cat?.product_name ||
        defaultProductName ||
        selectedWebProdName ||
        "Thiết bị Smarthome IOHOME";
      const finalProductId = cat?.product_id || defaultProductId || null;
      const finalBrand: WarrantyBrand = cat?.brand || defaultBrand || "iohome";

      readyToInsert.push({
        uid: item.uid,
        decoded_serial: item.decodedSerial,
        serial_sku: item.serialSku,
        product_id: finalProductId,
        product_name: finalName,
        brand: finalBrand,
        cost_price: defaultCostPrice,
        hardware_mainboard: hwMainboard || cat?.default_mainboard || null,
        hardware_lens: hwLens || cat?.default_lens || null,
        hardware_shell_material: hwShell || cat?.default_shell_material || null,
        hardware_note: hwNote,
      });
    }

    if (readyToInsert.length === 0) {
      return NextResponse.json(
        {
          error:
            errors[0] ||
            "Tất cả mã UID trong danh sách đã tồn tại trong kho.",
          errors,
        },
        { status: 409 }
      );
    }

    const batchCode = generateBatchCode();
    const totalCost = readyToInsert.length * defaultCostPrice;

    const { data: batch, error: batchErr } = await supabase
      .from("inventory_batches")
      .insert({
        batch_code: batchCode,
        supplier_name: supplierName || "Nhập xưởng / NCC",
        received_at: receivedAt,
        total_items: readyToInsert.length,
        total_cost: totalCost,
        note: batchNote,
        created_by: admin.userId,
        created_by_name: admin.profile.full_name,
        created_by_email: admin.email,
      })
      .select("*")
      .single();

    if (batchErr || !batch) {
      return NextResponse.json(
        { error: batchErr?.message || "Không thể tạo phiếu nhập kho." },
        { status: 400 }
      );
    }

    const initHistory = buildUidHistoryEntry({
      actor,
      action: `Nhập kho phiếu ${batchCode}`,
      fromStatus: null,
      toStatus: "in_stock",
      note: [
        supplierName ? `NCC: ${supplierName}` : null,
        hwMainboard ? `Main: ${hwMainboard}` : null,
        hwLens ? `Ống kính: ${hwLens}` : null,
        batchNote,
      ]
        .filter(Boolean)
        .join(" • ") || null,
    });

    const uidRowsPayload = readyToInsert.map((r) => ({
      ...r,
      batch_id: batch.id,
      stock_status: "in_stock",
      received_at: receivedAt,
      note: batchNote,
      history_json: [initHistory],
    }));

    const { data: insertedUids, error: insUidErr } = await supabase
      .from("inventory_uids")
      .insert(uidRowsPayload)
      .select("*");

    if (insUidErr) {
      return NextResponse.json({ error: insUidErr.message }, { status: 400 });
    }

    // Ghi sổ cái inventory_movements
    await supabase.from("inventory_movements").insert(
      readyToInsert.map((r) => ({
        movement_type: "inbound",
        tracking_mode: "uid",
        uid: r.uid,
        serial_sku: r.serial_sku,
        product_id: r.product_id,
        item_name: r.product_name,
        qty_delta: 1,
        unit_cost: r.cost_price,
        ref_batch_id: batch.id,
        actor_id: admin.userId,
        actor_name: admin.profile.full_name,
        actor_email: admin.email,
        note: `Nhập kho ${batchCode}${supplierName ? ` — NCC: ${supplierName}` : ""}`,
      }))
    );

    // Đồng bộ tồn khả dụng ra Website cho các sản phẩm có liên kết
    await syncProductStockToWeb(
      supabase,
      readyToInsert.map((r) => r.product_id)
    );

    return NextResponse.json({
      ok: true,
      batch,
      inserted_count: insertedUids?.length || readyToInsert.length,
      items: insertedUids || [],
      errors,
      message: `Đã lập phiếu nhập ${batchCode}: nhập thành công ${
        insertedUids?.length || readyToInsert.length
      } thiết bị UID vào kho!${
        errors.length > 0 ? ` (${errors.length} mã trùng/lỗi bị bỏ qua)` : ""
      }`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lập phiếu nhập kho." },
      { status: 500 }
    );
  }
}

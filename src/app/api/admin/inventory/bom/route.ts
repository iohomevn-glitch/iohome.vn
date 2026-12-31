import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ComponentRole, SkuBomLine } from "@/types/database";

const VALID_ROLES: ComponentRole[] = [
  "mainboard",
  "lens",
  "shell",
  "poe",
  "cable",
  "power",
  "box",
  "other",
];

function sanitizeBomLines(raw: unknown): SkuBomLine[] {
  if (!Array.isArray(raw)) return [];
  const map = new Map<string, SkuBomLine>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const sku_code = String(obj.sku_code || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "-");
    const item_name = String(obj.item_name || "").trim();
    const qty_per_unit = Number(obj.qty_per_unit) || 0;
    const rawRole = String(obj.component_role || "").trim().toLowerCase();
    const component_role = VALID_ROLES.includes(rawRole as ComponentRole)
      ? (rawRole as ComponentRole)
      : null;

    if (!sku_code || qty_per_unit <= 0) continue;
    map.set(sku_code, {
      sku_code,
      item_name: item_name || sku_code,
      qty_per_unit: Math.round(qty_per_unit * 100) / 100,
      component_role,
    });
  }
  return Array.from(map.values());
}

/**
 * Lưu BOM chuẩn cho 1 mã SKU Camera HOẶC import hàng loạt BOM từ Excel.
 */
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền cài đặt BOM linh kiện." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();
    const nowIso = new Date().toISOString();

    // Chế độ Import Excel nhiều mã SKU Camera cùng lúc
    if (body.mode === "import_excel") {
      const rawRows = Array.isArray(body.rows) ? body.rows : [];
      if (rawRows.length === 0) {
        return NextResponse.json(
          { error: "File Excel BOM không có dữ liệu." },
          { status: 400 }
        );
      }

      // Nạp kho linh kiện để tự điền tên & role nếu file Excel chỉ có mã SKU linh kiện
      const { data: stockRows } = await supabase
        .from("inventory_stock_skus")
        .select("sku_code, item_name, component_role")
        .limit(1000);
      const stockMap = new Map(
        (stockRows || []).map((r) => [String(r.sku_code).toUpperCase(), r])
      );

      const grouped = new Map<string, SkuBomLine[]>();
      const errors: string[] = [];

      rawRows.forEach((row: Record<string, unknown>, idx: number) => {
        const serialSku = String(row.serial_sku || "")
          .trim()
          .toUpperCase()
          .replace(/[-\s]/g, "");
        const compSku = String(row.sku_code || "")
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "-");
        const qty = Number(row.qty_per_unit) || 1;
        if (!serialSku || !compSku) {
          errors.push(`Dòng ${idx + 1}: Thiếu mã SKU Camera hoặc mã SKU linh kiện.`);
          return;
        }
        const stockMatch = stockMap.get(compSku);
        const rawRole = String(row.component_role || stockMatch?.component_role || "")
          .trim()
          .toLowerCase();
        const list = grouped.get(serialSku) || [];
        list.push({
          sku_code: compSku,
          item_name:
            String(row.item_name || "").trim() ||
            stockMatch?.item_name ||
            compSku,
          qty_per_unit: Math.max(0.01, qty),
          component_role: VALID_ROLES.includes(rawRole as ComponentRole)
            ? (rawRole as ComponentRole)
            : null,
        });
        grouped.set(serialSku, list);
      });

      const targetSkus = Array.from(grouped.keys());
      if (targetSkus.length === 0) {
        return NextResponse.json(
          { error: errors[0] || "Không có dòng BOM hợp lệ.", errors },
          { status: 400 }
        );
      }

      const updatedCatalogs = [];
      for (const sku of targetSkus) {
        const cleanLines = sanitizeBomLines(grouped.get(sku));
        const { data: upd, error: updErr } = await supabase
          .from("uid_sku_catalog")
          .update({ bom_items_json: cleanLines, updated_at: nowIso })
          .eq("serial_sku", sku)
          .select("*")
          .maybeSingle();

        if (updErr) {
          errors.push(`SKU ${sku}: ${updErr.message}`);
        } else if (!upd) {
          errors.push(
            `SKU ${sku} chưa tồn tại trong Danh mục SKU Tem — hãy tạo mã SKU tem trước rồi import BOM.`
          );
        } else {
          updatedCatalogs.push(upd);
        }
      }

      if (updatedCatalogs.length === 0) {
        return NextResponse.json(
          { error: errors[0] || "Không cập nhật được BOM nào.", errors },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        items: updatedCatalogs,
        errors,
        message: `Đã cập nhật BOM linh kiện cho ${updatedCatalogs.length} mã SKU Camera!${
          errors.length > 0 ? ` (${errors.length} dòng bị bỏ qua)` : ""
        }`,
      });
    }

    // Chế độ lưu BOM cho 1 mã SKU Camera
    const serialSku = String(body.serial_sku || "")
      .trim()
      .toUpperCase()
      .replace(/[-\s]/g, "");
    if (!serialSku) {
      return NextResponse.json(
        { error: "Vui lòng chọn mã SKU Camera." },
        { status: 400 }
      );
    }

    const cleanBom = sanitizeBomLines(body.bom_items);
    const { data: updated, error: updErr } = await supabase
      .from("uid_sku_catalog")
      .update({
        bom_items_json: cleanBom,
        updated_at: nowIso,
      })
      .eq("serial_sku", serialSku)
      .select("*")
      .single();

    if (updErr || !updated) {
      return NextResponse.json(
        { error: updErr?.message || "Không tìm thấy mã SKU Camera trong Danh mục." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      item: updated,
      message: `Đã lưu định mức BOM (${cleanBom.length} linh kiện) cho SKU ${serialSku}!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu BOM linh kiện." },
      { status: 500 }
    );
  }
}

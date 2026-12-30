import { NextResponse } from "next/server";
import { requireAdmin, requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeBrand } from "@/lib/warranty-cors";
import {
  normalizeDateYmd,
  sanitizeHardwareBatches,
} from "@/lib/hardware-specs";
import type { SkuHardwareBatch } from "@/types/database";

function isValidSerialSku(sku: string): boolean {
  // 12 digits (no vo) OR 12 digits + [A-Z] + 2 digits (with vo)
  return /^\d{12}([A-Z]\d{2})?$/.test(sku);
}

export async function GET() {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("uid_sku_catalog")
    .select(
      "*, product:products(id, sku, slug, name, images_json)"
    )
    .order("updated_at", { ascending: false })
    .limit(1000);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ items: data || [] });
}

interface RawCatalogPayload {
  serial_sku?: string;
  product_name?: string;
  description?: string | null;
  image_url?: string | null;
  warranty_months?: number | string;
  brand?: string;
  product_id?: string | null;
  web_sku?: string | null;
  default_mainboard?: string | null;
  default_lens?: string | null;
  default_shell_material?: string | null;
  hardware_batches_json?: SkuHardwareBatch[];
}

interface RawBatchImportRow {
  serial_sku?: string;
  label?: string | null;
  mfg_code?: string | null;
  from_date?: string | number | null;
  to_date?: string | number | null;
  mainboard?: string | null;
  lens?: string | null;
  shell_material?: string | null;
  note?: string | null;
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền quản lý Danh mục SKU Tem." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    // =========================================================================
    // MODE: IMPORT EXCEL GIAI ĐOẠN MAINBOARD / ỐNG KÍNH (NHIỀU ĐỢT CHO CÙNG 1 SKU)
    // =========================================================================
    if (body.mode === "import_batches") {
      const rawBatches: RawBatchImportRow[] = Array.isArray(body.batches)
        ? body.batches
        : [];
      const replaceExisting = Boolean(body.replace_existing);

      if (rawBatches.length === 0) {
        return NextResponse.json(
          { error: "File không có dòng giai đoạn nào để import." },
          { status: 400 }
        );
      }

      const grouped = new Map<string, SkuHardwareBatch[]>();
      const errors: string[] = [];

      rawBatches.forEach((row, idx) => {
        const serialSku = String(row.serial_sku || "")
          .trim()
          .toUpperCase()
          .replace(/[-\s]/g, "");
        if (!serialSku || !isValidSerialSku(serialSku)) {
          errors.push(
            `Dòng ${idx + 1}: serial_sku "${serialSku || "(trống)"}" không hợp lệ.`
          );
          return;
        }
        const from_date = normalizeDateYmd(row.from_date);
        const to_date = normalizeDateYmd(row.to_date);
        const mfg_code = String(row.mfg_code || "").trim().toUpperCase() || null;
        const mainboard = String(row.mainboard || "").trim() || null;
        const lens = String(row.lens || "").trim() || null;
        const shell_material = String(row.shell_material || "").trim() || null;
        const label = String(row.label || "").trim() || null;
        const note = String(row.note || "").trim() || null;

        if (!mfg_code && !from_date && !to_date) {
          errors.push(
            `Dòng ${idx + 1} (${serialSku}): Thiếu mốc thời gian (from_date / to_date / mfg_code).`
          );
          return;
        }
        if (!mainboard && !lens && !shell_material) {
          errors.push(
            `Dòng ${idx + 1} (${serialSku}): Cần nhập ít nhất Mainboard, Ống kính hoặc Chất liệu vỏ.`
          );
          return;
        }

        const list = grouped.get(serialSku) || [];
        list.push({
          id: `imp_${Date.now()}_${idx + 1}`,
          label,
          mfg_code,
          from_date,
          to_date,
          mainboard,
          lens,
          shell_material,
          note,
        });
        grouped.set(serialSku, list);
      });

      const targetSkus = Array.from(grouped.keys());
      if (targetSkus.length === 0) {
        return NextResponse.json(
          {
            error:
              errors[0] ||
              "Không có dòng giai đoạn hợp lệ nào. Kiểm tra lại cột serial_sku, from_date/to_date và mainboard.",
            errors,
          },
          { status: 400 }
        );
      }

      const { data: existingRows, error: fetchErr } = await supabase
        .from("uid_sku_catalog")
        .select("*")
        .in("serial_sku", targetSkus);

      if (fetchErr) {
        return NextResponse.json({ error: fetchErr.message }, { status: 400 });
      }

      const existingMap = new Map(
        (existingRows || []).map((r) => [String(r.serial_sku).toUpperCase(), r])
      );
      const updatedItems: unknown[] = [];
      let totalBatchesImported = 0;
      const nowIso = new Date().toISOString();

      for (const [sku, incomingBatches] of grouped.entries()) {
        const existing = existingMap.get(sku);
        if (!existing) {
          errors.push(
            `SKU ${sku} chưa có trong Danh mục SKU Tem — hãy thêm SKU này trước rồi import giai đoạn.`
          );
          continue;
        }

        const prevBatches: SkuHardwareBatch[] =
          !replaceExisting && Array.isArray(existing.hardware_batches_json)
            ? (existing.hardware_batches_json as SkuHardwareBatch[])
            : [];

        // Gộp thông minh: nếu trùng khóa (mfg_code + from_date + to_date) thì cập nhật đè dòng đó
        const mergedMap = new Map<string, SkuHardwareBatch>();
        const batchKey = (b: SkuHardwareBatch) =>
          `${(b.mfg_code || "").toUpperCase()}|${b.from_date || ""}|${b.to_date || ""}`;

        for (const b of prevBatches) mergedMap.set(batchKey(b), b);
        for (const b of incomingBatches) mergedMap.set(batchKey(b), b);

        const nextBatches = sanitizeHardwareBatches(Array.from(mergedMap.values()));

        const { data: upd, error: updErr } = await supabase
          .from("uid_sku_catalog")
          .update({
            hardware_batches_json: nextBatches,
            updated_at: nowIso,
          })
          .eq("serial_sku", sku)
          .select("*, product:products(id, sku, slug, name, images_json)")
          .single();

        if (updErr) {
          errors.push(`SKU ${sku}: ${updErr.message}`);
          continue;
        }
        if (upd) updatedItems.push(upd);
        totalBatchesImported += incomingBatches.length;
      }

      if (updatedItems.length === 0) {
        return NextResponse.json(
          {
            error:
              errors[0] || "Không cập nhật được giai đoạn nào (kiểm tra lại mã SKU đã có trong danh mục chưa).",
            errors,
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        count: totalBatchesImported,
        items: updatedItems,
        errors,
        message: `Đã nhập ${totalBatchesImported} giai đoạn phần cứng cho ${updatedItems.length} mã SKU!${
          errors.length > 0 ? ` (${errors.length} dòng bị bỏ qua)` : ""
        }`,
      });
    }

    const rawItems: RawCatalogPayload[] = Array.isArray(body.items)
      ? body.items
      : [body];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Không có dữ liệu nào để lưu." },
        { status: 400 }
      );
    }

    // Tải trước các SKU hiện có để tránh xóa mất thông số phần cứng & các đợt build khi upload Excel mẫu cũ
    const incomingSkus = Array.from(
      new Set(
        rawItems
          .map((r) =>
            String(r.serial_sku || "")
              .trim()
              .toUpperCase()
              .replace(/[-\s]/g, "")
          )
          .filter(Boolean)
      )
    );
    const existingCatalogMap = new Map<
      string,
      {
        default_mainboard: string | null;
        default_lens: string | null;
        default_shell_material: string | null;
        hardware_batches_json: SkuHardwareBatch[];
      }
    >();
    if (incomingSkus.length > 0) {
      const { data: exRows } = await supabase
        .from("uid_sku_catalog")
        .select(
          "serial_sku, default_mainboard, default_lens, default_shell_material, hardware_batches_json"
        )
        .in("serial_sku", incomingSkus);
      for (const r of exRows || []) {
        existingCatalogMap.set(String(r.serial_sku).toUpperCase(), {
          default_mainboard: r.default_mainboard || null,
          default_lens: r.default_lens || null,
          default_shell_material: r.default_shell_material || null,
          hardware_batches_json: Array.isArray(r.hardware_batches_json)
            ? (r.hardware_batches_json as SkuHardwareBatch[])
            : [],
        });
      }
    }

    // Tải trước map web_sku -> product_id nếu payload có dùng web_sku
    const webSkus = Array.from(
      new Set(
        rawItems
          .map((r) => String(r.web_sku || "").trim().toUpperCase())
          .filter(Boolean)
      )
    );
    const prodByWebSku = new Map<
      string,
      { id: string; name: string; warranty_months: number; image_url: string | null }
    >();
    if (webSkus.length > 0) {
      const { data: prods } = await supabase
        .from("products")
        .select("id, sku, name, warranty_months, images_json")
        .limit(1000);
      for (const p of prods || []) {
        const imgs = Array.isArray(p.images_json)
          ? (p.images_json as string[])
          : [];
        prodByWebSku.set(p.sku.trim().toUpperCase(), {
          id: p.id,
          name: p.name,
          warranty_months: Number(p.warranty_months) || 12,
          image_url: imgs[0] || null,
        });
      }
    }

    const errors: string[] = [];
    const rowsToUpsert: Record<string, unknown>[] = [];
    const seenSkus = new Set<string>();
    const nowIso = new Date().toISOString();

    rawItems.forEach((item, idx) => {
      const serialSku = String(item.serial_sku || "")
        .trim()
        .toUpperCase()
        .replace(/[-\s]/g, "");

      if (!serialSku || !isValidSerialSku(serialSku)) {
        errors.push(
          `Dòng ${idx + 1}: serial_sku "${serialSku || "(trống)"}" không hợp lệ (phải gồm 12 chữ số hoặc 12 số + mã vỏ [A-Z][00-99]).`
        );
        return;
      }

      if (seenSkus.has(serialSku)) return;
      seenSkus.add(serialSku);

      const webSkuKey = String(item.web_sku || "").trim().toUpperCase();
      const matchedWebProd = webSkuKey ? prodByWebSku.get(webSkuKey) : undefined;

      const productName =
        String(item.product_name || "").trim() || matchedWebProd?.name || "";
      if (!productName) {
        errors.push(
          `Dòng ${idx + 1} (${serialSku}): Thiếu tên sản phẩm (product_name).`
        );
        return;
      }

      const months = Math.max(
        1,
        Math.min(
          120,
          Number(item.warranty_months) || matchedWebProd?.warranty_months || 12
        )
      );

      const existingHw = existingCatalogMap.get(serialSku);

      rowsToUpsert.push({
        serial_sku: serialSku,
        product_name: productName,
        description:
          item.description !== undefined && item.description !== null
            ? String(item.description).trim() || null
            : null,
        image_url:
          item.image_url !== undefined && item.image_url !== null
            ? String(item.image_url).trim() || null
            : matchedWebProd?.image_url || null,
        warranty_months: months,
        brand: normalizeBrand(item.brand),
        product_id: item.product_id || matchedWebProd?.id || null,
        default_mainboard:
          item.default_mainboard !== undefined
            ? String(item.default_mainboard || "").trim() || null
            : existingHw?.default_mainboard ?? null,
        default_lens:
          item.default_lens !== undefined
            ? String(item.default_lens || "").trim() || null
            : existingHw?.default_lens ?? null,
        default_shell_material:
          item.default_shell_material !== undefined
            ? String(item.default_shell_material || "").trim() || null
            : existingHw?.default_shell_material ?? null,
        hardware_batches_json:
          item.hardware_batches_json !== undefined
            ? sanitizeHardwareBatches(item.hardware_batches_json)
            : existingHw?.hardware_batches_json ?? [],
        updated_at: nowIso,
      });
    });

    if (rowsToUpsert.length === 0) {
      return NextResponse.json(
        {
          error:
            errors[0] ||
            "Không có dòng dữ liệu hợp lệ nào (kiểm tra lại cột serial_sku và product_name).",
          errors,
        },
        { status: 400 }
      );
    }

    const { data: upserted, error: upsertErr } = await supabase
      .from("uid_sku_catalog")
      .upsert(rowsToUpsert, { onConflict: "serial_sku" })
      .select("*, product:products(id, sku, slug, name, images_json)");

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      count: upserted?.length || rowsToUpsert.length,
      items: upserted || [],
      errors,
      message: `Đã lưu ${upserted?.length || rowsToUpsert.length} mã SKU tem vào Danh mục thành công!${
        errors.length > 0 ? ` (${errors.length} dòng bị bỏ qua do sai định dạng)` : ""
      }`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu Danh mục SKU Tem." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền xóa mã SKU tem." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const serialSku = (searchParams.get("serial_sku") || "").trim().toUpperCase();
  if (!serialSku) {
    return NextResponse.json(
      { error: "Thiếu tham số serial_sku." },
      { status: 400 }
    );
  }

  const supabase = createSupabaseAdminClient();
  const { error } = await supabase
    .from("uid_sku_catalog")
    .delete()
    .eq("serial_sku", serialSku);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, serial_sku: serialSku });
}

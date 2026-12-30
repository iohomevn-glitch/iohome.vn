import { NextResponse } from "next/server";
import { requireAdmin, requireStaff } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeBrand } from "@/lib/warranty-cors";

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
    const rawItems: RawCatalogPayload[] = Array.isArray(body.items)
      ? body.items
      : [body];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Không có dữ liệu nào để lưu." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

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

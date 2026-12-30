import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseIohomePoPdf } from "@/lib/po-pdf-parser";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10MB

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền tải và đọc file PDF PO." },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Vui lòng chọn file PDF PO cần đọc." },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Chỉ hỗ trợ định dạng file .pdf." },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: "File PDF quá lớn (tối đa 10MB)." },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = await parseIohomePoPdf(bytes);

    const supabase = createSupabaseAdminClient();

    // Khớp SKU với bảng products (nếu có) và kiểm tra xem mã PO đã tồn tại trong orders chưa
    const skus = Array.from(
      new Set(parsed.items.map((it) => it.sku).filter(Boolean))
    );

    const [productsRes, existingOrderRes] = await Promise.all([
      skus.length > 0
        ? supabase.from("products").select("id, sku, name").in("sku", skus)
        : Promise.resolve({ data: [] as { id: string; sku: string; name: string }[] }),
      parsed.order_code
        ? supabase
            .from("orders")
            .select(
              "id, order_code, total_amount, customer_name, phone, address_detail, status, created_at, items:order_items(id, product_name, quantity, unit_price)"
            )
            .ilike("order_code", parsed.order_code)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const prodBySku = new Map<string, string>();
    for (const p of productsRes.data || []) {
      if (p.sku) prodBySku.set(p.sku.toUpperCase(), p.id);
    }

    const enrichedItems = parsed.items.map((it) => ({
      ...it,
      matched_product_id: it.sku ? prodBySku.get(it.sku.toUpperCase()) || "" : "",
    }));

    return NextResponse.json({
      ok: true,
      parsed: {
        ...parsed,
        items: enrichedItems,
      },
      existing_order: existingOrderRes.data || null,
    });
  } catch (err) {
    console.error("[POST /api/admin/orders/parse-pdf]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Không đọc được nội dung file PDF PO.",
      },
      { status: 400 }
    );
  }
}

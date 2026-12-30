import crypto from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addMonthsToDate } from "@/lib/warranty";
import { canonicalizeUid, isValidSecretKeyHex, stripUidDashes } from "@/lib/uid-cipher";
import type { DeviceWarranty, WarrantyBrand } from "@/types/database";

export interface WarrantyCipherSettings {
  secretKeyHex: string;
  autoActivateDays: number;
}

export interface ResolvedSkuCatalogInfo {
  serial_sku: string;
  product_name: string;
  description: string | null;
  image_url: string | null;
  warranty_months: number;
  brand: WarrantyBrand;
  product_id: string | null;
  product_slug: string | null;
}

export async function getWarrantyCipherSettings(): Promise<WarrantyCipherSettings> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("settings")
    .select("uid_secret_key_hex, uid_auto_activate_days")
    .eq("id", 1)
    .single();

  const rawKey = (data?.uid_secret_key_hex || "").trim();
  const days = Math.max(1, Math.min(90, Number(data?.uid_auto_activate_days) || 7));

  return {
    secretKeyHex: isValidSecretKeyHex(rawKey) ? rawKey : "",
    autoActivateDays: days,
  };
}

export async function resolveCatalogBySerialSku(
  serialSku: string | null | undefined
): Promise<ResolvedSkuCatalogInfo | null> {
  const cleanSku = (serialSku || "").trim().toUpperCase();
  if (!cleanSku) return null;

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("uid_sku_catalog")
    .select(
      "serial_sku, product_name, description, image_url, warranty_months, brand, product_id, product:products(id, slug, name, description, images_json, warranty_months)"
    )
    .eq("serial_sku", cleanSku)
    .maybeSingle();

  if (!data) return null;

  const prod = Array.isArray(data.product) ? data.product[0] : data.product;
  const prodImages = Array.isArray(prod?.images_json)
    ? (prod.images_json as string[])
    : [];

  return {
    serial_sku: data.serial_sku,
    product_name: data.product_name || prod?.name || "Thiết bị Smarthome IOHOME",
    description: data.description || prod?.description || null,
    image_url: data.image_url || prodImages[0] || null,
    warranty_months:
      Number(data.warranty_months) || Number(prod?.warranty_months) || 12,
    brand: (data.brand as WarrantyBrand) || "iohome",
    product_id: data.product_id || null,
    product_slug: prod?.slug || null,
  };
}

export interface EnrichedProductDisplay {
  brand: WarrantyBrand;
  product_description: string | null;
  product_image_url: string | null;
  product_slug: string | null;
}

/**
 * Batch-resolve ảnh, mô tả ngắn, slug sản phẩm & brand cho danh sách bảo hành
 * (không gây N+1 query; ưu tiên: catalog -> products -> snapshot trên device_warranties)
 */
export async function resolveWarrantyProductsMap(
  warranties: DeviceWarranty[]
): Promise<Map<string, EnrichedProductDisplay>> {
  const result = new Map<string, EnrichedProductDisplay>();
  if (warranties.length === 0) return result;

  const supabase = createSupabaseAdminClient();

  const serialSkus = Array.from(
    new Set(
      warranties
        .map((w) => (w.serial_sku || "").trim().toUpperCase())
        .filter(Boolean)
    )
  );
  const productIds = Array.from(
    new Set(warranties.map((w) => w.product_id).filter(Boolean) as string[])
  );

  const [catRes, prodRes] = await Promise.all([
    serialSkus.length > 0
      ? supabase
          .from("uid_sku_catalog")
          .select("serial_sku, description, image_url, brand, product_id")
          .in("serial_sku", serialSkus)
      : Promise.resolve({ data: [] }),
    productIds.length > 0
      ? supabase
          .from("products")
          .select("id, slug, description, images_json")
          .in("id", productIds)
      : Promise.resolve({ data: [] }),
  ]);

  const catalogBySku = new Map<
    string,
    {
      description: string | null;
      image_url: string | null;
      brand: WarrantyBrand;
      product_id: string | null;
    }
  >();
  const extraProductIds: string[] = [];
  for (const c of catRes.data || []) {
    catalogBySku.set(c.serial_sku.toUpperCase(), {
      description: c.description,
      image_url: c.image_url,
      brand: (c.brand as WarrantyBrand) || "iohome",
      product_id: c.product_id,
    });
    if (c.product_id && !productIds.includes(c.product_id)) {
      extraProductIds.push(c.product_id);
    }
  }

  const prodById = new Map<
    string,
    { slug: string; description: string | null; image_url: string | null }
  >();
  for (const p of prodRes.data || []) {
    const imgs = Array.isArray(p.images_json) ? (p.images_json as string[]) : [];
    prodById.set(p.id, {
      slug: p.slug,
      description: p.description || null,
      image_url: imgs[0] || null,
    });
  }

  if (extraProductIds.length > 0) {
    const { data: extraProds } = await supabase
      .from("products")
      .select("id, slug, description, images_json")
      .in("id", extraProductIds);
    for (const p of extraProds || []) {
      const imgs = Array.isArray(p.images_json)
        ? (p.images_json as string[])
        : [];
      prodById.set(p.id, {
        slug: p.slug,
        description: p.description || null,
        image_url: imgs[0] || null,
      });
    }
  }

  for (const w of warranties) {
    const cat = w.serial_sku
      ? catalogBySku.get(w.serial_sku.toUpperCase())
      : undefined;
    const pid = w.product_id || cat?.product_id || null;
    const prod = pid ? prodById.get(pid) : undefined;

    const rawDesc =
      cat?.description || w.product_description || prod?.description || null;
    // Làm gọn mô tả HTML/dài thành text sạch tối đa 320 ký tự cho thẻ tra cứu
    const cleanDesc = rawDesc
      ? rawDesc
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 320)
      : null;

    result.set(w.id, {
      brand: (w.brand || cat?.brand || "iohome") as WarrantyBrand,
      product_description: cleanDesc,
      product_image_url:
        cat?.image_url || w.product_image_url || prod?.image_url || null,
      product_slug: prod?.slug || null,
    });
  }

  return result;
}

/**
 * Tự động kích hoạt tất cả thiết bị đang ở trạng thái 'pending' đã quá hạn auto_activate_at (mặc định 7 ngày).
 */
export async function autoActivateDueWarranties(
  uidFilter?: string
): Promise<{ activatedCount: number; activatedUids: string[] }> {
  const supabase = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  let query = supabase
    .from("device_warranties")
    .select("id, uid, warranty_months, auto_activate_at, note")
    .eq("status", "pending")
    .not("auto_activate_at", "is", null)
    .lte("auto_activate_at", nowIso)
    .limit(200);

  if (uidFilter) {
    const canon = canonicalizeUid(uidFilter);
    const raw = stripUidDashes(uidFilter);
    query = query.or(`uid.ilike.${canon},uid.ilike.${raw}`);
  }

  const { data: dueRows } = await query;
  if (!dueRows || dueRows.length === 0) {
    return { activatedCount: 0, activatedUids: [] };
  }

  const activatedUids: string[] = [];
  for (const row of dueRows) {
    const startAt = row.auto_activate_at
      ? new Date(row.auto_activate_at)
      : new Date();
    const months = Math.max(1, Number(row.warranty_months) || 12);
    const expiresAt = addMonthsToDate(startAt, months).toISOString();
    const autoNote = "Hệ thống tự động kích hoạt bảo hành sau thời hạn chờ 7 ngày.";
    const mergedNote = row.note ? `${row.note} | ${autoNote}` : autoNote;

    const { error } = await supabase
      .from("device_warranties")
      .update({
        status: "active",
        activated_at: startAt.toISOString(),
        expires_at: expiresAt,
        activation_source: "auto_7d",
        note: mergedNote,
      })
      .eq("id", row.id)
      .eq("status", "pending");

    if (!error) {
      activatedUids.push(row.uid);
    }
  }

  return {
    activatedCount: activatedUids.length,
    activatedUids,
  };
}

export async function findWarrantyByUidFlexible(
  rawUid: string
): Promise<DeviceWarranty | null> {
  const supabase = createSupabaseAdminClient();
  const canon = canonicalizeUid(rawUid);
  const raw = stripUidDashes(rawUid);
  const { data } = await supabase
    .from("device_warranties")
    .select("*")
    .or(`uid.ilike.${canon},uid.ilike.${raw}`)
    .limit(1)
    .maybeSingle();

  return (data as DeviceWarranty | null) || null;
}

export function generateOtp6(): string {
  const num = crypto.randomInt(0, 1_000_000);
  return String(num).padStart(6, "0");
}

export function hashWarrantyOtp(
  uidCanonical: string,
  emailLower: string,
  otp: string
): string {
  const pepper =
    process.env.SUPABASE_SERVICE_ROLE_KEY || "iohome-otp-fallback-pepper";
  return crypto
    .createHash("sha256")
    .update(`${uidCanonical}|${emailLower}|${otp}|${pepper}`)
    .digest("hex");
}

export function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

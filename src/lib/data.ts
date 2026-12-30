import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import type {
  Banner,
  Category,
  CategoryNode,
  Post,
  Product,
  ProductWithDetails,
  PublicSettings,
  Review,
  Voucher,
} from "@/types/database";

export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  id: 1,
  hotline: "03.88.99.77.86",
  zalo_url: "https://zalo.me/0788997738",
  address: "54 Đường số 9, Khu phố 6, P. Hiệp Bình Chánh, TP. Thủ Đức, TP. Hồ Chí Minh",
  flat_shipping_fee: 30000,
  freeship_threshold: 1000000,
  flash_sale_end_at: null,
  bank_bin: "970422",
  bank_account: "0909686899",
  bank_owner: "CONG TY TNHH GIAI PHAP IOHOME",
  company_legal_name: "",
  company_tax_code: "",
  company_bank_bin: "970422",
  company_bank_account: "",
  company_bank_owner: "",
  shipping_carrier_default: "manual",
  updated_at: new Date().toISOString(),
};

export async function getPublicSettings(): Promise<PublicSettings> {
  if (!isSupabaseConfigured()) return DEFAULT_PUBLIC_SETTINGS;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("public_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (error || !data) return DEFAULT_PUBLIC_SETTINGS;
    return {
      ...DEFAULT_PUBLIC_SETTINGS,
      ...data,
      flat_shipping_fee: Number(data.flat_shipping_fee || 0),
      freeship_threshold: Number(data.freeship_threshold || 0),
    };
  } catch {
    return DEFAULT_PUBLIC_SETTINGS;
  }
}

export async function getCategoryTree(): Promise<{
  flat: Category[];
  tree: CategoryNode[];
}> {
  if (!isSupabaseConfigured()) return { flat: [], tree: [] };
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("categories")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    const flat = (data || []) as Category[];
    const parents = flat.filter((c) => !c.parent_id);
    const tree: CategoryNode[] = parents.map((parent) => ({
      ...parent,
      children: flat.filter((c) => c.parent_id === parent.id),
    }));

    return { flat, tree };
  } catch {
    return { flat: [], tree: [] };
  }
}

export async function getActiveBanners(): Promise<Banner[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("banners")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    return (data || []) as Banner[];
  } catch {
    return [];
  }
}

export async function getActiveVouchers(onlyShowOnProduct = false): Promise<Voucher[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createSupabaseServerClient();
    let q = supabase
      .from("vouchers")
      .select("*")
      .eq("is_active", true)
      .order("min_order", { ascending: true });
    if (onlyShowOnProduct) {
      q = q.eq("show_on_product", true);
    }
    const { data } = await q;
    const now = Date.now();
    return ((data || []) as Voucher[]).filter((v) => {
      if (v.expires_at && new Date(v.expires_at).getTime() <= now) return false;
      if (v.max_uses !== null && v.used_count >= v.max_uses) return false;
      return true;
    });
  } catch {
    return [];
  }
}

export async function getHomeData() {
  if (!isSupabaseConfigured()) {
    return {
      banners: [] as Banner[],
      flashSale: [] as Product[],
      bestsellers: [] as Product[],
      newest: [] as Product[],
      posts: [] as Post[],
    };
  }
  try {
    const supabase = await createSupabaseServerClient();
    const [bannersRes, flashRes, bestRes, newRes, postsRes] = await Promise.all([
      supabase
        .from("banners")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .eq("is_flash_sale", true)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .eq("is_bestseller", true)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .eq("is_new", true)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("posts")
        .select("*")
        .eq("type", "blog")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(4),
    ]);

    return {
      banners: (bannersRes.data || []) as Banner[],
      flashSale: (flashRes.data || []) as Product[],
      bestsellers: (bestRes.data || []) as Product[],
      newest: (newRes.data || []) as Product[],
      posts: (postsRes.data || []) as Post[],
    };
  } catch {
    return {
      banners: [] as Banner[],
      flashSale: [] as Product[],
      bestsellers: [] as Product[],
      newest: [] as Product[],
      posts: [] as Post[],
    };
  }
}

export async function getProductBySlug(slug: string): Promise<{
  product: ProductWithDetails | null;
  reviews: Review[];
  vouchers: Voucher[];
  related: Product[];
}> {
  if (!isSupabaseConfigured()) {
    return { product: null, reviews: [], vouchers: [], related: [] };
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data: prod } = await supabase
      .from("products")
      .select("*, category:categories(*)")
      .eq("slug", slug)
      .eq("is_active", true)
      .single();

    if (!prod) {
      return { product: null, reviews: [], vouchers: [], related: [] };
    }

    const [variantsRes, addonsRes, reviewsRes, vouchers, relatedRes] =
      await Promise.all([
        supabase
          .from("product_variants")
          .select("*")
          .eq("product_id", prod.id)
          .order("price", { ascending: true }),
        supabase
          .from("product_addons")
          .select("*, addon_product:products!product_addons_addon_product_id_fkey(*)")
          .eq("main_product_id", prod.id)
          .eq("is_active", true),
        supabase
          .from("reviews")
          .select("*")
          .eq("product_id", prod.id)
          .eq("is_approved", true)
          .order("created_at", { ascending: false }),
        getActiveVouchers(true),
        supabase
          .from("products")
          .select("*")
          .eq("is_active", true)
          .neq("id", prod.id)
          .limit(4),
      ]);

    const product: ProductWithDetails = {
      ...(prod as Product),
      category: (prod.category as Category | null) || null,
      variants: (variantsRes.data || []).map((v) => ({
        ...v,
        price: Number(v.price),
        original_price: v.original_price ? Number(v.original_price) : null,
      })),
      addons: (addonsRes.data || []).map((a) => ({
        ...a,
        addon_price: Number(a.addon_price),
      })),
    };

    return {
      product,
      reviews: (reviewsRes.data || []) as Review[],
      vouchers,
      related: (relatedRes.data || []) as Product[],
    };
  } catch {
    return { product: null, reviews: [], vouchers: [], related: [] };
  }
}

export async function getPublishedPosts(type: "blog" | "policy"): Promise<Post[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("posts")
      .select("*")
      .eq("type", type)
      .eq("is_published", true)
      .order("created_at", { ascending: false });
    return (data || []) as Post[];
  } catch {
    return [];
  }
}

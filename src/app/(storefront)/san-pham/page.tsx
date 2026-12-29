import React from "react";
import type { Metadata } from "next";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import { getCategoryTree } from "@/lib/data";
import type { Product } from "@/types/database";
import { ProductCatalogClient } from "@/components/storefront/ProductCatalogClient";

export const metadata: Metadata = {
  title: "Sản phẩm Nhà Thông Minh Tuya",
  description:
    "Tìm kiếm và lọc công tắc Wi-Fi/Zigbee, khóa cửa vân tay, camera AI VISION, đèn & quạt trần thông minh, CB đo điện chính hãng IOHOME.VN.",
};

export const dynamic = "force-dynamic";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pick = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string) : "";

  const [{ flat, tree }, products] = await Promise.all([
    getCategoryTree(),
    (async (): Promise<Product[]> => {
      if (!isSupabaseConfigured()) return [];
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      return (data || []) as Product[];
    })(),
  ]);

  return (
    <ProductCatalogClient
      products={products}
      categoriesTree={tree}
      categoriesFlat={flat}
      initial={{
        q: pick("q"),
        categorySlug: pick("danh-muc"),
        tag: pick("tag"),
        sale: pick("sale") === "1",
        freeship: pick("freeship") === "1",
        noHub: pick("no-hub") === "1",
        priceRange: pick("gia"),
        brand: pick("thuong-hieu"),
        connection: pick("ket-noi"),
        sort: pick("sort") || "newest",
      }}
    />
  );
}

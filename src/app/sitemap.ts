import type { MetadataRoute } from "next";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://iohome.vn").replace(
    /\/+$/,
    ""
  );

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/san-pham",
    "/khuyen-mai",
    "/tra-cuu",
    "/tron-goi-lap-dat",
    "/gioi-thieu",
    "/blog",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.8,
  }));

  if (!isSupabaseConfigured()) return staticRoutes;

  try {
    const supabase = await createSupabaseServerClient();
    const [productsRes, postsRes, categoriesRes] = await Promise.all([
      supabase.from("products").select("slug, created_at").eq("is_active", true),
      supabase.from("posts").select("slug, type, created_at").eq("is_published", true),
      supabase.from("categories").select("slug, created_at").eq("is_active", true),
    ]);

    const productUrls: MetadataRoute.Sitemap = (productsRes.data || []).map((p) => ({
      url: `${baseUrl}/san-pham/${p.slug}`,
      lastModified: new Date(p.created_at),
      changeFrequency: "weekly",
      priority: 0.9,
    }));

    const postUrls: MetadataRoute.Sitemap = (postsRes.data || []).map((p) => ({
      url: `${baseUrl}/${p.type === "policy" ? "chinh-sach" : "blog"}/${p.slug}`,
      lastModified: new Date(p.created_at),
      changeFrequency: "monthly",
      priority: 0.7,
    }));

    const catUrls: MetadataRoute.Sitemap = (categoriesRes.data || []).map((c) => ({
      url: `${baseUrl}/san-pham?danh-muc=${c.slug}`,
      lastModified: new Date(c.created_at),
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    return [...staticRoutes, ...productUrls, ...postUrls, ...catUrls];
  } catch {
    return staticRoutes;
  }
}

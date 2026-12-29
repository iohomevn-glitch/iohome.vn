import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://iohome.vn").replace(
    /\/+$/,
    ""
  );
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/phieu/", "/phieu-thu/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

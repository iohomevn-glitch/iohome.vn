import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import type { WarrantyBrand } from "@/types/database";

export interface BrandMeta {
  code: WarrantyBrand;
  name: string;
  tagline: string;
  siteUrl: string;
  accentHex: string;
}

const BRAND_META_MAP: Record<WarrantyBrand, BrandMeta> = {
  iohome: {
    code: "iohome",
    name: "IOHOME.VN",
    tagline: "Nhà Thông Minh Tuya Chính Hãng",
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://iohome.vn",
    accentHex: "#1d4ed8",
  },
  aivision: {
    code: "aivision",
    name: "AI VISION",
    tagline: "Camera An Ninh AI Thông Minh",
    siteUrl: "https://aivision.io.vn",
    accentHex: "#0284c7",
  },
  sefort: {
    code: "sefort",
    name: "SEFORT",
    tagline: "Khóa Cửa Thông Minh Cao Cấp",
    siteUrl: "https://sefort.io.vn",
    accentHex: "#0f172a",
  },
};

export function normalizeBrand(input: string | null | undefined): WarrantyBrand {
  const clean = (input || "").trim().toLowerCase();
  if (clean === "aivision" || clean === "ai-vision") return "aivision";
  if (clean === "sefort") return "sefort";
  return "iohome";
}

export function getBrandMeta(input: string | null | undefined): BrandMeta {
  return BRAND_META_MAP[normalizeBrand(input)];
}

const DEFAULT_ALLOWED_ORIGINS = [
  "https://iohome.vn",
  "https://www.iohome.vn",
  "https://iohome-vn.vercel.app",
  "https://aivision.io.vn",
  "https://www.aivision.io.vn",
  "https://sefort.io.vn",
  "https://www.sefort.io.vn",
];

function parseOriginList(raw: string | null | undefined): string[] {
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  const list = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);
  return list.length > 0 ? list : DEFAULT_ALLOWED_ORIGINS;
}

export async function getCorsHeaders(
  request: Request
): Promise<Record<string, string>> {
  const origin = (request.headers.get("origin") || "").trim();
  if (!origin) return {};

  const normalizedOrigin = origin.replace(/\/+$/, "").toLowerCase();

  // Cho phép localhost trong môi trường dev để test cross-origin với ai-vision / sefort local
  const isLocalOrigin =
    normalizedOrigin.startsWith("http://localhost:") ||
    normalizedOrigin.startsWith("http://127.0.0.1:");

  let allowed = DEFAULT_ALLOWED_ORIGINS;
  if (isSupabaseConfigured()) {
    try {
      const supabase = createSupabaseAdminClient();
      const { data } = await supabase
        .from("settings")
        .select("cors_allowed_origins")
        .eq("id", 1)
        .single();
      if (data?.cors_allowed_origins) {
        allowed = parseOriginList(data.cors_allowed_origins);
      }
    } catch {
      // Fallback default whitelist
    }
  }

  if (allowed.includes(normalizedOrigin) || isLocalOrigin) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
  }

  return { Vary: "Origin" };
}

export async function jsonWithCors(
  request: Request,
  body: unknown,
  init?: ResponseInit
): Promise<NextResponse> {
  const corsHeaders = await getCorsHeaders(request);
  const res = NextResponse.json(body, init);
  Object.entries(corsHeaders).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

export async function optionsWithCors(request: Request): Promise<NextResponse> {
  const corsHeaders = await getCorsHeaders(request);
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

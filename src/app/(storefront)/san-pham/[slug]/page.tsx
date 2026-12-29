import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProductBySlug, getPublicSettings } from "@/lib/data";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { product } = await getProductBySlug(slug);
  if (!product) return { title: "Không tìm thấy sản phẩm" };
  return {
    title: product.name,
    description:
      product.description?.slice(0, 160) ||
      `${product.name} chính hãng tại IOHOME.VN - Bảo hành điện tử UID ${product.warranty_months} tháng.`,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ product, reviews, vouchers, related }, settings] = await Promise.all([
    getProductBySlug(slug),
    getPublicSettings(),
  ]);

  if (!product) notFound();

  return (
    <ProductDetailClient
      product={product}
      reviews={reviews}
      vouchers={vouchers}
      related={related}
      settings={settings}
    />
  );
}

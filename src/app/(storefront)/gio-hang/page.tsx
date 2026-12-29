import React from "react";
import type { Metadata } from "next";
import { getActiveVouchers, getPublicSettings } from "@/lib/data";
import { CartPageClient } from "@/components/storefront/CartPageClient";

export const metadata: Metadata = {
  title: "Giỏ hàng",
};

export const dynamic = "force-dynamic";

export default async function CartPage() {
  const [vouchers, settings] = await Promise.all([
    getActiveVouchers(false),
    getPublicSettings(),
  ]);
  return <CartPageClient vouchers={vouchers} settings={settings} />;
}

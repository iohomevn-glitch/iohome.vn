import React from "react";
import type { Metadata } from "next";
import { getActiveVouchers, getPublicSettings } from "@/lib/data";
import { CheckoutPageClient } from "@/components/storefront/CheckoutPageClient";

export const metadata: Metadata = {
  title: "Đặt hàng nhanh",
};

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const [vouchers, settings] = await Promise.all([
    getActiveVouchers(false),
    getPublicSettings(),
  ]);
  return <CheckoutPageClient vouchers={vouchers} settings={settings} />;
}

import React from "react";
import type { Metadata } from "next";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { getPublicSettings } from "@/lib/data";
import { ExpiredLinkCard } from "@/components/public-docs/ExpiredLinkCard";
import {
  PublicReceiptView,
  type PublicReceiptData,
} from "@/components/public-docs/PublicReceiptView";

export const metadata: Metadata = {
  title: "Phiếu thu điện tử | IOHOME.VN",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PublicReceiptPage({
  params,
}: {
  params: Promise<{ tokenSlug: string }>;
}) {
  const { tokenSlug } = await params;
  const settings = await getPublicSettings();

  if (!isSupabaseConfigured()) {
    return <ExpiredLinkCard settings={settings} title="Không tìm thấy phiếu thu" />;
  }

  const lastDash = tokenSlug.lastIndexOf("-");
  if (lastDash <= 0) {
    return <ExpiredLinkCard settings={settings} title="Liên kết không hợp lệ" />;
  }

  const receiptCode = decodeURIComponent(tokenSlug.slice(0, lastDash));
  const publicToken = decodeURIComponent(tokenSlug.slice(lastDash + 1));

  const supabase = createSupabaseAdminClient();
  const { data: receipt } = await supabase
    .from("receipts")
    .select(
      "receipt_code, customer_name, phone, address, items_json, total_amount, payment_method, account_type, buyer_company_name, buyer_tax_code, buyer_invoice_email, status, paid_at, void_at, void_note, note, link_expires_at, created_at"
    )
    .eq("receipt_code", receiptCode)
    .eq("public_token", publicToken)
    .maybeSingle();

  if (!receipt) {
    return (
      <ExpiredLinkCard
        settings={settings}
        title="Liên kết phiếu thu không tồn tại hoặc đã hết hạn"
      />
    );
  }

  const isExpired = new Date(receipt.link_expires_at).getTime() <= Date.now();
  if (isExpired) {
    return <ExpiredLinkCard settings={settings} />;
  }

  return (
    <PublicReceiptView
      receipt={{
        ...(receipt as PublicReceiptData),
        total_amount: Number(receipt.total_amount || 0),
      }}
      settings={settings}
    />
  );
}

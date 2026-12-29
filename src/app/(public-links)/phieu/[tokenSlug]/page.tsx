import React from "react";
import type { Metadata } from "next";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { getPublicSettings } from "@/lib/data";
import { ExpiredLinkCard } from "@/components/public-docs/ExpiredLinkCard";
import {
  PublicTicketView,
  type PublicTicketData,
} from "@/components/public-docs/PublicTicketView";

export const metadata: Metadata = {
  title: "Phiếu dịch vụ kỹ thuật | IOHOME.VN",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PublicTicketPage({
  params,
}: {
  params: Promise<{ tokenSlug: string }>;
}) {
  const { tokenSlug } = await params;
  const settings = await getPublicSettings();

  if (!isSupabaseConfigured()) {
    return <ExpiredLinkCard settings={settings} title="Không tìm thấy phiếu dịch vụ" />;
  }

  const lastDash = tokenSlug.lastIndexOf("-");
  if (lastDash <= 0) {
    return <ExpiredLinkCard settings={settings} title="Liên kết không hợp lệ" />;
  }

  const ticketCode = decodeURIComponent(tokenSlug.slice(0, lastDash));
  const publicToken = decodeURIComponent(tokenSlug.slice(lastDash + 1));

  const supabase = createSupabaseAdminClient();
  // TUYỆT ĐỐI không select internal_note ra trang công khai
  const { data: ticket } = await supabase
    .from("service_tickets")
    .select(
      "ticket_code, type, uids_json, customer_name, phone, address, issue_description, resolution_note, technician_name, technician_phone, scheduled_at, completed_at, fee_amount, status, before_images_json, after_images_json, link_expires_at, created_at"
    )
    .eq("ticket_code", ticketCode)
    .eq("public_token", publicToken)
    .maybeSingle();

  if (!ticket) {
    return (
      <ExpiredLinkCard
        settings={settings}
        title="Liên kết phiếu dịch vụ không tồn tại hoặc đã hết hạn"
      />
    );
  }

  const isExpired = new Date(ticket.link_expires_at).getTime() <= Date.now();
  if (isExpired) {
    return <ExpiredLinkCard settings={settings} />;
  }

  return (
    <PublicTicketView
      ticket={{
        ...(ticket as PublicTicketData),
        fee_amount: Number(ticket.fee_amount || 0),
      }}
      settings={settings}
    />
  );
}

import React from "react";
import type { Metadata } from "next";
import { LookupPageClient } from "@/components/lookup/LookupPageClient";

export const metadata: Metadata = {
  title: "Tra cứu Bảo hành UID & Đơn hàng",
  description:
    "Kiểm tra thời hạn bảo hành còn lại theo mã UID, lịch sử lắp đặt/sửa chữa kèm ảnh trước sau và gửi yêu cầu bảo hành IOHOME.VN.",
};

export const dynamic = "force-dynamic";

export default async function LookupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const uidParam = typeof sp.uid === "string" ? sp.uid : "";
  const qParam = typeof sp.q === "string" ? sp.q : "";
  const rawTab = typeof sp.tab === "string" ? sp.tab : "";
  const tabParam: "warranty" | "activate" | "order" =
    rawTab === "order"
      ? "order"
      : rawTab === "activate"
      ? "activate"
      : "warranty";

  return (
    <LookupPageClient
      initialTab={rawTab === "activate" ? "activate" : uidParam ? "warranty" : tabParam}
      initialQuery={uidParam || qParam}
    />
  );
}

import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Order, Product } from "@/types/database";
import {
  OrdersManager,
  type OrderReceiptLite,
  type WarrantyPoBatch,
} from "@/components/admin/OrdersManager";

export const dynamic = "force-dynamic";

const PO_CODE_REGEX = /^(PO|DH|SO|HD)[-_A-Z0-9]{2,}$/i;

export default async function AdminOrdersPage() {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const [ordersRes, productsRes, warrantiesRes, receiptsRes] = await Promise.all([
    supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .order("created_at", { ascending: false })
      .limit(150),
    supabase
      .from("products")
      .select("id, sku, name, base_price, sale_price")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("device_warranties")
      .select(
        "id, uid, product_name, brand, customer_name, phone, address, sold_at, created_at, status, note"
      )
      .neq("status", "void")
      .not("note", "is", null)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("receipts")
      .select(
        "id, receipt_code, order_id, total_amount, payment_method, account_type, buyer_company_name, buyer_tax_code, buyer_invoice_email, status, paid_at, note, public_token, created_at"
      )
      .not("order_id", "is", null)
      .neq("status", "void")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  // Gom nhóm các lô PO đã nhập qua Bảo hành UID (Mass Upload / Quét lẻ)
  const batchMap = new Map<string, WarrantyPoBatch>();
  for (const row of warrantiesRes.data || []) {
    const rawNote = String(row.note || "").trim();
    if (!rawNote) continue;
    const firstPart = rawNote.split(" | ")[0].trim();
    if (!PO_CODE_REGEX.test(firstPart)) continue;
    const poCode = firstPart.toUpperCase();

    let grp = batchMap.get(poCode);
    if (!grp) {
      grp = {
        po_code: poCode,
        customer_name: row.customer_name || "",
        phone: row.phone || "",
        address: row.address || "",
        sold_at: row.sold_at || row.created_at,
        devices: [],
      };
      batchMap.set(poCode, grp);
    }
    if (!grp.phone && row.phone) grp.phone = row.phone;
    if (!grp.address && row.address) grp.address = row.address;
    if (
      (!grp.customer_name || grp.customer_name === "Chờ khách kích hoạt") &&
      row.customer_name
    ) {
      grp.customer_name = row.customer_name;
    }
    grp.devices.push({
      id: row.id,
      uid: row.uid,
      product_name: row.product_name,
      brand: row.brand || "iohome",
      status: row.status,
    });
  }

  return (
    <OrdersManager
      initialOrders={(ordersRes.data || []) as Order[]}
      initialOrderReceipts={(receiptsRes.data || []) as OrderReceiptLite[]}
      warrantyPoBatches={Array.from(batchMap.values())}
      products={
        (productsRes.data || []) as Pick<
          Product,
          "id" | "sku" | "name" | "base_price" | "sale_price"
        >[]
      }
      adminId={admin.userId}
    />
  );
}

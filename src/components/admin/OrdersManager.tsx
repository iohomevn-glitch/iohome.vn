"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileUp,
  Layers,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  Save,
  Search,
  Send,
  Truck,
  X,
} from "lucide-react";
import type { Order, OrderStatus, Product } from "@/types/database";
import { QrUidScanner } from "@/components/shared/QrUidScanner";
import {
  OrderLineRowsEditor,
  type DraftOrderLine,
} from "@/components/admin/OrderLineRowsEditor";
import { VnNumberInput } from "@/components/shared/VnNumberInput";
import { formatDateTimeVN, formatVnd } from "@/lib/format";

const NON_DEVICE_LINE_RE =
  /thuế\s*gtgt|\bvat\b|phí lắp đặt|phí cấu hình|phí vận chuyển|phí ship|chiết khấu|giảm giá/i;

function countExpectedDeviceQty(items?: Order["items"]): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  return items.reduce((sum, it) => {
    if (NON_DEVICE_LINE_RE.test(it.product_name || "")) return sum;
    return sum + Math.max(0, Number(it.quantity) || 0);
  }, 0);
}

const ORDER_STATUSES: { value: OrderStatus; label: string; cls: string }[] = [
  { value: "new", label: "Mới đặt", cls: "bg-blue-100 text-blue-800" },
  { value: "confirmed", label: "Đã xác nhận", cls: "bg-indigo-100 text-indigo-800" },
  { value: "shipping", label: "Đang giao", cls: "bg-amber-100 text-amber-800" },
  { value: "delivered", label: "Đã giao (Chờ thu)", cls: "bg-orange-100 text-orange-800" },
  { value: "completed", label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  { value: "cancelled", label: "Đã hủy", cls: "bg-slate-200 text-slate-700" },
  { value: "void", label: "Soft-Void", cls: "bg-red-100 text-red-700" },
];

export interface OrderReceiptLite {
  id: string;
  receipt_code: string;
  order_id: string | null;
  total_amount: number;
  payment_method: "vietqr" | "cash";
  account_type?: "personal" | "company";
  buyer_company_name?: string | null;
  buyer_tax_code?: string | null;
  buyer_invoice_email?: string | null;
  status: "unpaid" | "cash_reported" | "paid" | "void";
  paid_at: string | null;
  note: string | null;
  public_token: string;
  created_at: string;
}

export interface WarrantyPoBatch {
  po_code: string;
  customer_name: string;
  phone: string;
  address: string;
  sold_at: string;
  devices: {
    id: string;
    uid: string;
    product_name: string;
    brand: string;
    status: string;
  }[];
}

export function OrdersManager({
  initialOrders,
  initialOrderReceipts = [],
  warrantyPoBatches = [],
  products = [],
  adminId: _adminId,
}: {
  initialOrders: Order[];
  initialOrderReceipts?: OrderReceiptLite[];
  warrantyPoBatches?: WarrantyPoBatch[];
  products?: Pick<Product, "id" | "sku" | "name" | "base_price" | "sale_price">[];
  adminId: string;
}) {
  void _adminId;
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [orderReceipts, setOrderReceipts] = useState<OrderReceiptLite[]>(
    initialOrderReceipts
  );
  const [poBatches, setPoBatches] =
    useState<WarrantyPoBatch[]>(warrantyPoBatches);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [savingId, setSavingId] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [voidNote, setVoidNote] = useState("");

  // Modal Quét mã UID xuất bán gắn theo đơn hàng (hỗ trợ quét lẻ + dán hàng loạt Batch)
  const [scanOrderTarget, setScanOrderTarget] = useState<Order | null>(null);
  const [scanTab, setScanTab] = useState<"single" | "batch">("single");
  const [scanMode, setScanMode] = useState<"pending_7d" | "activate_now">(
    "pending_7d"
  );
  const [scanSoldDate, setScanSoldDate] = useState("");
  const [scanUid, setScanUid] = useState("");
  const [scanBatchText, setScanBatchText] = useState("");
  const [scanAllowLegacy, setScanAllowLegacy] = useState(false);
  const [scanOverrideFull, setScanOverrideFull] = useState(false);
  const [editingUidRowId, setEditingUidRowId] = useState<string | null>(null);
  const [editingUidValue, setEditingUidValue] = useState("");
  const [uidActionBusy, setUidActionBusy] = useState(false);
  const [scanItemIdx, setScanItemIdx] = useState(0);
  const [scanWarrantyMonths, setScanWarrantyMonths] = useState(12);
  const [scanSaving, setScanSaving] = useState(false);
  const [scanMsg, setScanMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [scannedUidsInSession, setScannedUidsInSession] = useState<string[]>([]);

  // Modal Tạo đơn hàng thủ công / Đơn PO (hỗ trợ load PDF PO tự động điền)
  const [createOpen, setCreateOpen] = useState(false);
  const [createCode, setCreateCode] = useState("");
  const [createOrderDate, setCreateOrderDate] = useState("");
  const [createName, setCreateName] = useState("");
  const [createPhone, setCreatePhone] = useState("");
  const [createAddress, setCreateAddress] = useState("");
  const [createNote, setCreateNote] = useState("");
  const [createLines, setCreateLines] = useState<DraftOrderLine[]>([
    { product_id: "", product_name: "", quantity: 1, unit_price: "" },
  ]);
  const [createBusy, setCreateBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfSummary, setPdfSummary] = useState<{
    filename: string;
    declared_total: number | null;
    computed_total: number;
    total_matches: boolean;
    warnings: string[];
  } | null>(null);
  const [existingPoToOverwrite, setExistingPoToOverwrite] = useState<{
    id: string;
    order_code: string;
    customer_name: string;
    phone: string;
    address_detail: string;
    total_amount: number;
    status: string;
    created_at: string;
    items: {
      id: string;
      product_name: string;
      quantity: number;
      unit_price: number;
    }[];
  } | null>(null);
  const [duplicateResolution, setDuplicateResolution] = useState<
    "none" | "overwrite" | "append" | "create_new"
  >("none");
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Modal Thêm món vào Đơn / PO có sẵn
  const [addItemsTarget, setAddItemsTarget] = useState<Order | null>(null);
  const [extraLines, setExtraLines] = useState<DraftOrderLine[]>([
    { product_id: "", product_name: "", quantity: 1, unit_price: "" },
  ]);
  const [addItemsBusy, setAddItemsBusy] = useState(false);

  // Modal Thu tiền / Đặt cọc / Phiếu thu từng đợt cho đơn hàng & PO
  const [receiptTarget, setReceiptTarget] = useState<Order | null>(null);
  const [recAmount, setRecAmount] = useState("");
  const [recMethod, setRecMethod] = useState<"vietqr" | "cash">("vietqr");
  const [recAccountType, setRecAccountType] = useState<"personal" | "company">(
    "personal"
  );
  const [recBuyerCompany, setRecBuyerCompany] = useState("");
  const [recBuyerTaxCode, setRecBuyerTaxCode] = useState("");
  const [recBuyerEmail, setRecBuyerEmail] = useState("");
  const [recMarkPaidNow, setRecMarkPaidNow] = useState(false);
  const [recNote, setRecNote] = useState("");
  const [recBusy, setRecBusy] = useState(false);
  const [recMsg, setRecMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [voidingRecId, setVoidingRecId] = useState<string | null>(null);
  const [voidingRecReason, setVoidingRecReason] = useState("");

  // Modal Chỉnh sửa đơn hàng / giá / số lượng / xóa dòng (Chỉ Admin)
  const [editTarget, setEditTarget] = useState<Order | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editShipping, setEditShipping] = useState("0");
  const [editDiscount, setEditDiscount] = useState("0");
  const [editLines, setEditLines] = useState<DraftOrderLine[]>([]);
  const [editBusy, setEditBusy] = useState(false);

  const [carrierDrafts, setCarrierDrafts] = useState<
    Record<string, { carrier: string; tracking: string }>
  >({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (q) {
        return (
          o.order_code.toLowerCase().includes(q) ||
          o.customer_name.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q) ||
          (o.tracking_code || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const warrantyBatchByCode = useMemo(() => {
    const map = new Map<string, WarrantyPoBatch>();
    for (const b of poBatches) {
      map.set(b.po_code.toUpperCase(), b);
    }
    return map;
  }, [poBatches]);

  // Các lô PO mới chỉ nhập bên Bảo hành UID (chưa có bản ghi đơn hàng phụ kiện bên bảng orders)
  const unlinkedPoBatches = useMemo(() => {
    const existingCodes = new Set(
      orders.map((o) => o.order_code.toUpperCase())
    );
    const q = search.trim().toLowerCase();
    return poBatches.filter((b) => {
      if (existingCodes.has(b.po_code.toUpperCase())) return false;
      if (!q) return true;
      return (
        b.po_code.toLowerCase().includes(q) ||
        b.customer_name.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        b.devices.some(
          (d) =>
            d.uid.toLowerCase().includes(q) ||
            d.product_name.toLowerCase().includes(q)
        )
      );
    });
  }, [poBatches, orders, search]);

  function appendDevicesToPoBatch(
    order: Order,
    newDevices: { id: string; uid: string; product_name: string; brand?: string; status?: string }[]
  ) {
    if (newDevices.length === 0) return;
    const code = order.order_code.toUpperCase();
    setPoBatches((prev) => {
      const idx = prev.findIndex((b) => b.po_code.toUpperCase() === code);
      const mapped = newDevices.map((d) => ({
        id: d.id,
        uid: d.uid,
        product_name: d.product_name,
        brand: d.brand || "iohome",
        status: d.status || "pending",
      }));
      if (idx === -1) {
        return [
          {
            po_code: code,
            customer_name: order.customer_name,
            phone: order.phone,
            address: order.address_detail,
            sold_at: order.created_at,
            devices: mapped,
          },
          ...prev,
        ];
      }
      return prev.map((b, i) =>
        i === idx ? { ...b, devices: [...mapped, ...b.devices] } : b
      );
    });
  }

  async function handleVoidPoUid(poCode: string, warrantyId: string, uid: string) {
    if (
      !confirm(
        `Gỡ & xóa mã UID ${uid} khỏi đơn ${poCode}?\n(Sau khi gỡ bạn có thể quét lại mã này mới hoàn toàn)`
      )
    ) {
      return;
    }
    setUidActionBusy(true);
    try {
      const res = await fetch(`/api/admin/warranties/${warrantyId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không gỡ được mã UID.");
      setPoBatches((prev) =>
        prev
          .map((b) =>
            b.po_code.toUpperCase() === poCode.toUpperCase()
              ? { ...b, devices: b.devices.filter((d) => d.id !== warrantyId) }
              : b
          )
          .filter((b) => b.devices.length > 0)
      );
      setScanMsg({ ok: true, text: data.message });
    } catch (err) {
      setScanMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi gỡ mã UID.",
      });
    } finally {
      setUidActionBusy(false);
    }
  }

  async function handleSaveEditedPoUid(poCode: string, warrantyId: string) {
    if (!editingUidValue.trim()) return;
    setUidActionBusy(true);
    try {
      const res = await fetch(`/api/admin/warranties/${warrantyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit_uid",
          new_uid: editingUidValue.trim(),
          allow_legacy: scanAllowLegacy,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không sửa được mã UID.");
      setPoBatches((prev) =>
        prev.map((b) =>
          b.po_code.toUpperCase() === poCode.toUpperCase()
            ? {
                ...b,
                devices: b.devices.map((d) =>
                  d.id === warrantyId ? { ...d, uid: data.warranty.uid } : d
                ),
              }
            : b
        )
      );
      setEditingUidRowId(null);
      setEditingUidValue("");
      setScanMsg({ ok: true, text: data.message });
    } catch (err) {
      setScanMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi sửa mã UID.",
      });
    } finally {
      setUidActionBusy(false);
    }
  }

  function copyShippingInfo(o: Order) {
    const itemsText = (o.items || [])
      .map(
        (i) =>
          `- ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ""} x${i.quantity}`
      )
      .join("\n");
    const cod =
      o.payment_method === "cod"
        ? `Thu hộ COD: ${formatVnd(o.total_amount)}`
        : `Đã chọn VietQR (${formatVnd(o.total_amount)})`;
    const text = [
      `ĐƠN HÀNG ${o.order_code}`,
      `Người nhận: ${o.customer_name} - ${o.phone}`,
      `Địa chỉ: ${o.address_detail}, ${o.ward}, ${o.district}, ${o.province}`,
      cod,
      o.note ? `Ghi chú: ${o.note}` : "",
      `Sản phẩm:\n${itemsText}`,
    ]
      .filter(Boolean)
      .join("\n");

    navigator.clipboard.writeText(text);
    setCopiedId(o.id);
    setTimeout(() => setCopiedId(""), 2000);
  }

  async function handlePdfPoUpload(file: File | null | undefined) {
    if (!file) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/orders/parse-pdf", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.parsed) {
        throw new Error(data.error || "Không đọc được file PDF PO.");
      }

      const p = data.parsed as {
        order_code: string;
        po_date: string | null;
        customer_name: string;
        phone: string;
        address_detail: string;
        payment_note: string;
        items: {
          sku: string;
          product_name: string;
          quantity: number;
          unit_price: number;
          matched_product_id?: string;
        }[];
        install_fee: number;
        vat_label: string | null;
        vat_amount: number;
        declared_total: number | null;
        computed_total: number;
        total_matches: boolean;
        warnings: string[];
      };

      const draftLines: DraftOrderLine[] = p.items.map((it) => ({
        product_id: it.matched_product_id || "",
        product_name: it.product_name,
        quantity: it.quantity || 1,
        unit_price: it.unit_price > 0 ? String(it.unit_price) : "",
      }));

      if (p.install_fee > 0) {
        draftLines.push({
          product_id: "",
          product_name: "Phí lắp đặt & cấu hình",
          quantity: 1,
          unit_price: String(p.install_fee),
        });
      }
      if (p.vat_amount > 0) {
        draftLines.push({
          product_id: "",
          product_name: p.vat_label || "Thuế GTGT (VAT)",
          quantity: 1,
          unit_price: String(p.vat_amount),
        });
      }

      setCreateCode(p.order_code || "");
      setCreateOrderDate(p.po_date || "");
      setCreateName(p.customer_name || "");
      setCreatePhone(p.phone || "");
      setCreateAddress(p.address_detail || "");
      setCreateNote(
        [
          p.payment_note ? `Hình thức: ${p.payment_note}` : "",
          `Nhập tự động từ PDF ${file.name}`,
        ]
          .filter(Boolean)
          .join(" • ")
      );
      setCreateLines(
        draftLines.length > 0
          ? draftLines
          : [{ product_id: "", product_name: "", quantity: 1, unit_price: "" }]
      );
      setPdfSummary({
        filename: file.name,
        declared_total: p.declared_total,
        computed_total: p.computed_total,
        total_matches: p.total_matches,
        warnings: p.warnings || [],
      });
      setExistingPoToOverwrite(
        data.existing_order
          ? {
              id: data.existing_order.id,
              order_code: data.existing_order.order_code,
              customer_name: data.existing_order.customer_name || "",
              phone: data.existing_order.phone || "",
              address_detail: data.existing_order.address_detail || "",
              total_amount: Number(data.existing_order.total_amount || 0),
              status: data.existing_order.status || "",
              created_at: data.existing_order.created_at || "",
              items: Array.isArray(data.existing_order.items)
                ? data.existing_order.items
                : [],
            }
          : null
      );
      setDuplicateResolution("none");
      setPdfError(null);
      setCreateOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi đọc file PDF PO.";
      setPdfError(`Không thể nhập file "${file.name}": ${msg}`);
    } finally {
      setPdfBusy(false);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  async function patchOrder(id: string, payload: Record<string, unknown>) {
    setSavingId(id);
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cập nhật đơn thất bại.");
      setOrders((prev) =>
        prev.map((o) => (o.id === id ? { ...o, ...data.order } : o))
      );
      if (data.message) setPageNotice({ ok: true, text: data.message });
      return true;
    } catch (err) {
      setPageNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi cập nhật đơn hàng.",
      });
      return false;
    } finally {
      setSavingId("");
    }
  }

  const receiptsByOrderId = useMemo(() => {
    const map = new Map<string, OrderReceiptLite[]>();
    for (const r of orderReceipts) {
      if (!r.order_id || r.status === "void") continue;
      const arr = map.get(r.order_id) || [];
      arr.push(r);
      map.set(r.order_id, arr);
    }
    return map;
  }, [orderReceipts]);

  function openReceiptModal(o: Order) {
    const list = receiptsByOrderId.get(o.id) || [];
    const paid = list
      .filter((r) => r.status === "paid")
      .reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const pending = list
      .filter((r) => r.status === "unpaid" || r.status === "cash_reported")
      .reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const unbilled = Math.max(0, Number(o.total_amount || 0) - paid - pending);
    const hasVatLine = (o.items || []).some((it) =>
      /thuế\s*gtgt|\bvat\b/i.test(it.product_name || "")
    );
    const prevCompanyRec = list.find((r) => r.account_type === "company");
    setReceiptTarget(o);
    setRecAmount(unbilled > 0 ? String(unbilled) : "");
    setRecMethod("vietqr");
    setRecAccountType(hasVatLine || prevCompanyRec ? "company" : "personal");
    setRecBuyerCompany(prevCompanyRec?.buyer_company_name || "");
    setRecBuyerTaxCode(prevCompanyRec?.buyer_tax_code || "");
    setRecBuyerEmail(prevCompanyRec?.buyer_invoice_email || "");
    setRecMarkPaidNow(false);
    setRecNote(
      paid > 0
        ? `Thanh toán phần còn lại đơn ${o.order_code}`
        : `Thanh toán đơn ${o.order_code}`
    );
    setVoidingRecId(null);
    setVoidingRecReason("");
    setRecMsg(null);
  }

  async function handleConfirmOrderReceiptPaid(rec: OrderReceiptLite) {
    setRecBusy(true);
    setRecMsg(null);
    try {
      const res = await fetch(`/api/admin/receipts/${rec.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_paid",
          payment_method: rec.payment_method,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xác nhận thất bại.");
      setOrderReceipts((prev) =>
        prev.map((item) =>
          item.id === rec.id
            ? {
                ...item,
                status: "paid",
                paid_at: data.receipt?.paid_at || new Date().toISOString(),
              }
            : item
        )
      );
      if (rec.order_id && data.order_status) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === rec.order_id
              ? { ...o, status: data.order_status as OrderStatus }
              : o
          )
        );
      }
      setRecMsg({
        ok: true,
        text:
          data.message ||
          `Đã xác nhận thu ${formatVnd(rec.total_amount)} (${rec.receipt_code})!`,
      });
    } catch (err) {
      setRecMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi xác nhận thu tiền.",
      });
    } finally {
      setRecBusy(false);
    }
  }

  async function handleVoidOrderReceipt(rec: OrderReceiptLite, reasonText: string) {
    const cleanReason = reasonText.trim() || "Hủy phiếu thu trùng / nhập nhầm";
    setRecBusy(true);
    setRecMsg(null);
    try {
      const res = await fetch(`/api/admin/receipts/${rec.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "void",
          void_note: cleanReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Hủy phiếu thu thất bại.");
      setOrderReceipts((prev) => prev.filter((item) => item.id !== rec.id));
      if (rec.order_id && data.order_status) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === rec.order_id
              ? { ...o, status: data.order_status as OrderStatus }
              : o
          )
        );
      }
      setVoidingRecId(null);
      setVoidingRecReason("");
      setRecMsg({
        ok: true,
        text: data.message || `Đã hủy mềm phiếu thu ${rec.receipt_code}.`,
      });
    } catch (err) {
      setRecMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi hủy phiếu thu.",
      });
    } finally {
      setRecBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Quản lý Đơn hàng ({filtered.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Xử lý trạng thái, vận đơn GHN/GHTK, tạo phiếu thu & hủy mềm soft-void
            (cấm xóa cứng)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã đơn, PO, SĐT, tên..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            />
          </div>
          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => handlePdfPoUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => pdfInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs shrink-0 disabled:opacity-60"
          >
            {pdfBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileUp className="w-4 h-4" />
            )}
            {pdfBusy ? "Đang đọc PDF..." : "Tải PDF PO"}
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              setCreateCode("");
              setCreateOrderDate("");
              setCreateName("");
              setCreatePhone("");
              setCreateAddress("");
              setCreateNote("");
              setPdfSummary(null);
              setExistingPoToOverwrite(null);
              setDuplicateResolution("none");
              setCreateLines([
                { product_id: "", product_name: "", quantity: 1, unit_price: "" },
              ]);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tạo đơn / Đơn PO
          </button>
        </div>
      </div>

      {/* Thông báo thao tác chung (thay thế window.alert để không bị trình duyệt chặn) */}
      {pageNotice && (
        <div
          role="status"
          className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold ${
            pageNotice.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <span>{pageNotice.text}</span>
          <button
            type="button"
            onClick={() => setPageNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Thông báo lỗi đọc PDF nổi bật ngay trên trang (không phụ thuộc window.alert bị trình duyệt chặn) */}
      {pdfError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 flex items-start justify-between gap-3 shadow-sm"
        >
          <div className="space-y-1 text-xs sm:text-sm">
            <div className="font-extrabold text-red-700">
              ⚠️ File PDF bị chặn — Không thay đổi dữ liệu!
            </div>
            <div className="font-medium leading-relaxed">{pdfError}</div>
          </div>
          <button
            type="button"
            onClick={() => setPdfError(null)}
            className="p-1 rounded-lg hover:bg-red-100 text-red-700 shrink-0"
            title="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Status filter */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold ${
            statusFilter === "all"
              ? "bg-slate-900 text-white"
              : "bg-white border border-slate-200 text-slate-600"
          }`}
        >
          Tất cả ({orders.length})
        </button>
        {ORDER_STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setStatusFilter(s.value)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold ${
              statusFilter === s.value
                ? "bg-brand-600 text-white"
                : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Lô PO đã nhập bên Bảo hành UID nhưng chưa có đơn hàng phụ kiện */}
      {unlinkedPoBatches.length > 0 && statusFilter === "all" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
              Lô PO đã nhập bên Bảo hành UID ({unlinkedPoBatches.length}) — Bấm để
              thêm sản phẩm / phụ kiện bán kèm
            </h2>
          </div>
          {unlinkedPoBatches.map((batch) => (
            <div
              key={batch.po_code}
              className="bg-indigo-50/60 rounded-2xl border border-indigo-200 p-4 sm:p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-indigo-800 text-base">
                      {batch.po_code}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                      Lô PO Bảo hành ({batch.devices.length} thiết bị UID)
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 mt-1 text-sm">
                    {batch.customer_name || "Khách hàng sỉ / dự án"}
                    {batch.phone ? ` • ${batch.phone}` : ""}
                  </div>
                  {batch.address && (
                    <div className="text-xs text-slate-600">{batch.address}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(true);
                    setCreateCode(batch.po_code);
                    setCreateOrderDate(
                      batch.sold_at ? batch.sold_at.slice(0, 10) : ""
                    );
                    setCreateName(batch.customer_name || "");
                    setCreatePhone(batch.phone || "");
                    setCreateAddress(batch.address || "");
                    setCreateNote(`Phụ kiện & hàng bán kèm theo lô ${batch.po_code}`);
                    setPdfSummary(null);
                    setExistingPoToOverwrite(null);
                    // Tự động gom các thiết bị UID bảo hành thành dòng sản phẩm để Admin nhập giá luôn
                    const groupedMap = new Map<string, number>();
                    for (const d of batch.devices) {
                      groupedMap.set(
                        d.product_name,
                        (groupedMap.get(d.product_name) || 0) + 1
                      );
                    }
                    const prefilledUidLines: DraftOrderLine[] = Array.from(
                      groupedMap.entries()
                    ).map(([name, qty]) => ({
                      product_id: "",
                      product_name: name,
                      quantity: qty,
                      unit_price: "",
                    }));
                    setCreateLines([
                      ...prefilledUidLines,
                      {
                        product_id: "",
                        product_name: "",
                        quantity: 1,
                        unit_price: "",
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Thêm món / phụ kiện vào PO này
                </button>
              </div>

              <div className="bg-white/90 rounded-xl border border-indigo-100 p-3 space-y-1 text-xs">
                <div className="font-bold text-slate-500 text-[11px] uppercase mb-1">
                  Thiết bị UID đã ghi nhận trong PO:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {batch.devices.map((d) => (
                    <span
                      key={d.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700"
                    >
                      <span className="font-mono font-bold text-brand-700">
                        {d.uid}
                      </span>
                      <span className="text-slate-500">{d.product_name}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Orders list — Layout gọn, rõ ràng trên cả Mobile & Desktop */}
      <div className="space-y-3">
        {filtered.map((o) => {
          const st =
            ORDER_STATUSES.find((s) => s.value === o.status) ||
            ORDER_STATUSES[0];
          const draft = carrierDrafts[o.id] || {
            carrier: o.shipping_carrier || "GHN",
            tracking: o.tracking_code || "",
          };
          const isVoid = o.status === "void";
          const isExpanded = expandedOrderId === o.id;
          const linkedBatch = warrantyBatchByCode.get(o.order_code.toUpperCase());
          const orderRecs = receiptsByOrderId.get(o.id) || [];
          const paidSum = orderRecs
            .filter((r) => r.status === "paid")
            .reduce((s, r) => s + Number(r.total_amount || 0), 0);
          const pendingRecs = orderRecs.filter(
            (r) => r.status === "unpaid" || r.status === "cash_reported"
          );
          const pendingSum = pendingRecs.reduce(
            (s, r) => s + Number(r.total_amount || 0),
            0
          );
          const totalAmt = Number(o.total_amount || 0);
          const remainAmt = Math.max(0, totalAmt - paidSum);
          const expectedQty = countExpectedDeviceQty(o.items);
          const scannedCount = linkedBatch?.devices.length || 0;
          const isUidFull = expectedQty > 0 && scannedCount >= expectedQty;
          const addressLine = [o.address_detail, o.ward, o.district, o.province]
            .filter((part) => part && part.trim())
            .join(", ");

          return (
            <div
              key={o.id}
              className={`bg-white rounded-2xl border p-3.5 sm:p-4 shadow-card space-y-2.5 ${
                isVoid ? "border-red-200 opacity-75" : "border-slate-200"
              }`}
            >
              {/* Hàng 1: Mã đơn + Trạng thái inline | Tổng tiền + Trạng thái thu */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-extrabold text-sm sm:text-base text-brand-700">
                      {o.order_code}
                    </span>
                    {isVoid ? (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">
                        Soft-Void
                      </span>
                    ) : (
                      <select
                        value={o.status}
                        disabled={savingId === o.id}
                        onChange={(e) =>
                          patchOrder(o.id, { status: e.target.value })
                        }
                        aria-label={`Trạng thái đơn ${o.order_code}`}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border-0 cursor-pointer outline-none ${st.cls}`}
                      >
                        {ORDER_STATUSES.filter((s) => s.value !== "void").map(
                          (s) => (
                            <option
                              key={s.value}
                              value={s.value}
                              className="bg-white text-slate-900"
                            >
                              {s.label}
                            </option>
                          )
                        )}
                      </select>
                    )}
                    {linkedBatch && (
                      <button
                        type="button"
                        onClick={() => {
                          setScanOrderTarget(o);
                          setScanTab("single");
                          setScanMode("pending_7d");
                          setScanSoldDate(
                            o.created_at ? o.created_at.slice(0, 10) : ""
                          );
                          setScanUid("");
                          setScanBatchText("");
                          setScanAllowLegacy(false);
                          setScanOverrideFull(false);
                          setEditingUidRowId(null);
                          setScanItemIdx(0);
                          setScanWarrantyMonths(12);
                          setScanMsg(null);
                          setScannedUidsInSession([]);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition ${
                          isUidFull
                            ? "bg-emerald-100 hover:bg-emerald-200 text-emerald-800"
                            : "bg-amber-100 hover:bg-amber-200 text-amber-900"
                        }`}
                      >
                        {expectedQty > 0
                          ? isUidFull
                            ? `✓ UID ${scannedCount}/${expectedQty}`
                            : `UID ${scannedCount}/${expectedQty}`
                          : `UID: ${scannedCount}`}
                      </button>
                    )}
                  </div>

                  {/* Hàng 2: Khách hàng + SĐT + Địa chỉ gọn */}
                  <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                    {o.customer_name}
                    {o.phone && (
                      <>
                        {" • "}
                        <a
                          href={`tel:${o.phone}`}
                          className="text-brand-700 hover:underline font-mono"
                        >
                          {o.phone}
                        </a>
                      </>
                    )}
                  </div>
                  {addressLine && (
                    <div className="text-[11px] text-slate-500 truncate max-w-xl">
                      {addressLine}
                    </div>
                  )}
                </div>

                {/* Cột phải: Tổng tiền + Ngày + Nhãn thu tiền */}
                <div className="text-right shrink-0 space-y-0.5">
                  <div className="text-base sm:text-lg font-black text-red-600 leading-tight">
                    {formatVnd(totalAmt)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatDateTimeVN(o.created_at)}
                  </div>
                  {!isVoid && (
                    <div>
                      {totalAmt > 0 && paidSum >= totalAmt ? (
                        <button
                          type="button"
                          onClick={() => openReceiptModal(o)}
                          className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold hover:bg-emerald-200"
                        >
                          ✓ Đã thu đủ
                        </button>
                      ) : paidSum > 0 ? (
                        <button
                          type="button"
                          onClick={() => openReceiptModal(o)}
                          className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold hover:bg-amber-200"
                        >
                          Thu {formatVnd(paidSum)} • Nợ {formatVnd(remainAmt)}
                        </button>
                      ) : pendingRecs.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => openReceiptModal(o)}
                          className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold hover:bg-sky-200"
                        >
                          Chờ thu {pendingRecs.length} ({formatVnd(pendingSum)})
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>

              {/* Danh sách món gọn */}
              <div className="bg-slate-50 rounded-xl px-3 py-2 space-y-1 text-xs">
                {(o.items || []).map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span className="text-slate-700 min-w-0">
                      <b className="text-slate-900">×{it.quantity}</b>{" "}
                      {it.product_name}
                      {it.variant_name ? ` (${it.variant_name})` : ""}
                    </span>
                    <span className="font-bold text-slate-900 shrink-0 tabular-nums">
                      {formatVnd(Number(it.unit_price) * it.quantity)}
                    </span>
                  </div>
                ))}
                {(Number(o.shipping_fee) > 0 || o.note || o.tracking_code) && (
                  <div className="pt-1 mt-1 border-t border-slate-200/70 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                    {Number(o.shipping_fee) > 0 && (
                      <span>Ship: {formatVnd(o.shipping_fee)}</span>
                    )}
                    {o.tracking_code && (
                      <span className="font-mono text-slate-700">
                        {o.shipping_carrier || "VĐ"}: {o.tracking_code}
                      </span>
                    )}
                    {o.note && (
                      <span className="text-amber-800 truncate max-w-full">
                        Ghi chú: {o.note}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {isVoid && o.void_note && (
                <div className="text-xs text-red-700 bg-red-50 rounded-xl p-2.5">
                  <b>Soft-Void lúc {formatDateTimeVN(o.void_at)}:</b> {o.void_note}
                </div>
              )}

              {/* Thanh thao tác gọn 1 hàng + ngăn mở rộng Vận đơn / Khác */}
              {!isVoid && (
                <div className="space-y-2 pt-1.5 border-t border-slate-100">
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openReceiptModal(o)}
                      className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Thu tiền / Cọc
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScanOrderTarget(o);
                        setScanTab("single");
                        setScanMode("pending_7d");
                        setScanSoldDate(
                          o.created_at ? o.created_at.slice(0, 10) : ""
                        );
                        setScanUid("");
                        setScanBatchText("");
                        setScanAllowLegacy(false);
                        setScanOverrideFull(false);
                        setEditingUidRowId(null);
                        setScanItemIdx(0);
                        setScanWarrantyMonths(12);
                        setScanMsg(null);
                        setScannedUidsInSession([]);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Quét UID
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditTarget(o);
                        setEditName(o.customer_name || "");
                        setEditPhone(o.phone || "");
                        setEditAddress(o.address_detail || "");
                        setEditNote(o.note || "");
                        setEditShipping(String(Number(o.shipping_fee || 0)));
                        setEditDiscount(String(Number(o.discount_amount || 0)));
                        setEditLines(
                          (o.items || []).length > 0
                            ? (o.items || []).map((it) => ({
                                id: it.id,
                                product_id: it.product_id || "",
                                product_name: it.product_name,
                                variant_name: it.variant_name || "",
                                quantity: Number(it.quantity) || 1,
                                unit_price:
                                  Number(it.unit_price) > 0
                                    ? String(Number(it.unit_price))
                                    : "",
                              }))
                            : [
                                {
                                  product_id: "",
                                  product_name: "",
                                  quantity: 1,
                                  unit_price: "",
                                },
                              ]
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Sửa đơn
                    </button>
                    <button
                      type="button"
                      onClick={() => copyShippingInfo(o)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      {copiedId === o.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === o.id ? "Đã copy" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedOrderId(isExpanded ? null : o.id)
                      }
                      className="col-span-2 sm:col-span-1 sm:ml-auto px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      Vận đơn & Lịch sử
                      {Array.isArray(o.status_history_json) &&
                      o.status_history_json.length > 0
                        ? ` (${o.status_history_json.length})`
                        : ""}
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                        <div className="flex gap-1.5 flex-1">
                          <input
                            value={draft.carrier}
                            onChange={(e) =>
                              setCarrierDrafts((p) => ({
                                ...p,
                                [o.id]: { ...draft, carrier: e.target.value },
                              }))
                            }
                            placeholder="ĐVVC"
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                          />
                          <input
                            value={draft.tracking}
                            onChange={(e) =>
                              setCarrierDrafts((p) => ({
                                ...p,
                                [o.id]: { ...draft, tracking: e.target.value },
                              }))
                            }
                            placeholder="Mã vận đơn..."
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                          />
                          <button
                            type="button"
                            disabled={savingId === o.id}
                            onClick={() =>
                              patchOrder(o.id, {
                                shipping_carrier: draft.carrier,
                                tracking_code: draft.tracking,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                            title="Lưu mã vận đơn"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Lưu
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAddItemsTarget(o);
                              setExtraLines([
                                {
                                  product_id: "",
                                  product_name: "",
                                  quantity: 1,
                                  unit_price: "",
                                },
                              ]);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Thêm món
                          </button>
                          <button
                            type="button"
                            disabled={savingId === o.id}
                            onClick={() =>
                              patchOrder(o.id, {
                                action: "push_carrier",
                                carrier: draft.carrier
                                  .toLowerCase()
                                  .includes("ghtk")
                                  ? "ghtk"
                                  : "ghn",
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Đẩy GHN/GHTK
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(o);
                              setVoidNote("");
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Hủy (Void)
                          </button>
                        </div>
                      </div>

                      {/* Lịch sử thao tác & chuyển trạng thái (Tài khoản, hành động, thời điểm) */}
                      <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                        <div className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wide">
                          Lịch sử thao tác &amp; trạng thái đơn hàng
                        </div>
                        {Array.isArray(o.status_history_json) &&
                        o.status_history_json.length > 0 ? (
                          <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                            {[...o.status_history_json].reverse().map((h, hIdx) => {
                              const fromMeta = h.from
                                ? ORDER_STATUSES.find((s) => s.value === h.from)
                                : null;
                              const toMeta = ORDER_STATUSES.find(
                                (s) => s.value === h.to
                              );
                              return (
                                <div
                                  key={`${h.at}-${hIdx}`}
                                  className="text-[11px] bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                                >
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-bold text-slate-800">
                                        {h.action}
                                      </span>
                                      {h.from && h.from !== h.to && (
                                        <span className="text-[10px] text-slate-500">
                                          ({fromMeta?.label || h.from} →{" "}
                                          <b className="text-slate-800">
                                            {toMeta?.label || h.to}
                                          </b>
                                          )
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      Tài khoản:{" "}
                                      <b className="text-slate-700">
                                        {h.actor_name}
                                      </b>
                                      {h.actor_email ? ` (${h.actor_email})` : ""}
                                      {h.note ? ` • ${h.note}` : ""}
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                    {formatDateTimeVN(h.at)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            Tạo lúc {formatDateTimeVN(o.created_at)}. Mọi thay đổi từ nay sẽ tự động lưu tài khoản &amp; thời điểm tại đây.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Không có đơn hàng nào phù hợp.
          </div>
        )}
      </div>

      {/* Modal Soft-Void Đơn hàng */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await patchOrder(voidTarget.id, {
                action: "void",
                void_note: voidNote,
              });
              if (ok) setVoidTarget(null);
            }}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-red-700 flex items-center gap-1.5">
                <Ban className="w-4 h-4" />
                Hủy mềm (Soft-Void) đơn {voidTarget.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Hệ thống không xóa cứng đơn hàng. Nhập lý do hủy để chuyển đơn sang
              trạng thái <b>void</b> có lưu vết đầy đủ.
            </p>
            <textarea
              required
              rows={3}
              value={voidNote}
              onChange={(e) => setVoidNote(e.target.value)}
              placeholder="Lý do soft-void đơn hàng (VD: Đơn trùng, khách đặt nhầm) *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-red-200 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-red-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Xác nhận Soft-Void đơn hàng
            </button>
          </form>
        </div>
      )}

      {/* Modal Quét / Dán hàng loạt mã UID xuất bán gắn đơn hàng / PO */}
      {scanOrderTarget && (() => {
        const existingPoDevices =
          warrantyBatchByCode.get(scanOrderTarget.order_code.toUpperCase())
            ?.devices || [];
        const expectedOrderQty = countExpectedDeviceQty(scanOrderTarget.items);
        const alreadyScannedCount = existingPoDevices.length;
        const isOrderFull =
          expectedOrderQty > 0 && alreadyScannedCount >= expectedOrderQty;
        const scanLocked = isOrderFull && !scanOverrideFull;

        return (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (scanLocked) {
                setScanMsg({
                  ok: false,
                  text: `Đơn ${scanOrderTarget.order_code} đã quét đủ ${alreadyScannedCount}/${expectedOrderQty} thiết bị UID. Nếu cần thêm ngoại lệ, hãy tick mở khóa bên dưới.`,
                });
                return;
              }
              setScanSaving(true);
              setScanMsg(null);
              try {
                const chosenItem = (scanOrderTarget.items || [])[scanItemIdx];
                const cleanAddress = [
                  scanOrderTarget.address_detail,
                  scanOrderTarget.ward,
                  scanOrderTarget.district,
                  scanOrderTarget.province,
                ]
                  .filter((p) => p && p.trim())
                  .join(", ");

                if (scanTab === "batch") {
                  const uids = scanBatchText
                    .split(/[\r\n,;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (uids.length === 0) {
                    throw new Error("Vui lòng dán ít nhất 1 mã UID.");
                  }
                  if (
                    !scanOverrideFull &&
                    expectedOrderQty > 0 &&
                    alreadyScannedCount + uids.length > expectedOrderQty
                  ) {
                    throw new Error(
                      `Đơn chỉ còn thiếu ${
                        expectedOrderQty - alreadyScannedCount
                      } mã UID (đang dán ${uids.length} mã). Kiểm tra lại hoặc tick mở khóa nếu cố ý quét thêm.`
                    );
                  }
                  const res = await fetch(
                    "/api/admin/warranties/batch-scan-sale",
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        mode: scanMode,
                        allow_legacy: scanAllowLegacy,
                        customer_name: scanOrderTarget.customer_name,
                        phone: scanOrderTarget.phone,
                        address: cleanAddress,
                        note: scanOrderTarget.order_code,
                        product_id: chosenItem?.product_id || null,
                        product_name: chosenItem?.product_name || undefined,
                        warranty_months: scanWarrantyMonths,
                        sold_date: scanSoldDate || null,
                        items: uids.map((u) => ({
                          uid: u,
                          product_name: chosenItem?.product_name || undefined,
                          warranty_months: scanWarrantyMonths,
                        })),
                      }),
                    }
                  );
                  const data = await res.json();
                  if (!res.ok)
                    throw new Error(data.error || "Lưu lô UID thất bại.");
                  const createdWarranties = Array.isArray(data.warranties)
                    ? data.warranties
                    : [];
                  appendDevicesToPoBatch(scanOrderTarget, createdWarranties);
                  const added = createdWarranties.map(
                    (w: { uid: string; product_name: string }) =>
                      `${w.uid} (${w.product_name})`
                  );
                  setScannedUidsInSession((prev) => [...added, ...prev]);
                  setScanBatchText("");
                  setScanMsg({
                    ok: true,
                    text:
                      data.message +
                      (Array.isArray(data.errors) && data.errors.length > 0
                        ? ` (${data.errors.slice(0, 2).join(" | ")})`
                        : ""),
                  });
                } else {
                  const res = await fetch("/api/admin/warranties/scan-sale", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      uid: scanUid,
                      order_id: scanOrderTarget.id,
                      product_id: chosenItem?.product_id || null,
                      product_name:
                        chosenItem?.product_name ||
                        `Sản phẩm đơn ${scanOrderTarget.order_code}`,
                      warranty_months: scanWarrantyMonths,
                      customer_name: scanOrderTarget.customer_name,
                      phone: scanOrderTarget.phone,
                      address: cleanAddress,
                      mode: scanMode,
                      allow_legacy: scanAllowLegacy,
                      sold_date: scanSoldDate || null,
                      note: scanOrderTarget.order_code,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok)
                    throw new Error(data.error || "Quét UID thất bại.");
                  if (data.warranty) {
                    appendDevicesToPoBatch(scanOrderTarget, [data.warranty]);
                  }
                  setScannedUidsInSession((prev) => [
                    `${data.warranty.uid} (${data.warranty.product_name})`,
                    ...prev,
                  ]);
                  setScanUid("");
                  setScanMsg({ ok: true, text: data.message });
                }
              } catch (err) {
                setScanMsg({
                  ok: false,
                  text:
                    err instanceof Error ? err.message : "Lỗi quét mã UID.",
                });
              } finally {
                setScanSaving(false);
              }
            }}
            className="bg-white rounded-3xl w-full max-w-lg p-5 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-emerald-600" />
                Gắn UID bảo hành — {scanOrderTarget.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setScanOrderTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  Khách: <b>{scanOrderTarget.customer_name}</b>
                  {scanOrderTarget.phone ? ` (${scanOrderTarget.phone})` : ""}
                </div>
                {expectedOrderQty > 0 && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      isOrderFull
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {isOrderFull
                      ? `✓ Đã quét đủ ${alreadyScannedCount}/${expectedOrderQty} UID`
                      : `Tiến độ: ${alreadyScannedCount}/${expectedOrderQty} (thiếu ${
                          expectedOrderQty - alreadyScannedCount
                        })`}
                  </span>
                )}
              </div>

              {isOrderFull && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
                  <div className="font-bold">
                    ✓ Đơn {scanOrderTarget.order_code} đã quét đủ{" "}
                    {alreadyScannedCount}/{expectedOrderQty} thiết bị! Đã khóa
                    chống quét nhầm dư.
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scanOverrideFull}
                      onChange={(e) => setScanOverrideFull(e.target.checked)}
                      className="rounded border-emerald-400"
                    />
                    Mở khóa cho phép quét bổ sung vượt số lượng đơn (Chỉ Admin)
                  </label>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setScanTab("single")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    scanTab === "single"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  Quét 1 mã (Camera / Súng)
                </button>
                <button
                  type="button"
                  onClick={() => setScanTab("batch")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    scanTab === "batch"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  Dán hàng loạt nhiều UID
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Chế độ kích hoạt
                </label>
                <select
                  value={scanMode}
                  onChange={(e) =>
                    setScanMode(
                      e.target.value === "activate_now"
                        ? "activate_now"
                        : "pending_7d"
                    )
                  }
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
                >
                  <option value="pending_7d">
                    Chờ khách kích hoạt (tự động sau 7 ngày)
                  </option>
                  <option value="activate_now">
                    Kích hoạt bảo hành ngay
                  </option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Ngày bán / Ngày PO (tính hạn BH)
                </label>
                <input
                  type="date"
                  value={scanSoldDate}
                  onChange={(e) => setScanSoldDate(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                />
              </div>
            </div>

            {(scanOrderTarget.items || []).length > 0 && (
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Sản phẩm trong đơn (mã UID tự khớp SKU tem vẫn ưu tiên tên chuẩn)
                </label>
                <select
                  value={scanItemIdx}
                  onChange={(e) => setScanItemIdx(Number(e.target.value))}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {(scanOrderTarget.items || []).map((item, idx) => (
                    <option key={item.id} value={idx}>
                      {item.product_name}
                      {item.variant_name ? ` (${item.variant_name})` : ""} ×
                      {item.quantity}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scanTab === "single" ? (
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-xs font-bold text-slate-600">
                    Mã UID (12 chữ cái) *
                  </label>
                  <input
                    required
                    value={scanUid}
                    onChange={(e) => setScanUid(e.target.value)}
                    placeholder="KMQW-XTRZ-BNHP"
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    BH (tháng)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={scanWarrantyMonths}
                    onChange={(e) =>
                      setScanWarrantyMonths(Number(e.target.value) || 12)
                    }
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-600">
                    Dán danh sách mã UID (mỗi dòng 1 mã) *
                  </label>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 font-semibold">BH:</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={scanWarrantyMonths}
                      onChange={(e) =>
                        setScanWarrantyMonths(Number(e.target.value) || 12)
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-center"
                    />
                    <span className="text-slate-500">tháng</span>
                  </div>
                </div>
                <textarea
                  required
                  rows={5}
                  value={scanBatchText}
                  onChange={(e) => setScanBatchText(e.target.value)}
                  placeholder={"FODI-UMGX-BJWU\nXWAZ-UXCB-KSTP\n..."}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                />
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={scanAllowLegacy}
                onChange={(e) => setScanAllowLegacy(e.target.checked)}
                className="rounded border-slate-300"
              />
              Cho phép mã chưa tạo Mask12 (Serial / UID cũ)
            </label>

            <div className="flex gap-2">
              {scanTab === "single" && (
                <QrUidScanner
                  compact
                  buttonLabel="Quét camera"
                  onScan={(code) => setScanUid(code)}
                />
              )}
              <button
                type="submit"
                disabled={scanSaving || scanLocked}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50"
              >
                {scanSaving
                  ? "Đang xác thực & lưu..."
                  : scanLocked
                  ? `Đã đủ ${alreadyScannedCount}/${expectedOrderQty} UID`
                  : scanTab === "batch"
                  ? "Lưu hàng loạt UID vào PO"
                  : "Xác nhận gắn UID vào PO"}
              </button>
            </div>

            {scanMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  scanMsg.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-red-50 border-red-200 text-red-700"
                }`}
              >
                {scanMsg.text}
              </div>
            )}

            {existingPoDevices.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-extrabold text-slate-600 uppercase">
                  Danh sách mã UID đã gắn cho {scanOrderTarget.order_code} (
                  {existingPoDevices.length}) — Sửa / Gỡ nếu quét nhầm:
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {existingPoDevices.map((dev) => (
                    <div
                      key={dev.id}
                      className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      {editingUidRowId === dev.id ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            value={editingUidValue}
                            onChange={(e) => setEditingUidValue(e.target.value)}
                            className="flex-1 min-w-[120px] px-2 py-1 rounded-lg border border-brand-300 bg-white font-mono text-xs uppercase"
                            placeholder="Nhập mã UID mới..."
                          />
                          <button
                            type="button"
                            disabled={uidActionBusy}
                            onClick={() =>
                              handleSaveEditedPoUid(
                                scanOrderTarget.order_code,
                                dev.id
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-brand-600 text-white font-bold text-[11px]"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUidRowId(null);
                              setEditingUidValue("");
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold text-[11px]"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-brand-700">
                              {dev.uid}
                            </span>{" "}
                            <span className="text-slate-600">
                              • {dev.product_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={uidActionBusy}
                              onClick={() => {
                                setEditingUidRowId(dev.id);
                                setEditingUidValue(dev.uid);
                              }}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[11px]"
                            >
                              Sửa UID
                            </button>
                            <button
                              type="button"
                              disabled={uidActionBusy}
                              onClick={() =>
                                handleVoidPoUid(
                                  scanOrderTarget.order_code,
                                  dev.id,
                                  dev.uid
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[11px]"
                            >
                              Gỡ
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {scannedUidsInSession.length > 0 && existingPoDevices.length === 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-500">
                  Đã gắn cho đơn này ({scannedUidsInSession.length}):
                </div>
                <ul className="space-y-1 text-xs font-mono text-emerald-800 bg-emerald-50/70 rounded-xl p-2.5 max-h-36 overflow-y-auto">
                  {scannedUidsInSession.map((item, i) => (
                    <li key={i}>✓ {item}</li>
                  ))}
                </ul>
              </div>
            )}
          </form>
        </div>
        );
      })()}

      {/* Modal Tạo đơn hàng thủ công / Đơn PO (hỗ trợ nhập tự động từ PDF PO) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCreateBusy(true);
              try {
                const payloadItems = createLines.map((l) => ({
                  product_id: l.product_id || null,
                  product_name: l.product_name,
                  quantity: l.quantity,
                  unit_price: l.unit_price ? Number(l.unit_price) : 0,
                }));

                // Nếu mã PO đã tồn tại trong DB -> bắt buộc Admin chọn rõ phương án, KHÔNG bao giờ tự ghi đè âm thầm!
                if (existingPoToOverwrite) {
                  if (duplicateResolution === "none") {
                    alert(
                      `Mã ${existingPoToOverwrite.order_code} đã có sẵn trong DB. Vui lòng chọn rõ: Ghi đè, Ghi thêm dòng mới, hoặc Tạo đơn mới riêng biệt!`
                    );
                    return;
                  }

                  if (duplicateResolution === "overwrite") {
                    const nextTotal = payloadItems.reduce(
                      (s, it) => s + it.unit_price * it.quantity,
                      0
                    );
                    const confirmed = confirm(
                      `XÁC NHẬN GHI ĐÈ ĐƠN ${existingPoToOverwrite.order_code}?\n\n` +
                        `• Dữ liệu CŨ trong DB (${existingPoToOverwrite.items.length} dòng — Tổng ${formatVnd(
                          existingPoToOverwrite.total_amount
                        )}) sẽ bị THAY THẾ hoàn toàn bởi:\n` +
                        `• Dữ liệu MỚI (${payloadItems.length} dòng — Tổng ${formatVnd(
                          nextTotal
                        )}).\n\nBấm OK để xác nhận ghi đè, hoặc Cancel để hủy.`
                    );
                    if (!confirmed) return;

                    const ok = await patchOrder(existingPoToOverwrite.id, {
                      action: "update_order",
                      customer_name: createName,
                      phone: createPhone,
                      address_detail: createAddress,
                      note: createNote,
                      items: payloadItems,
                    });
                    if (ok) {
                      setCreateOpen(false);
                      setExistingPoToOverwrite(null);
                      setDuplicateResolution("none");
                      setPdfSummary(null);
                    }
                    return;
                  }

                  if (duplicateResolution === "append") {
                    const ok = await patchOrder(existingPoToOverwrite.id, {
                      action: "add_items",
                      items: payloadItems,
                    });
                    if (ok) {
                      setCreateOpen(false);
                      setExistingPoToOverwrite(null);
                      setDuplicateResolution("none");
                      setPdfSummary(null);
                    }
                    return;
                  }

                  // duplicateResolution === "create_new"
                  if (
                    createCode.trim().toUpperCase() ===
                    existingPoToOverwrite.order_code.toUpperCase()
                  ) {
                    alert(
                      `Để tạo đơn mới riêng biệt (giữ nguyên đơn cũ), vui lòng đổi Mã đơn / Mã PO sang mã khác (VD: ${existingPoToOverwrite.order_code}-2).`
                    );
                    return;
                  }
                }

                const res = await fetch("/api/admin/orders", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    order_code: createCode,
                    order_date: createOrderDate || undefined,
                    customer_name: createName,
                    phone: createPhone,
                    address_detail: createAddress,
                    note: createNote,
                    items: payloadItems,
                  }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Tạo đơn thất bại.");
                setOrders((prev) => [data.order as Order, ...prev]);
                setCreateOpen(false);
                setPdfSummary(null);
                alert(data.message);
              } catch (err) {
                alert(
                  err instanceof Error ? err.message : "Lỗi tạo đơn / Đơn PO."
                );
              } finally {
                setCreateBusy(false);
              }
            }}
            className="bg-white rounded-3xl w-full max-w-2xl p-5 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-slate-900">
                  {existingPoToOverwrite
                    ? `Cập nhật đơn PO từ PDF — ${existingPoToOverwrite.order_code}`
                    : "Tạo đơn hàng thủ công / Đơn PO (Sỉ / Dự án / Zalo)"}
                </h3>
                <p className="text-xs text-slate-500">
                  Hỗ trợ tải file PDF Báo giá / PO của IOHOME để máy tự đọc sản
                  phẩm & giá (miễn phí nội bộ). Giá luôn ẩn với khách khi tra cứu.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => pdfInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileUp className="w-3.5 h-3.5" />
                  )}
                  Tải PDF PO
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {pdfError && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 text-xs flex items-start justify-between gap-2"
              >
                <div>
                  <div className="font-extrabold text-red-700">
                    ⚠️ File PDF bị chặn:
                  </div>
                  <div className="mt-0.5">{pdfError}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPdfError(null)}
                  className="p-1 rounded hover:bg-red-100 text-red-700 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {pdfSummary && (
              <div
                className={`p-3 rounded-2xl border text-xs space-y-1 ${
                  pdfSummary.total_matches
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <div className="font-bold flex flex-wrap items-center justify-between gap-2">
                  <span>📄 Đã đọc tự động từ: {pdfSummary.filename}</span>
                  {pdfSummary.declared_total !== null && (
                    <span>
                      {pdfSummary.total_matches ? "✅ Khớp tổng PDF: " : "⚠️ Tổng PDF: "}
                      {formatVnd(pdfSummary.declared_total)}
                    </span>
                  )}
                </div>
                {pdfSummary.warnings.map((w, i) => (
                  <div key={i} className="text-amber-800">
                    • {w}
                  </div>
                ))}
              </div>
            )}

            {/* Cảnh báo trùng mã PO trong DB: đối chiếu CŨ vs MỚI & bắt buộc chọn 1 trong 3 phương án */}
            {existingPoToOverwrite && (
              <div className="p-3.5 rounded-2xl border-2 border-red-300 bg-red-50/70 space-y-3 text-xs">
                <div className="font-extrabold text-red-800 flex items-center justify-between gap-2">
                  <span>
                    ⚠️ CẢNH BÁO TRÙNG MÃ: Đơn {existingPoToOverwrite.order_code}{" "}
                    đã tồn tại trong hệ thống!
                  </span>
                </div>

                {/* Đối chiếu chi tiết dữ liệu CŨ trong DB */}
                <div className="p-2.5 rounded-xl bg-white border border-red-200 space-y-1">
                  <div className="font-bold text-slate-700 flex flex-wrap justify-between gap-2">
                    <span>
                      Dữ liệu HIỆN CÓ trong DB ({existingPoToOverwrite.customer_name}
                      {existingPoToOverwrite.phone
                        ? ` • ${existingPoToOverwrite.phone}`
                        : ""}
                      ):
                    </span>
                    <span className="text-red-600 font-black">
                      Tổng cũ: {formatVnd(existingPoToOverwrite.total_amount)}
                    </span>
                  </div>
                  <ul className="space-y-0.5 text-[11px] text-slate-600 pl-2">
                    {existingPoToOverwrite.items.map((it) => (
                      <li key={it.id} className="flex justify-between gap-2">
                        <span>
                          • <b>×{it.quantity}</b> {it.product_name}
                        </span>
                        <span className="font-semibold shrink-0">
                          {formatVnd(Number(it.unit_price) * it.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 3 lựa chọn xử lý rõ ràng — mặc định KHÔNG tự ghi đè */}
                <div className="space-y-1.5">
                  <div className="font-bold text-red-900">
                    Chọn cách xử lý để tránh mất dữ liệu cũ (* bắt buộc chọn):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDuplicateResolution("append");
                        setCreateCode(existingPoToOverwrite.order_code);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        duplicateResolution === "append"
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-indigo-50"
                      }`}
                    >
                      <div className="font-extrabold">
                        1. Ghi thêm thành dòng mới
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          duplicateResolution === "append"
                            ? "text-indigo-100"
                            : "text-slate-500"
                        }`}
                      >
                        Giữ nguyên dòng cũ, cộng thêm dòng mới vào{" "}
                        {existingPoToOverwrite.order_code}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDuplicateResolution("create_new");
                        setCreateCode(`${existingPoToOverwrite.order_code}-2`);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        duplicateResolution === "create_new"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-emerald-50"
                      }`}
                    >
                      <div className="font-extrabold">
                        2. Tạo thành đơn mới
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          duplicateResolution === "create_new"
                            ? "text-emerald-100"
                            : "text-slate-500"
                        }`}
                      >
                        Giữ nguyên PO cũ, lưu thành mã mới (VD:{" "}
                        {existingPoToOverwrite.order_code}-2)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDuplicateResolution("overwrite");
                        setCreateCode(existingPoToOverwrite.order_code);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        duplicateResolution === "overwrite"
                          ? "bg-red-600 text-white border-red-600"
                          : "bg-white text-red-700 border-red-200 hover:bg-red-50"
                      }`}
                    >
                      <div className="font-extrabold">
                        3. Ghi đè lên PO cũ
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          duplicateResolution === "overwrite"
                            ? "text-red-100"
                            : "text-red-600/80"
                        }`}
                      >
                        Thay toàn bộ {existingPoToOverwrite.items.length} dòng
                        cũ bằng dữ liệu từ PDF
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Mã đơn / Mã PO
                </label>
                <input
                  value={createCode}
                  onChange={(e) => {
                    setCreateCode(e.target.value.toUpperCase());
                    if (
                      existingPoToOverwrite &&
                      e.target.value.toUpperCase() !==
                        existingPoToOverwrite.order_code
                    ) {
                      setExistingPoToOverwrite(null);
                    }
                  }}
                  placeholder="VD: PO-20261225-002"
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Ngày lập PO (tùy chọn)
                </label>
                <input
                  type="date"
                  value={createOrderDate}
                  onChange={(e) => setCreateOrderDate(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Số điện thoại (tùy chọn)
                </label>
                <input
                  type="tel"
                  value={createPhone}
                  onChange={(e) => setCreatePhone(e.target.value)}
                  placeholder="09xxxxxxxx"
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Tên khách hàng / Đơn vị *
                </label>
                <input
                  required
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="VD: Anh Sơn"
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-600">
                  Địa chỉ công trình (tùy chọn)
                </label>
                <input
                  value={createAddress}
                  onChange={(e) => setCreateAddress(e.target.value)}
                  placeholder="Địa chỉ giao hàng / công trình..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Danh sách sản phẩm & phụ kiện bán kèm *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setCreateLines((prev) => [
                      ...prev,
                      {
                        product_id: "",
                        product_name: "",
                        quantity: 1,
                        unit_price: "",
                      },
                    ])
                  }
                  className="text-xs font-bold text-brand-600 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm dòng
                </button>
              </div>

              <OrderLineRowsEditor
                lines={createLines}
                products={products}
                onChange={setCreateLines}
              />
            </div>

            <input
              value={createNote}
              onChange={(e) => setCreateNote(e.target.value)}
              placeholder="Ghi chú đơn hàng (tùy chọn)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="text-sm font-extrabold text-slate-700">
                Tổng đơn:{" "}
                <span className="text-red-600">
                  {formatVnd(
                    createLines.reduce(
                      (s, l) =>
                        s +
                        (Number(l.unit_price) || 0) *
                          (Number(l.quantity) || 1),
                      0
                    )
                  )}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={
                    createBusy ||
                    (Boolean(existingPoToOverwrite) &&
                      duplicateResolution === "none")
                  }
                  className={`px-5 py-2.5 rounded-xl text-white text-sm font-bold disabled:opacity-50 ${
                    existingPoToOverwrite && duplicateResolution === "overwrite"
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-brand-600 hover:bg-brand-700"
                  }`}
                >
                  {createBusy
                    ? "Đang lưu..."
                    : existingPoToOverwrite
                    ? duplicateResolution === "none"
                      ? "Hãy chọn 1 trong 3 cách xử lý ở trên"
                      : duplicateResolution === "overwrite"
                      ? `Xác nhận GHI ĐÈ ${existingPoToOverwrite.order_code}`
                      : duplicateResolution === "append"
                      ? `Ghi thêm dòng vào ${existingPoToOverwrite.order_code}`
                      : `Tạo đơn mới (${createCode || "DH..."})`
                    : "Tạo đơn / Đơn PO"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal Thêm sản phẩm / phụ kiện vào Đơn / PO có sẵn */}
      {addItemsTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAddItemsBusy(true);
              try {
                const ok = await patchOrder(addItemsTarget.id, {
                  action: "add_items",
                  items: extraLines.map((l) => ({
                    product_id: l.product_id || null,
                    product_name: l.product_name,
                    quantity: l.quantity,
                    unit_price: l.unit_price ? Number(l.unit_price) : 0,
                  })),
                });
                if (ok) setAddItemsTarget(null);
              } finally {
                setAddItemsBusy(false);
              }
            }}
            className="bg-white rounded-3xl w-full max-w-xl p-5 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900">
                  Thêm sản phẩm / phụ kiện vào đơn {addItemsTarget.order_code}
                </h3>
                <p className="text-xs text-slate-500">
                  Dùng để bổ sung phụ kiện bán kèm không có UID/SKU (đơn giá có
                  thể bỏ trống).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddItemsTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <OrderLineRowsEditor
              lines={extraLines}
              products={products}
              onChange={setExtraLines}
            />

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setExtraLines((prev) => [
                    ...prev,
                    {
                      product_id: "",
                      product_name: "",
                      quantity: 1,
                      unit_price: "",
                    },
                  ])
                }
                className="text-xs font-bold text-brand-600 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm dòng nữa
              </button>
              <button
                type="submit"
                disabled={addItemsBusy}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {addItemsBusy ? "Đang lưu..." : "Lưu thêm vào đơn"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Chỉnh sửa đơn hàng / Chỉnh giá & danh sách sản phẩm */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setEditBusy(true);
              try {
                const ok = await patchOrder(editTarget.id, {
                  action: "update_order",
                  customer_name: editName,
                  phone: editPhone,
                  address_detail: editAddress,
                  note: editNote,
                  shipping_fee: editShipping ? Number(editShipping) : 0,
                  discount_amount: editDiscount ? Number(editDiscount) : 0,
                  items: editLines.map((l) => ({
                    id: l.id,
                    product_id: l.product_id || null,
                    product_name: l.product_name,
                    variant_name: l.variant_name || null,
                    quantity: l.quantity,
                    unit_price: l.unit_price ? Number(l.unit_price) : 0,
                  })),
                });
                if (ok) setEditTarget(null);
              } finally {
                setEditBusy(false);
              }
            }}
            className="bg-white rounded-3xl w-full max-w-2xl p-5 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900">
                  Chỉnh sửa đơn & giá — {editTarget.order_code}
                </h3>
                <p className="text-xs text-slate-500">
                  Sửa tên sản phẩm, số lượng, đơn giá (bỏ trống = 0đ), phí ship
                  hoặc xóa/thêm dòng. Hệ thống tự tính lại tổng tiền.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Tên khách hàng *
                </label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Số điện thoại *
                </label>
                <input
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-600">
                  Địa chỉ
                </label>
                <input
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  Danh sách sản phẩm / phụ kiện ({editLines.length} dòng)
                </label>
                <div className="flex items-center gap-3">
                  {(() => {
                    const batch = warrantyBatchByCode.get(
                      editTarget.order_code.toUpperCase()
                    );
                    if (!batch || batch.devices.length === 0) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const grp = new Map<string, number>();
                          for (const d of batch.devices) {
                            grp.set(
                              d.product_name,
                              (grp.get(d.product_name) || 0) + 1
                            );
                          }
                          const newRows: DraftOrderLine[] = Array.from(
                            grp.entries()
                          ).map(([name, qty]) => ({
                            product_id: "",
                            product_name: name,
                            quantity: qty,
                            unit_price: "",
                          }));
                          setEditLines((prev) => [...newRows, ...prev]);
                        }}
                        className="text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg inline-flex items-center gap-1"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        + Kéo {batch.devices.length} thiết bị UID vào tính giá
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() =>
                      setEditLines((prev) => [
                        ...prev,
                        {
                          product_id: "",
                          product_name: "",
                          quantity: 1,
                          unit_price: "",
                        },
                      ])
                    }
                    className="text-xs font-bold text-brand-600 hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm dòng
                  </button>
                </div>
              </div>

              <OrderLineRowsEditor
                lines={editLines}
                products={products}
                onChange={setEditLines}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Phí vận chuyển (đ)
                </label>
                <VnNumberInput
                  value={editShipping}
                  onValueChange={(str) => setEditShipping(str || "0")}
                  placeholder="0"
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Giảm giá / Chiết khấu (đ)
                </label>
                <VnNumberInput
                  value={editDiscount}
                  onValueChange={(str) => setEditDiscount(str || "0")}
                  placeholder="0"
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                />
              </div>
              <div className="flex flex-col justify-end p-2.5 rounded-xl bg-red-50 border border-red-100 text-right">
                <span className="text-[11px] font-bold text-slate-500">
                  Tổng tiền sau sửa
                </span>
                <span className="text-base font-black text-red-600">
                  {formatVnd(
                    Math.max(
                      0,
                      editLines.reduce(
                        (s, l) =>
                          s +
                          (Number(l.unit_price) || 0) *
                            (Number(l.quantity) || 1),
                        0
                      ) -
                        (Number(editDiscount) || 0) +
                        (Number(editShipping) || 0)
                    )
                  )}
                </span>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">
                Ghi chú đơn hàng
              </label>
              <input
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {editBusy ? "Đang lưu..." : "Lưu chỉnh sửa đơn"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Thu tiền / Đặt cọc / Phiếu thu từng đợt cho đơn hàng & PO */}
      {receiptTarget && (() => {
        const orderRecs = receiptsByOrderId.get(receiptTarget.id) || [];
        const totalAmt = Number(receiptTarget.total_amount || 0);
        const paidAmt = orderRecs
          .filter((r) => r.status === "paid")
          .reduce((s, r) => s + Number(r.total_amount || 0), 0);
        const pendingAmt = orderRecs
          .filter((r) => r.status === "unpaid" || r.status === "cash_reported")
          .reduce((s, r) => s + Number(r.total_amount || 0), 0);
        const remainAmt = Math.max(0, totalAmt - paidAmt);
        const unbilledAmt = Math.max(0, totalAmt - paidAmt - pendingAmt);
        const isFullyBilled = totalAmt > 0 && unbilledAmt <= 0;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl w-full max-w-xl p-5 space-y-4 shadow-2xl my-auto">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-brand-600" />
                    Thu tiền & Đặt cọc — {receiptTarget.order_code}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Khách: <b>{receiptTarget.customer_name}</b>
                    {receiptTarget.phone ? ` • ${receiptTarget.phone}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tóm tắt công nợ */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500">
                    Tổng đơn
                  </div>
                  <div className="text-sm sm:text-base font-black text-slate-900">
                    {formatVnd(totalAmt)}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-700">
                    Đã thu
                  </div>
                  <div className="text-sm sm:text-base font-black text-emerald-700">
                    {formatVnd(paidAmt)}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-2xl border ${
                    remainAmt > 0
                      ? "bg-amber-50 border-amber-200"
                      : "bg-emerald-50 border-emerald-200"
                  }`}
                >
                  <div
                    className={`text-[11px] font-bold ${
                      remainAmt > 0 ? "text-amber-800" : "text-emerald-700"
                    }`}
                  >
                    Còn phải thu
                  </div>
                  <div
                    className={`text-sm sm:text-base font-black ${
                      remainAmt > 0 ? "text-red-600" : "text-emerald-700"
                    }`}
                  >
                    {remainAmt > 0 ? formatVnd(remainAmt) : "0đ (Đã đủ)"}
                  </div>
                </div>
              </div>

              {/* Ẩn hoàn toàn khung tạo phiếu mới nếu đã lập đủ 100% giá trị đơn */}
              {isFullyBilled ? (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-semibold ${
                    remainAmt <= 0
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-sky-50 border-sky-200 text-sky-900"
                  }`}
                >
                  {remainAmt <= 0 ? (
                    <>
                      ✓ Đơn <b>{receiptTarget.order_code}</b> đã thu đủ{" "}
                      <b>{formatVnd(paidAmt)}</b> (100% giá trị đơn).
                    </>
                  ) : (
                    <>
                      ✓ Đã lập đủ phiếu thu cho 100% giá trị đơn (Đã thu{" "}
                      <b>{formatVnd(paidAmt)}</b> + Chờ thu{" "}
                      <b>{formatVnd(pendingAmt)}</b>). Bấm <b>Copy QR</b>,{" "}
                      <b>Đã thu</b> hoặc <b>Hủy</b> ở danh sách bên dưới.
                    </>
                  )}
                </div>
              ) : (
              /* Form tạo phiếu thu đợt mới */
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const amt = Math.round(Number(recAmount) || 0);
                  if (amt <= 0) {
                    setRecMsg({ ok: false, text: "Vui lòng nhập số tiền > 0đ." });
                    return;
                  }
                  setRecBusy(true);
                  setRecMsg(null);
                  try {
                    const res = await fetch(
                      `/api/admin/orders/${receiptTarget.id}/receipts`,
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          amount: amt,
                          payment_method: recMethod,
                          account_type: recAccountType,
                          buyer_company_name:
                            recAccountType === "company" ? recBuyerCompany : null,
                          buyer_tax_code:
                            recAccountType === "company" ? recBuyerTaxCode : null,
                          buyer_invoice_email:
                            recAccountType === "company" ? recBuyerEmail : null,
                          mark_paid_now: recMarkPaidNow,
                          note: recNote,
                        }),
                      }
                    );
                    const data = await res.json();
                    if (!res.ok)
                      throw new Error(data.error || "Tạo phiếu thu thất bại.");
                    const created = data.receipt as OrderReceiptLite;
                    setOrderReceipts((prev) => [created, ...prev]);
                    if (data.order_status) {
                      setOrders((prev) =>
                        prev.map((o) =>
                          o.id === receiptTarget.id
                            ? { ...o, status: data.order_status as OrderStatus }
                            : o
                        )
                      );
                    }

                    const nextUnbilled = Math.max(0, unbilledAmt - amt);
                    setRecAmount(nextUnbilled > 0 ? String(nextUnbilled) : "");
                    setRecNote(
                      nextUnbilled > 0
                        ? `Thanh toán phần còn lại đơn ${receiptTarget.order_code}`
                        : ""
                    );

                    let msg = data.message as string;
                    if (!recMarkPaidNow && created.public_token) {
                      const url = `${window.location.origin}/phieu-thu/${created.receipt_code}-${created.public_token}`;
                      try {
                        await navigator.clipboard.writeText(url);
                        msg += " (Đã copy link VietQR gửi khách!)";
                      } catch {
                        // ignore clipboard error
                      }
                    }
                    setRecMsg({ ok: true, text: msg });
                  } catch (err) {
                    setRecMsg({
                      ok: false,
                      text:
                        err instanceof Error
                          ? err.message
                          : "Lỗi tạo phiếu thu.",
                    });
                  } finally {
                    setRecBusy(false);
                  }
                }}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
              >
                {/* Chọn TK nhận: Cá nhân hay Công ty (VAT) */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRecAccountType("personal")}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold transition ${
                      recAccountType === "personal"
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    TK Cá nhân (Không VAT)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecAccountType("company")}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold transition ${
                      recAccountType === "company"
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                    }`}
                  >
                    TK Công ty (Xuất VAT)
                  </button>
                </div>

                {recAccountType === "company" && (
                  <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                    <div className="text-[11px] font-bold text-indigo-900">
                      Thông tin Công ty bên mua (hiện trên phiếu thu VAT — tùy chọn):
                    </div>
                    <input
                      value={recBuyerCompany}
                      onChange={(e) => setRecBuyerCompany(e.target.value)}
                      placeholder="Tên Công ty khách hàng (VD: CÔNG TY TNHH ABC)"
                      className="w-full px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={recBuyerTaxCode}
                        onChange={(e) => setRecBuyerTaxCode(e.target.value)}
                        placeholder="Mã số thuế (MST)"
                        className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-mono"
                      />
                      <input
                        type="email"
                        value={recBuyerEmail}
                        onChange={(e) => setRecBuyerEmail(e.target.value)}
                        placeholder="Email nhận hóa đơn VAT"
                        className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Số tiền thu đợt này (đ) *
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {unbilledAmt > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecAmount(String(unbilledAmt));
                            setRecNote(
                              paidAmt > 0 || pendingAmt > 0
                                ? `Thanh toán phần còn lại đơn ${receiptTarget.order_code}`
                                : `Thanh toán đủ đơn ${receiptTarget.order_code}`
                            );
                          }}
                          className="px-2 py-0.5 rounded-md bg-brand-100 hover:bg-brand-200 text-brand-800 text-[11px] font-bold"
                        >
                          Chưa lập ({formatVnd(unbilledAmt)})
                        </button>
                      )}
                      {totalAmt > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const v = Math.min(
                                unbilledAmt,
                                Math.round((totalAmt * 0.3) / 1000) * 1000
                              );
                              setRecAmount(String(v));
                              setRecNote(
                                `Đặt cọc 30% đơn ${receiptTarget.order_code}`
                              );
                            }}
                            className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                          >
                            Cọc 30%
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const v = Math.min(
                                unbilledAmt,
                                Math.round((totalAmt * 0.5) / 1000) * 1000
                              );
                              setRecAmount(String(v));
                              setRecNote(
                                `Đặt cọc 50% đơn ${receiptTarget.order_code}`
                              );
                            }}
                            className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                          >
                            Cọc 50%
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <VnNumberInput
                    required
                    value={recAmount}
                    onValueChange={(str) => setRecAmount(str)}
                    placeholder="VD: 3.000.000"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-extrabold text-brand-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-bold text-slate-600">
                      Hình thức thanh toán
                    </label>
                    <select
                      value={recMethod}
                      onChange={(e) =>
                        setRecMethod(
                          e.target.value === "cash" ? "cash" : "vietqr"
                        )
                      }
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                    >
                      <option value="vietqr">Chuyển khoản VietQR</option>
                      <option value="cash">Tiền mặt</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600">
                      Trạng thái thu tiền
                    </label>
                    <select
                      value={recMarkPaidNow ? "paid" : "unpaid"}
                      onChange={(e) =>
                        setRecMarkPaidNow(e.target.value === "paid")
                      }
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                    >
                      <option value="paid">
                        ✓ Đã nhận tiền ngay (trừ công nợ luôn)
                      </option>
                      <option value="unpaid">
                        {recMethod === "vietqr"
                          ? "Chưa thu — Tạo link VietQR 24h gửi khách"
                          : "Chưa thu — Tạo phiếu chờ thu tiền mặt"}
                      </option>
                    </select>
                  </div>
                </div>

                <input
                  value={recNote}
                  onChange={(e) => setRecNote(e.target.value)}
                  placeholder="Nội dung đợt thu (VD: Khách cọc đợt 1 trước khi giao hàng)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />

                <button
                  type="submit"
                  disabled={recBusy}
                  className={`w-full py-2.5 rounded-xl text-white font-bold text-sm disabled:opacity-50 ${
                    recMarkPaidNow
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-brand-600 hover:bg-brand-700"
                  }`}
                >
                  {recBusy
                    ? "Đang xử lý..."
                    : recMarkPaidNow
                    ? `Ghi nhận đã thu ${
                        Number(recAmount) > 0
                          ? formatVnd(Number(recAmount))
                          : ""
                      }`
                    : recMethod === "vietqr"
                    ? `Tạo Phiếu thu & Copy link VietQR ${
                        Number(recAmount) > 0
                          ? formatVnd(Number(recAmount))
                          : ""
                      }`
                    : `Tạo Phiếu chờ thu Tiền mặt ${
                        Number(recAmount) > 0
                          ? formatVnd(Number(recAmount))
                          : ""
                      }`}
                </button>
              </form>
              )}

              {recMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold border ${
                    recMsg.ok
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-red-50 border-red-200 text-red-700"
                  }`}
                >
                  {recMsg.text}
                </div>
              )}

              {/* Lịch sử các đợt phiếu thu của đơn này */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-slate-600 uppercase">
                  Lịch sử phiếu thu của đơn {receiptTarget.order_code} (
                  {orderRecs.length})
                </div>
                {orderRecs.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-xl border border-slate-100">
                    Chưa có đợt thanh toán / phiếu thu nào.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {orderRecs.map((r) => (
                      <div
                        key={r.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-extrabold text-brand-700">
                              {r.receipt_code}
                            </span>
                            <span className="font-black text-slate-900">
                              {formatVnd(r.total_amount)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                r.status === "paid"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {r.status === "paid" ? "Đã thu" : "Chờ thu"}
                            </span>
                            <span className="text-[10px] text-slate-500 uppercase font-bold">
                              {r.payment_method}
                            </span>
                            {r.account_type === "company" && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                                TK Công ty
                              </span>
                            )}
                          </div>
                          {(r.buyer_company_name || r.buyer_tax_code) && (
                            <div className="text-[11px] text-indigo-800 font-semibold truncate">
                              {r.buyer_company_name}
                              {r.buyer_tax_code ? ` • MST: ${r.buyer_tax_code}` : ""}
                            </div>
                          )}
                          {r.note && (
                            <div className="text-[11px] text-slate-600 truncate">
                              {r.note}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400">
                            {formatDateTimeVN(r.paid_at || r.created_at)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/phieu-thu/${r.receipt_code}-${r.public_token}`;
                              navigator.clipboard.writeText(url);
                              setRecMsg({
                                ok: true,
                                text: `Đã copy link phiếu thu ${r.receipt_code}!`,
                              });
                            }}
                            className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                          >
                            Copy QR
                          </button>
                          {r.status !== "paid" && (
                            <button
                              type="button"
                              disabled={recBusy}
                              onClick={() => handleConfirmOrderReceiptPaid(r)}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                            >
                              Đã thu
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={recBusy}
                            onClick={() => {
                              setVoidingRecId(r.id);
                              setVoidingRecReason("Phiếu thu tạo trùng");
                            }}
                            className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[11px]"
                          >
                            Hủy
                          </button>
                        </div>

                        {voidingRecId === r.id && (
                          <div className="w-full pt-2 mt-1 border-t border-slate-200 flex flex-wrap items-center gap-1.5">
                            <input
                              value={voidingRecReason}
                              onChange={(e) =>
                                setVoidingRecReason(e.target.value)
                              }
                              placeholder="Lý do hủy phiếu..."
                              className="flex-1 min-w-[140px] px-2.5 py-1 rounded-lg border border-red-200 bg-white text-xs"
                            />
                            <button
                              type="button"
                              disabled={recBusy}
                              onClick={() =>
                                handleVoidOrderReceipt(r, voidingRecReason)
                              }
                              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px]"
                            >
                              Xác nhận hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVoidingRecId(null);
                                setVoidingRecReason("");
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold text-[11px]"
                            >
                              Thôi
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

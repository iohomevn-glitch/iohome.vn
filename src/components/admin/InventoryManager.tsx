"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  History,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import type {
  ComponentRole,
  InventoryBatch,
  InventoryMovement,
  InventoryMovementType,
  InventoryStockSku,
  InventoryUidItem,
  InventoryUidStatus,
  Product,
  UidSkuCatalogItem,
  WarrantyBrand,
} from "@/types/database";
import { formatDateTimeVN, formatDateVN, formatNumberVN, formatVnd } from "@/lib/format";
import { VnNumberInput } from "@/components/shared/VnNumberInput";
import { QrUidScanner } from "@/components/shared/QrUidScanner";
import { CameraBomAssemblyTab } from "@/components/admin/CameraBomAssemblyTab";

const UID_STATUS_META: Record<
  InventoryUidStatus,
  { label: string; cls: string }
> = {
  in_stock: { label: "Tồn sẵn bán", cls: "bg-emerald-100 text-emerald-800" },
  sold: { label: "Đã xuất bán", cls: "bg-blue-100 text-blue-800" },
  rma_defective: {
    label: "Kho lỗi (RMA)",
    cls: "bg-amber-100 text-amber-900",
  },
  scrapped: { label: "Thanh lý / Hỏng", cls: "bg-red-100 text-red-700" },
};

const MOVEMENT_META: Record<
  InventoryMovementType,
  { label: string; cls: string }
> = {
  inbound: { label: "Nhập kho", cls: "bg-emerald-100 text-emerald-800" },
  outbound_sale: { label: "Xuất bán", cls: "bg-blue-100 text-blue-800" },
  outbound_untracked: {
    label: "Xuất tồn cũ (chưa nhập)",
    cls: "bg-orange-100 text-orange-800",
  },
  return_restock: {
    label: "Hoàn kho nguyên seal",
    cls: "bg-teal-100 text-teal-800",
  },
  rma_in: { label: "Thu hồi Kho lỗi RMA", cls: "bg-amber-100 text-amber-900" },
  rma_repaired: {
    label: "RMA sửa xong → Tồn",
    cls: "bg-indigo-100 text-indigo-800",
  },
  rma_scrap: { label: "Thanh lý / Hỏng", cls: "bg-red-100 text-red-700" },
  adjust: { label: "Kiểm kho điều chỉnh", cls: "bg-slate-200 text-slate-700" },
  assembly_consume: {
    label: "Xuất linh kiện lắp ráp",
    cls: "bg-purple-100 text-purple-800",
  },
  assembly_output: {
    label: "Thành phẩm lắp ráp BOM",
    cls: "bg-cyan-100 text-cyan-900",
  },
};

interface DraftAccessoryRow {
  sku_code: string;
  item_name: string;
  unit: string;
  item_category: "component" | "accessory";
  component_role: ComponentRole | "";
  product_id: string;
  quantity: number;
  unit_cost: string;
  low_stock_threshold: number;
  sync_to_web: boolean;
}

export function InventoryManager({
  initialUids,
  initialAccessories,
  initialBatches,
  initialMovements,
  initialCatalog = [],
  products,
}: {
  initialUids: InventoryUidItem[];
  initialAccessories: InventoryStockSku[];
  initialBatches: InventoryBatch[];
  initialMovements: InventoryMovement[];
  initialCatalog?: UidSkuCatalogItem[];
  products: Pick<Product, "id" | "sku" | "slug" | "name">[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "overview" | "inbound" | "assembly" | "uids" | "ledger"
  >("overview");

  const [uids, setUids] = useState<InventoryUidItem[]>(initialUids);
  const [accessories, setAccessories] =
    useState<InventoryStockSku[]>(initialAccessories);
  const [batches, setBatches] = useState<InventoryBatch[]>(initialBatches);
  const [movements] = useState<InventoryMovement[]>(initialMovements);
  const [catalogItems, setCatalogItems] =
    useState<UidSkuCatalogItem[]>(initialCatalog);

  const [notice, setNotice] = useState<{
    ok: boolean;
    text: string;
    details?: string[];
  } | null>(null);

  // === TAB 2: NHẬP KHO ===
  const [inboundMode, setInboundMode] = useState<"uid" | "accessory">("uid");
  const [supplierName, setSupplierName] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [batchNote, setBatchNote] = useState("");
  const [inboundBusy, setInboundBusy] = useState(false);

  // Nhập lô UID
  const [uidText, setUidText] = useState("");
  const [uidCost, setUidCost] = useState("");
  const [uidProductId, setUidProductId] = useState("");
  const [uidProductName, setUidProductName] = useState("");
  const [uidBrand, setUidBrand] = useState<WarrantyBrand>("aivision");
  const [uidAllowLegacy, setUidAllowLegacy] = useState(false);
  const [hwMainboard, setHwMainboard] = useState("");
  const [hwLens, setHwLens] = useState("");
  const [hwShell, setHwShell] = useState("");
  const [hwNote, setHwNote] = useState("");
  const excelInputRef = useRef<HTMLInputElement>(null);

  // Nhập phụ kiện / linh kiện
  const [accRows, setAccRows] = useState<DraftAccessoryRow[]>([
    {
      sku_code: "",
      item_name: "",
      unit: "cái",
      item_category: "component",
      component_role: "mainboard",
      product_id: "",
      quantity: 10,
      unit_cost: "",
      low_stock_threshold: 5,
      sync_to_web: false,
    },
  ]);

  // === TAB 1: ĐIỀU CHỈNH PHỤ KIỆN INLINE ===
  const [adjustingAccId, setAdjustingAccId] = useState<string | null>(null);
  const [adjustAction, setAdjustAction] = useState<
    "outbound" | "restock" | "set_stock"
  >("outbound");
  const [adjustQty, setAdjustQty] = useState<number>(1);
  const [adjustNote, setAdjustNote] = useState("");
  const [accBusyId, setAccBusyId] = useState<string | null>(null);

  // === TAB 3: BỘ LỌC & THAO TÁC UID ===
  const [uidStatusFilter, setUidStatusFilter] = useState<
    "all" | InventoryUidStatus
  >("all");
  const [uidSearch, setUidSearch] = useState("");
  const [actionUidId, setActionUidId] = useState<string | null>(null);
  const [actionUidType, setActionUidType] = useState<
    "return_restock" | "mark_rma" | "rma_repaired" | "mark_scrapped" | null
  >(null);
  const [actionUidReason, setActionUidReason] = useState("");
  const [uidBusyId, setUidBusyId] = useState<string | null>(null);
  const [expandedHistoryUidId, setExpandedHistoryUidId] = useState<string | null>(
    null
  );

  // === KPI TỔNG QUAN ===
  const kpis = useMemo(() => {
    const inStockUids = uids.filter((u) => u.stock_status === "in_stock");
    const rmaUids = uids.filter((u) => u.stock_status === "rma_defective");
    const uidStockValue = inStockUids.reduce(
      (s, u) => s + Number(u.cost_price || 0),
      0
    );
    const accQtyTotal = accessories.reduce(
      (s, a) => s + Number(a.quantity_on_hand || 0),
      0
    );
    const accStockValue = accessories.reduce(
      (s, a) =>
        s + Number(a.quantity_on_hand || 0) * Number(a.avg_cost_price || 0),
      0
    );
    const lowStockAccs = accessories.filter(
      (a) => Number(a.quantity_on_hand || 0) <= Number(a.low_stock_threshold || 5)
    );
    const totalInboundValue = batches.reduce(
      (s, b) => s + Number(b.total_cost || 0),
      0
    );
    return {
      inStockUidCount: inStockUids.length,
      rmaCount: rmaUids.length,
      uidStockValue,
      accSkuCount: accessories.length,
      accQtyTotal,
      accStockValue,
      lowStockAccCount: lowStockAccs.length,
      batchCount: batches.length,
      totalInboundValue,
    };
  }, [uids, accessories, batches]);

  // Tổng hợp tồn kho UID theo nhóm SKU / Tên sản phẩm
  const uidSummaryBySku = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        serialSku: string | null;
        productName: string;
        brand: WarrantyBrand;
        inStock: number;
        sold: number;
        rma: number;
        scrapped: number;
        inStockValue: number;
        hasWebLink: boolean;
      }
    >();

    for (const u of uids) {
      const key = u.serial_sku || u.product_name;
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          serialSku: u.serial_sku,
          productName: u.product_name,
          brand: u.brand,
          inStock: 0,
          sold: 0,
          rma: 0,
          scrapped: 0,
          inStockValue: 0,
          hasWebLink: Boolean(u.product_id),
        };
        map.set(key, row);
      }
      if (u.product_id) row.hasWebLink = true;
      if (u.stock_status === "in_stock") {
        row.inStock += 1;
        row.inStockValue += Number(u.cost_price || 0);
      } else if (u.stock_status === "sold") {
        row.sold += 1;
      } else if (u.stock_status === "rma_defective") {
        row.rma += 1;
      } else if (u.stock_status === "scrapped") {
        row.scrapped += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.inStock - a.inStock);
  }, [uids]);

  const filteredUids = useMemo(() => {
    const q = uidSearch.trim().toLowerCase();
    return uids.filter((u) => {
      if (uidStatusFilter !== "all" && u.stock_status !== uidStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.uid.toLowerCase().includes(q) ||
        (u.decoded_serial || "").toLowerCase().includes(q) ||
        (u.serial_sku || "").toLowerCase().includes(q) ||
        u.product_name.toLowerCase().includes(q) ||
        (u.hardware_mainboard || "").toLowerCase().includes(q) ||
        (u.hardware_lens || "").toLowerCase().includes(q)
      );
    });
  }, [uids, uidStatusFilter, uidSearch]);

  async function handleReadUidExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      const extracted: string[] = [];
      for (const r of rows) {
        const keys = Object.keys(r);
        const preferred = keys.find((k) =>
          /uid|serial|ma_tem|ma_may|code/i.test(k.trim())
        );
        const val = String(r[preferred || keys[0]] || "").trim();
        if (val) extracted.push(val);
      }
      if (extracted.length === 0) {
        setNotice({
          ok: false,
          text: "File Excel không có mã UID / Serial nào.",
        });
        return;
      }
      setUidText((prev) =>
        prev.trim() ? `${prev.trim()}\n${extracted.join("\n")}` : extracted.join("\n")
      );
      setNotice({
        ok: true,
        text: `Đã đọc ${extracted.length} mã UID / Serial từ file "${file.name}". Kiểm tra giá vốn & bấm "Xác nhận lập phiếu nhập kho".`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi đọc file Excel/CSV.",
      });
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = "";
    }
  }

  async function handleSubmitInbound(e: React.FormEvent) {
    e.preventDefault();
    setInboundBusy(true);
    setNotice(null);
    try {
      if (inboundMode === "uid") {
        const list = uidText
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (list.length === 0) {
          setNotice({
            ok: false,
            text: "Vui lòng nhập hoặc dán ít nhất 1 mã UID / Serial.",
          });
          return;
        }

        const res = await fetch("/api/admin/inventory/inbound", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "uid",
            supplier_name: supplierName,
            received_date: receivedDate || undefined,
            note: batchNote,
            uids: list,
            unit_cost: uidCost ? Number(uidCost) : 0,
            product_id: uidProductId || null,
            product_name: uidProductName,
            brand: uidBrand,
            allow_legacy: uidAllowLegacy,
            hardware_mainboard: hwMainboard || null,
            hardware_lens: hwLens || null,
            hardware_shell_material: hwShell || null,
            hardware_note: hwNote || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setNotice({
            ok: false,
            text: data.error || "Lập phiếu nhập UID thất bại.",
            details: Array.isArray(data.errors) ? data.errors.slice(0, 8) : undefined,
          });
          return;
        }

        if (data.batch) setBatches((prev) => [data.batch as InventoryBatch, ...prev]);
        if (Array.isArray(data.items) && data.items.length > 0) {
          setUids((prev) => [...(data.items as InventoryUidItem[]), ...prev]);
        }
        setUidText("");
        setBatchNote("");
        setNotice({
          ok: true,
          text: data.message,
          details:
            Array.isArray(data.errors) && data.errors.length > 0
              ? data.errors.slice(0, 8)
              : undefined,
        });
        router.refresh();
      } else {
        const payloadAccs = accRows
          .map((r) => ({
            sku_code: r.sku_code.trim().toUpperCase(),
            item_name: r.item_name.trim(),
            unit: r.unit.trim() || "cái",
            item_category: r.item_category,
            component_role:
              r.item_category === "component" ? r.component_role || null : null,
            product_id: r.product_id || null,
            quantity: Number(r.quantity) || 0,
            unit_cost: r.unit_cost ? Number(r.unit_cost) : 0,
            low_stock_threshold: Number(r.low_stock_threshold) || 5,
            sync_to_web:
              r.item_category === "component" ? false : r.sync_to_web,
          }))
          .filter((r) => r.sku_code && r.item_name && r.quantity > 0);

        if (payloadAccs.length === 0) {
          setNotice({
            ok: false,
            text: "Vui lòng nhập ít nhất 1 dòng phụ kiện hợp lệ (Mã SKU, Tên và Số lượng > 0).",
          });
          return;
        }

        const res = await fetch("/api/admin/inventory/inbound", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "accessory",
            supplier_name: supplierName,
            received_date: receivedDate || undefined,
            note: batchNote,
            accessories: payloadAccs,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setNotice({
            ok: false,
            text: data.error || "Lập phiếu nhập phụ kiện thất bại.",
          });
          return;
        }

        if (data.batch) setBatches((prev) => [data.batch as InventoryBatch, ...prev]);
        if (Array.isArray(data.accessories)) {
          const map = new Map(accessories.map((a) => [a.id, a]));
          for (const a of data.accessories as InventoryStockSku[]) {
            map.set(a.id, a);
          }
          setAccessories(Array.from(map.values()));
        }
        setAccRows([
          {
            sku_code: "",
            item_name: "",
            unit: "cái",
            item_category: "component",
            component_role: "mainboard",
            product_id: "",
            quantity: 10,
            unit_cost: "",
            low_stock_threshold: 5,
            sync_to_web: false,
          },
        ]);
        setBatchNote("");
        setNotice({ ok: true, text: data.message });
        router.refresh();
      }
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi kết nối máy chủ.",
      });
    } finally {
      setInboundBusy(false);
    }
  }

  async function handleAccessoryAdjust(sku: InventoryStockSku) {
    setAccBusyId(sku.id);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/inventory/accessories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: sku.id,
          action: adjustAction,
          quantity: adjustQty,
          note: adjustNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ ok: false, text: data.error || "Điều chỉnh tồn thất bại." });
        return;
      }
      if (data.sku) {
        setAccessories((prev) =>
          prev.map((a) => (a.id === sku.id ? (data.sku as InventoryStockSku) : a))
        );
      }
      setAdjustingAccId(null);
      setAdjustNote("");
      setNotice({ ok: true, text: data.message });
      router.refresh();
    } catch {
      setNotice({ ok: false, text: "Lỗi kết nối máy chủ." });
    } finally {
      setAccBusyId(null);
    }
  }

  async function handleToggleAccessorySync(sku: InventoryStockSku) {
    setAccBusyId(sku.id);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/inventory/accessories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: sku.id, action: "toggle_sync" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ ok: false, text: data.error || "Cập nhật thất bại." });
        return;
      }
      if (data.sku) {
        setAccessories((prev) =>
          prev.map((a) => (a.id === sku.id ? (data.sku as InventoryStockSku) : a))
        );
      }
      setNotice({ ok: true, text: data.message });
    } finally {
      setAccBusyId(null);
    }
  }

  async function handleUidStatusAction(uidItem: InventoryUidItem) {
    if (!actionUidType) return;
    setUidBusyId(uidItem.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/inventory/uids/${uidItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: actionUidType,
          reason: actionUidReason,
          void_warranty: actionUidType === "return_restock",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ ok: false, text: data.error || "Thao tác thất bại." });
        return;
      }
      if (data.item) {
        setUids((prev) =>
          prev.map((u) => (u.id === uidItem.id ? (data.item as InventoryUidItem) : u))
        );
      }
      setActionUidId(null);
      setActionUidType(null);
      setActionUidReason("");
      setNotice({ ok: true, text: data.message });
      router.refresh();
    } catch {
      setNotice({ ok: false, text: "Lỗi kết nối máy chủ." });
    } finally {
      setUidBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Boxes className="w-6 h-6 text-brand-600" />
            Kho hàng Hybrid (UID &amp; Phụ kiện)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Nhập kho lô UID kèm Giá vốn &amp; Mainboard/Ống kính (Chỉ Admin), theo dõi Kho lỗi RMA &amp; tự đồng bộ tồn lên Website
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveTab("inbound");
            setNotice(null);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          Lập phiếu nhập kho
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-card space-y-1">
          <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
            <span>Tồn kho UID sẵn bán</span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700">
            {formatNumberVN(kpis.inStockUidCount, 0)} máy
          </div>
          <div className="text-[11px] text-slate-500">
            Giá trị tồn vốn: <b className="text-slate-800">{formatVnd(kpis.uidStockValue)}</b>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-card space-y-1">
          <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
            <span>Kho Phụ kiện / Vật tư</span>
            <Boxes className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {formatNumberVN(kpis.accQtyTotal, 0)}{" "}
            <span className="text-xs font-bold text-slate-400">
              ({kpis.accSkuCount} mã)
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            Vốn: <b className="text-slate-800">{formatVnd(kpis.accStockValue)}</b>
            {kpis.lowStockAccCount > 0 && (
              <span className="ml-1.5 text-red-600 font-bold">
                • {kpis.lowStockAccCount} sắp hết
              </span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-card space-y-1">
          <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
            <span>Kho lỗi / Chờ sửa (RMA)</span>
            <Wrench className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700">
            {formatNumberVN(kpis.rmaCount, 0)} máy
          </div>
          <div className="text-[11px] text-slate-400">
            Tách biệt, không cộng vào hàng bán mới
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-card space-y-1">
          <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
            <span>Tổng Phiếu nhập kho</span>
            <History className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {formatNumberVN(kpis.batchCount, 0)} phiếu
          </div>
          <div className="text-[11px] text-slate-500">
            Tổng nhập: <b className="text-slate-800">{formatVnd(kpis.totalInboundValue)}</b>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200">
        {(
          [
            ["overview", `Tồn kho tổng hợp (${uidSummaryBySku.length + accessories.length})`],
            ["inbound", "+ Nhập kho mới"],
            ["assembly", "Lắp ráp & BOM Camera"],
            ["uids", `Danh sách UID & RMA (${uids.length})`],
            ["ledger", `Phiếu nhập & Sổ kho (${movements.length})`],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => {
              setActiveTab(val);
              setNotice(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === val
                ? "bg-brand-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
            notice.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <div className="font-bold">{notice.text}</div>
          {notice.details && notice.details.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              {notice.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* === TAB 1: TỒN KHO TỔNG HỢP (UID THEO SKU + PHỤ KIỆN) === */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* Tồn kho thiết bị UID */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-slate-900 text-sm sm:text-base">
                1. Tồn kho Thiết bị có tem UID ({uidSummaryBySku.length} dòng SP)
              </h2>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("inbound");
                  setInboundMode("uid");
                }}
                className="text-xs font-bold text-brand-600 hover:underline"
              >
                + Nhập thêm lô UID
              </button>
            </div>

            {uidSummaryBySku.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 text-center text-xs text-slate-500">
                Chưa có lô thiết bị UID nào trong kho. Bấm <b>+ Nhập kho mới</b> để nhập lô UID đầu tiên từ xưởng.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-3">Sản phẩm / SKU Tem</th>
                      <th className="py-2 px-2 text-center">Sẵn bán</th>
                      <th className="py-2 px-2 text-center">Đã bán</th>
                      <th className="py-2 px-2 text-center">Kho lỗi RMA</th>
                      <th className="py-2 pl-2 text-right">Giá trị tồn vốn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {uidSummaryBySku.map((r) => (
                      <tr key={r.key} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-slate-900">
                            {r.productName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                            {r.serialSku && (
                              <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                SKU: {r.serialSku}
                              </span>
                            )}
                            <span className="uppercase font-bold text-brand-700">
                              {r.brand}
                            </span>
                            {r.hasWebLink && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                                ✓ Đồng bộ tồn Web
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full font-extrabold ${
                              r.inStock <= 3
                                ? "bg-red-100 text-red-700"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {formatNumberVN(r.inStock, 0)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-semibold text-slate-600">
                          {formatNumberVN(r.sold, 0)}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          {r.rma > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
                              {formatNumberVN(r.rma, 0)}
                            </span>
                          ) : (
                            <span className="text-slate-300">0</span>
                          )}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-bold text-slate-800">
                          {formatVnd(r.inStockValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Tồn kho Phụ kiện / Vật tư không tem UID */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-slate-900 text-sm sm:text-base">
                2. Kho Phụ kiện &amp; Vật tư không tem UID ({accessories.length} mã)
              </h2>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("inbound");
                  setInboundMode("accessory");
                }}
                className="text-xs font-bold text-brand-600 hover:underline"
              >
                + Nhập thêm phụ kiện
              </button>
            </div>

            {accessories.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 text-center text-xs text-slate-500">
                Chưa có phụ kiện/vật tư nào (VD: Dây mạng, Nguồn 12V, Switch PoE, Remote...). Bấm <b>+ Nhập thêm phụ kiện</b> để tạo.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {accessories.map((acc) => {
                  const isLow =
                    Number(acc.quantity_on_hand) <=
                    Number(acc.low_stock_threshold || 5);
                  const isOpen = adjustingAccId === acc.id;
                  return (
                    <div key={acc.id} className="py-3 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                acc.item_category === "component"
                                  ? "bg-purple-100 text-purple-800"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {acc.item_category === "component"
                                ? "Linh kiện BOM"
                                : "Phụ kiện"}
                            </span>
                            <span className="font-mono text-xs font-extrabold text-brand-700 bg-brand-50 px-2 py-0.5 rounded">
                              {acc.sku_code}
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {acc.item_name}
                            </span>
                            {isLow && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                Sắp hết (≤ {acc.low_stock_threshold})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>
                              Giá vốn TB: <b className="text-slate-700">{formatVnd(acc.avg_cost_price)}</b>/{acc.unit}
                            </span>
                            <span>
                              Giá trị tồn:{" "}
                              <b className="text-slate-800">
                                {formatVnd(
                                  Number(acc.quantity_on_hand) *
                                    Number(acc.avg_cost_price)
                                )}
                              </b>
                            </span>
                            {acc.product_id && (
                              <button
                                type="button"
                                disabled={accBusyId === acc.id}
                                onClick={() => handleToggleAccessorySync(acc)}
                                className={`font-bold underline ${
                                  acc.sync_to_web
                                    ? "text-emerald-700"
                                    : "text-slate-400"
                                }`}
                              >
                                {acc.sync_to_web
                                  ? "✓ Đang đồng bộ Web"
                                  : "Đã tắt đồng bộ Web"}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-3 py-1 rounded-xl text-sm font-black ${
                              isLow
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            }`}
                          >
                            {formatNumberVN(acc.quantity_on_hand, 0)} {acc.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isOpen) {
                                setAdjustingAccId(null);
                              } else {
                                setAdjustingAccId(acc.id);
                                setAdjustAction("outbound");
                                setAdjustQty(1);
                                setAdjustNote("");
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                          >
                            {isOpen ? "Đóng" : "Xuất / Kiểm kho"}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-end gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Thao tác
                            </label>
                            <select
                              value={adjustAction}
                              onChange={(e) =>
                                setAdjustAction(
                                  e.target.value as
                                    | "outbound"
                                    | "restock"
                                    | "set_stock"
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                            >
                              <option value="outbound">Xuất kho (-)</option>
                              <option value="restock">Hoàn / Nhập thêm (+)</option>
                              <option value="set_stock">Kiểm kê đặt lại tồn (=)</option>
                            </select>
                          </div>
                          <div className="w-24">
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Số lượng ({acc.unit})
                            </label>
                            <VnNumberInput
                              value={adjustQty}
                              onValueChange={(_, num) => setAdjustQty(num)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-center"
                            />
                          </div>
                          <div className="flex-1 min-w-[160px]">
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Lý do / Ghi chú
                            </label>
                            <input
                              value={adjustNote}
                              onChange={(e) => setAdjustNote(e.target.value)}
                              placeholder="VD: Xuất kèm đơn PO / Kiểm kho cuối tháng..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={accBusyId === acc.id}
                            onClick={() => handleAccessoryAdjust(acc)}
                            className="px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {accBusyId === acc.id ? "Đang lưu..." : "Xác nhận"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* === TAB 2: LẬP PHIẾU NHẬP KHO MỚI === */}
      {activeTab === "inbound" && (
        <form
          onSubmit={handleSubmitInbound}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-slate-900 text-base">
              Lập Phiếu nhập kho mới
            </h2>
            <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setInboundMode("uid")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  inboundMode === "uid"
                    ? "bg-white text-brand-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Nhập lô Thiết bị UID
              </button>
              <button
                type="button"
                onClick={() => setInboundMode("accessory")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  inboundMode === "accessory"
                    ? "bg-white text-brand-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Nhập Linh kiện BOM / Phụ kiện (SL)
              </button>
            </div>
          </div>

          {/* Thông tin chung phiếu nhập */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600">
                Nhà cung cấp / Xưởng sản xuất
              </label>
              <input
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="VD: Xưởng AI Vision Thâm Quyến / NPP..."
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Ngày nhập kho (bỏ trống = hôm nay)
              </label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Ghi chú phiếu nhập
              </label>
              <input
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                placeholder="VD: Lô hàng T12/2026 đợt 2..."
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {inboundMode === "uid" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    Giá vốn nhập / 1 máy (₫ — Chỉ Admin)
                  </label>
                  <VnNumberInput
                    value={uidCost}
                    emptyWhenZero
                    onValueChange={(str) => setUidCost(str)}
                    placeholder="VD: 380.000"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-right"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    Thương hiệu (nếu SKU chưa có trong Danh mục)
                  </label>
                  <select
                    value={uidBrand}
                    onChange={(e) =>
                      setUidBrand(e.target.value as WarrantyBrand)
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="aivision">AI VISION</option>
                    <option value="iohome">IOHOME.VN</option>
                    <option value="sefort">SEFORT</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    Liên kết SP Web (tùy chọn — để đồng bộ tồn)
                  </label>
                  <select
                    value={uidProductId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setUidProductId(pid);
                      const found = products.find((p) => p.id === pid);
                      if (found && !uidProductName) {
                        setUidProductName(found.name);
                      }
                    }}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">-- Tự nhận theo Danh mục SKU Tem --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.sku}] {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  Tên sản phẩm dự phòng (bỏ trống sẽ tự lấy theo Danh mục SKU Tem)
                </label>
                <input
                  value={uidProductName}
                  onChange={(e) => setUidProductName(e.target.value)}
                  placeholder="Chỉ cần điền nếu mã chưa có trong Danh mục SKU Tem..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {/* Phần cứng lô nhập (Mainboard / Ống kính / Vỏ) */}
              <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-100 space-y-2.5">
                <div className="text-xs font-extrabold text-cyan-300 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4" />
                  Thông số phần cứng của lô nhập này (tùy chọn — tự kế thừa sang Bảo hành khi bán)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    value={hwMainboard}
                    onChange={(e) => setHwMainboard(e.target.value)}
                    placeholder="Mainboard (VD: GK7205V200)"
                    className="px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    value={hwLens}
                    onChange={(e) => setHwLens(e.target.value)}
                    placeholder="Ống kính (VD: 3.6mm F1.6)"
                    className="px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    value={hwShell}
                    onChange={(e) => setHwShell(e.target.value)}
                    placeholder="Chất liệu vỏ (VD: Kim loại)"
                    className="px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    value={hwNote}
                    onChange={(e) => setHwNote(e.target.value)}
                    placeholder="Ghi chú lô xưởng..."
                    className="px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Ô nhập danh sách UID / Serial */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    Danh sách mã UID (Mask12) hoặc Serial gốc 18/21 ký tự từ xưởng (mỗi dòng 1 mã) *
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={excelInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={handleReadUidExcel}
                    />
                    <button
                      type="button"
                      onClick={() => excelInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Đọc từ Excel/CSV
                    </button>
                    <QrUidScanner
                      compact
                      buttonLabel="Quét camera"
                      onScan={(code) =>
                        setUidText((prev) =>
                          prev.trim() ? `${prev.trim()}\n${code}` : code
                        )
                      }
                    />
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={uidText}
                  onChange={(e) => setUidText(e.target.value)}
                  placeholder={
                    "Dán mã Mask12 (AWTN-RXLD-MYXG) hoặc Serial gốc từ xưởng (020216011112Y0102D359)...\nMáy tự động mã hóa Serial → Mask12 & khớp Danh mục SKU Tem!"
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uidAllowLegacy}
                    onChange={(e) => setUidAllowLegacy(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Cho phép mã cũ chưa tạo Mask12 (Serial / tem cũ ngoài chuẩn 18-21 ký tự)
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Danh sách phụ kiện / vật tư nhập kho ({accRows.length} dòng)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setAccRows((prev) => [
                      ...prev,
                      {
                        sku_code: "",
                        item_name: "",
                        unit: "cái",
                        item_category: "component",
                        component_role: "mainboard",
                        product_id: "",
                        quantity: 10,
                        unit_cost: "",
                        low_stock_threshold: 5,
                        sync_to_web: false,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm dòng
                </button>
              </div>

              {accRows.map((row, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      required
                      value={row.sku_code}
                      onChange={(e) =>
                        setAccRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, sku_code: e.target.value.toUpperCase() }
                              : r
                          )
                        )
                      }
                      placeholder="Mã SKU *"
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono uppercase"
                    />
                    <input
                      required
                      value={row.item_name}
                      onChange={(e) =>
                        setAccRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, item_name: e.target.value } : r
                          )
                        )
                      }
                      placeholder="Tên phụ kiện / vật tư *"
                      className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                    />
                    <input
                      value={row.unit}
                      onChange={(e) =>
                        setAccRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, unit: e.target.value } : r
                          )
                        )
                      }
                      placeholder="ĐVT (cái/cuộn)"
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-center"
                    />
                    <VnNumberInput
                      required
                      value={row.quantity}
                      onValueChange={(_, num) =>
                        setAccRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, quantity: Math.max(1, num || 1) }
                              : r
                          )
                        )
                      }
                      placeholder="SL *"
                      title="Số lượng nhập"
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-center"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <select
                      value={row.item_category}
                      onChange={(e) => {
                        const cat = e.target.value as "component" | "accessory";
                        setAccRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  item_category: cat,
                                  sync_to_web: cat === "accessory",
                                }
                              : r
                          )
                        );
                      }}
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                    >
                      <option value="component">Linh kiện lắp ráp (BOM)</option>
                      <option value="accessory">Phụ kiện bán kèm</option>
                    </select>
                    {row.item_category === "component" ? (
                      <select
                        value={row.component_role}
                        onChange={(e) =>
                          setAccRows((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    component_role: e.target.value as
                                      | ComponentRole
                                      | "",
                                  }
                                : r
                            )
                          )
                        }
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        <option value="mainboard">Vai trò: Mainboard</option>
                        <option value="lens">Vai trò: Ống kính</option>
                        <option value="shell">Vai trò: Vỏ camera</option>
                        <option value="poe">Vai trò: Module PoE</option>
                        <option value="cable">Vai trò: Cáp / Đuôi mạng</option>
                        <option value="power">Vai trò: Nguồn</option>
                        <option value="box">Vai trò: Hộp / Tem</option>
                        <option value="other">Vai trò: Khác</option>
                      </select>
                    ) : (
                      <select
                        value={row.product_id}
                        onChange={(e) => {
                          const pid = e.target.value;
                          const found = products.find((p) => p.id === pid);
                          setAccRows((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    product_id: pid,
                                    sku_code: r.sku_code || found?.sku || "",
                                    item_name: r.item_name || found?.name || "",
                                  }
                                : r
                            )
                          );
                        }}
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        <option value="">-- Không liên kết Web --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.sku}] {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <VnNumberInput
                      value={row.unit_cost}
                      emptyWhenZero
                      onValueChange={(str) =>
                        setAccRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, unit_cost: str } : r
                          )
                        )
                      }
                      placeholder="Giá vốn / ĐVT (₫)"
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-right"
                    />
                    {row.item_category === "accessory" ? (
                      <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.sync_to_web}
                          onChange={(e) =>
                            setAccRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, sync_to_web: e.target.checked }
                                  : r
                              )
                            )
                          }
                          className="rounded border-slate-300"
                        />
                        Đồng bộ Web
                      </label>
                    ) : (
                      <span className="sm:col-span-2 text-[10px] text-purple-700 font-semibold">
                        Kho nội bộ BOM
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={accRows.length <= 1}
                      onClick={() =>
                        setAccRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="sm:col-span-1 p-1.5 text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-30 justify-self-end"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={inboundBusy}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <ArrowDownCircle className="w-4 h-4" />
              {inboundBusy ? "Đang lưu phiếu nhập..." : "Xác nhận lập phiếu nhập kho"}
            </button>
          </div>
        </form>
      )}

      {/* === TAB 2B: LẮP RÁP & BOM CAMERA === */}
      {activeTab === "assembly" && (
        <CameraBomAssemblyTab
          catalogItems={catalogItems}
          stockSkus={accessories}
          onCatalogUpdated={(next) => setCatalogItems(next)}
          onAssemblyCompleted={({ batch, uids: newUids }) => {
            if (batch) setBatches((prev) => [batch, ...prev]);
            if (Array.isArray(newUids) && newUids.length > 0) {
              setUids((prev) => [...newUids, ...prev]);
            }
          }}
        />
      )}

      {/* === TAB 3: DANH SÁCH UID & KHO LỖI RMA === */}
      {activeTab === "uids" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", `Tất cả (${uids.length})`],
                  [
                    "in_stock",
                    `Tồn sẵn bán (${uids.filter((u) => u.stock_status === "in_stock").length})`,
                  ],
                  [
                    "sold",
                    `Đã bán (${uids.filter((u) => u.stock_status === "sold").length})`,
                  ],
                  [
                    "rma_defective",
                    `Kho lỗi RMA (${uids.filter((u) => u.stock_status === "rma_defective").length})`,
                  ],
                  [
                    "scrapped",
                    `Thanh lý (${uids.filter((u) => u.stock_status === "scrapped").length})`,
                  ],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setUidStatusFilter(val)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    uidStatusFilter === val
                      ? "bg-brand-600 text-white border-brand-600"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={uidSearch}
                onChange={(e) => setUidSearch(e.target.value)}
                placeholder="Tìm UID, Serial, SKU, Mainboard..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {filteredUids.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-xl">
              Không có thiết bị UID nào khớp bộ lọc.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredUids.map((u) => {
                const stMeta =
                  UID_STATUS_META[u.stock_status] || UID_STATUS_META.in_stock;
                const isActionOpen = actionUidId === u.id;
                const isHistOpen = expandedHistoryUidId === u.id;
                const historyArr = Array.isArray(u.history_json)
                  ? u.history_json
                  : [];

                return (
                  <div key={u.id} className="py-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {u.warranty_id ? (
                            <Link
                              href={`/admin/warranties/${u.warranty_id}`}
                              className="font-mono font-extrabold text-brand-700 hover:underline text-xs sm:text-sm"
                            >
                              {u.uid}
                            </Link>
                          ) : (
                            <span className="font-mono font-extrabold text-slate-900 text-xs sm:text-sm">
                              {u.uid}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stMeta.cls}`}
                          >
                            {stMeta.label}
                          </span>
                          {Number(u.cost_price) > 0 && (
                            <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                              Vốn: {formatVnd(u.cost_price)}
                            </span>
                          )}
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-800">
                          {u.product_name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>Nhập: {formatDateVN(u.received_at)}</span>
                          {u.sold_at && <span>Bán: {formatDateVN(u.sold_at)}</span>}
                          {u.hardware_mainboard && (
                            <span className="text-cyan-800 font-semibold">
                              Main: {u.hardware_mainboard}
                            </span>
                          )}
                          {u.hardware_lens && (
                            <span>Ống kính: {u.hardware_lens}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {u.stock_status === "sold" && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionUidId(u.id);
                              setActionUidType("return_restock");
                              setActionUidReason("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Hoàn kho
                          </button>
                        )}
                        {(u.stock_status === "in_stock" ||
                          u.stock_status === "sold") && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionUidId(u.id);
                              setActionUidType("mark_rma");
                              setActionUidReason("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            Kho lỗi RMA
                          </button>
                        )}
                        {u.stock_status === "rma_defective" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setActionUidId(u.id);
                                setActionUidType("rma_repaired");
                                setActionUidReason("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Sửa xong → Tồn
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionUidId(u.id);
                                setActionUidType("mark_scrapped");
                                setActionUidReason("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold"
                            >
                              Thanh lý / Hỏng
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryUidId(isHistOpen ? null : u.id)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold"
                        >
                          <History className="w-3.5 h-3.5" />
                          Lịch sử ({historyArr.length})
                        </button>
                      </div>
                    </div>

                    {isActionOpen && actionUidType && (
                      <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center gap-2">
                        <input
                          value={actionUidReason}
                          onChange={(e) => setActionUidReason(e.target.value)}
                          placeholder={
                            actionUidType === "return_restock"
                              ? "Lý do hoàn kho (VD: Khách bom hàng nguyên seal — tự hủy BH cũ)..."
                              : actionUidType === "rma_repaired"
                              ? "Ghi chú sửa chữa (VD: Xưởng đã thay mainboard, test OK)..."
                              : "Nhập lý do / ghi chú tình trạng lỗi..."
                          }
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                        />
                        <button
                          type="button"
                          disabled={uidBusyId === u.id}
                          onClick={() => handleUidStatusAction(u)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
                        >
                          {uidBusyId === u.id ? "Đang xử lý..." : "Xác nhận"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionUidId(null);
                            setActionUidType(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-600"
                        >
                          Hủy
                        </button>
                      </div>
                    )}

                    {isHistOpen && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        {historyArr.length === 0 ? (
                          <div className="text-[11px] text-slate-400">
                            Chưa có lịch sử thao tác.
                          </div>
                        ) : (
                          [...historyArr].reverse().map((h, i) => (
                            <div
                              key={`${h.at}-${i}`}
                              className="text-[11px] bg-white rounded-lg border border-slate-200/70 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1"
                            >
                              <div>
                                <span className="font-bold text-slate-800">
                                  {h.action}
                                </span>
                                <span className="text-slate-500 ml-1.5">
                                  • <b>{h.actor_name}</b>
                                  {h.actor_email ? ` (${h.actor_email})` : ""}
                                </span>
                                {h.note && (
                                  <span className="text-slate-500 ml-1.5">
                                    • {h.note}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[10px] text-slate-400">
                                {formatDateTimeVN(h.at)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* === TAB 4: PHIẾU NHẬP & SỔ CÁI NHẬP/XUẤT KHO === */}
      {activeTab === "ledger" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
            <h2 className="font-extrabold text-slate-900 text-sm sm:text-base">
              Danh sách Phiếu nhập kho ({batches.length})
            </h2>
            {batches.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-500 bg-slate-50 rounded-xl">
                Chưa có phiếu nhập kho nào.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <div
                    key={b.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-brand-700">
                          {b.batch_code}
                        </span>
                        <span className="font-bold text-slate-900">
                          {b.supplier_name || "Nhập kho"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">
                          +{formatNumberVN(b.total_items, 0)} SP
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Lập bởi: <b>{b.created_by_name || "Admin"}</b>
                        {b.created_by_email ? ` (${b.created_by_email})` : ""} •{" "}
                        {formatDateTimeVN(b.received_at)}
                        {b.note ? ` • ${b.note}` : ""}
                      </div>
                    </div>
                    <div className="font-extrabold text-slate-900 text-sm">
                      {formatVnd(b.total_cost)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-slate-900 text-sm sm:text-base">
                Sổ cái biến động Nhập / Xuất / Hoàn / RMA (200 dòng mới nhất)
              </h2>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Làm mới
              </button>
            </div>
            {movements.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-500 bg-slate-50 rounded-xl">
                Chưa có phát sinh biến động kho nào.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {movements.map((m) => {
                  const meta =
                    MOVEMENT_META[m.movement_type] || MOVEMENT_META.adjust;
                  return (
                    <div
                      key={m.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                          {m.uid && (
                            <span className="font-mono font-bold text-brand-700">
                              {m.uid}
                            </span>
                          )}
                          {m.sku_code && (
                            <span className="font-mono font-bold text-slate-700">
                              [{m.sku_code}]
                            </span>
                          )}
                          <span className="font-semibold text-slate-900 truncate">
                            {m.item_name}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Tài khoản: <b>{m.actor_name}</b>
                          {m.actor_email ? ` (${m.actor_email})` : ""}
                          {m.note ? ` • ${m.note}` : ""}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-extrabold inline-flex items-center gap-0.5 ${
                            m.qty_delta > 0
                              ? "text-emerald-700"
                              : m.qty_delta < 0
                              ? "text-red-600"
                              : "text-amber-700"
                          }`}
                        >
                          {m.qty_delta > 0 ? (
                            <ArrowDownCircle className="w-3.5 h-3.5" />
                          ) : m.qty_delta < 0 ? (
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                          ) : null}
                          {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {formatDateTimeVN(m.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

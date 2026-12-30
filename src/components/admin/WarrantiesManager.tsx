"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Calendar,
  Clock,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import type {
  DeviceWarranty,
  Product,
  Profile,
  UidSkuCatalogItem,
  WarrantyBrand,
} from "@/types/database";
import { QrUidScanner } from "@/components/shared/QrUidScanner";
import { UidSkuCatalogTab } from "@/components/admin/UidSkuCatalogTab";
import { calculateWarrantyRemaining } from "@/lib/warranty";
import { formatDateVN } from "@/lib/format";

const SOURCE_BADGE: Record<string, { label: string; cls: string }> = {
  customer_otp: { label: "OTP Email", cls: "bg-sky-100 text-sky-800" },
  auto_7d: { label: "Tự kích hoạt 7 ngày", cls: "bg-purple-100 text-purple-800" },
  install_ticket: { label: "Phiếu lắp đặt", cls: "bg-indigo-100 text-indigo-800" },
  swap: { label: "Đổi mới 1-1", cls: "bg-amber-100 text-amber-900" },
  staff: { label: "Nhân viên", cls: "bg-slate-100 text-slate-700" },
};

const BRAND_BADGE: Record<WarrantyBrand, { label: string; cls: string }> = {
  iohome: { label: "IOHOME", cls: "bg-brand-50 text-brand-700" },
  aivision: { label: "AI VISION", cls: "bg-sky-100 text-sky-800" },
  sefort: { label: "SEFORT", cls: "bg-slate-900 text-white" },
};

export function WarrantiesManager({
  initialWarranties,
  initialCatalog,
  products,
  currentProfile,
}: {
  initialWarranties: DeviceWarranty[];
  initialCatalog: UidSkuCatalogItem[];
  products: Pick<Product, "id" | "sku" | "slug" | "name" | "warranty_months">[];
  currentProfile: Profile;
}) {
  const isAdmin = currentProfile.role === "admin";
  const [activeTab, setActiveTab] = useState<"warranties" | "catalog">(
    "warranties"
  );
  const [list, setList] = useState<DeviceWarranty[]>(initialWarranties);
  const [catalogItems, setCatalogItems] =
    useState<UidSkuCatalogItem[]>(initialCatalog);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [saving, setSaving] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Form quét xuất bán / kích hoạt UID mới
  const [scanMode, setScanMode] = useState<"pending_7d" | "activate_now">(
    "pending_7d"
  );
  const [uid, setUid] = useState("");
  const [brand, setBrand] = useState<WarrantyBrand>("iohome");
  const [productId, setProductId] = useState(products[0]?.id || "");
  const [customProductName, setCustomProductName] = useState(
    products[0]?.name || ""
  );
  const [productDescription, setProductDescription] = useState("");
  const [productImageUrl, setProductImageUrl] = useState("");
  const [warrantyMonths, setWarrantyMonths] = useState(
    products[0]?.warranty_months || 12
  );
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [soldDate, setSoldDate] = useState(""); // Chỉ Admin: YYYY-MM-DD (để trống = hôm nay)
  const [allowLegacy, setAllowLegacy] = useState(false);
  const [saveToCatalog, setSaveToCatalog] = useState(false);
  const [resolvedHint, setResolvedHint] = useState<{
    serialSku: string;
    serial: string;
    matched: boolean;
  } | null>(null);
  const lastResolvedRawRef = useRef<string>("");

  // Modal Mass Upload UID xuất bán hàng loạt (Khách sỉ / Dự án)
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchMode, setBatchMode] = useState<"pending_7d" | "activate_now">(
    "pending_7d"
  );
  const [batchText, setBatchText] = useState("");
  const [batchCustomer, setBatchCustomer] = useState("");
  const [batchPhone, setBatchPhone] = useState("");
  const [batchAddress, setBatchAddress] = useState("");
  const [batchNote, setBatchNote] = useState("");
  const [batchSoldDate, setBatchSoldDate] = useState(""); // Chỉ Admin: ngày bán chung của lô
  const [batchAllowLegacy, setBatchAllowLegacy] = useState(false); // Chỉ Admin: cho phép mã chưa mã hóa Mask12
  const [batchProductName, setBatchProductName] = useState("");
  const [batchBrand, setBatchBrand] = useState<WarrantyBrand>("iohome");
  const [batchWarrantyMonths, setBatchWarrantyMonths] = useState(12);
  const [batchBusy, setBatchBusy] = useState(false);

  // Modal Sửa ngày bảo hành (Chỉ Admin)
  const [editDateTarget, setEditDateTarget] = useState<DeviceWarranty | null>(
    null
  );
  const [editActivatedDate, setEditActivatedDate] = useState("");
  const [editMonths, setEditMonths] = useState(12);
  const [editReason, setEditReason] = useState("");
  const [editActivateNow, setEditActivateNow] = useState(false);
  const [batchResult, setBatchResult] = useState<{
    ok: boolean;
    text: string;
    errors?: string[];
    unmatchedSkus?: string[];
  } | null>(null);
  const batchFileRef = useRef<HTMLInputElement>(null);

  // Modal Đổi mới 1-1 Swap UID (Chỉ Admin)
  const [swapTarget, setSwapTarget] = useState<DeviceWarranty | null>(null);
  const [newSwapUid, setNewSwapUid] = useState("");
  const [swapNote, setSwapNote] = useState("");

  // Chế độ Kho đơn sàn (Shopee / TikTok / Lazada): bắn tem UID -> tự giải mã & tự lưu chờ 7 ngày
  const [fastModeOpen, setFastModeOpen] = useState(false);
  const [fastChannel, setFastChannel] = useState<"Shopee" | "TikTok" | "Lazada" | "Sàn">("Shopee");
  const [fastOrderCode, setFastOrderCode] = useState("");
  const [fastUidInput, setFastUidInput] = useState("");
  const [fastBusy, setFastBusy] = useState(false);
  const [fastLogs, setFastLogs] = useState<
    { ok: boolean; uid: string; detail: string; time: string }[]
  >([]);
  const fastUidRef = useRef<HTMLInputElement>(null);

  // Công cụ kiểm tra Mask12 / Unmask12 (Chỉ Admin)
  const [cipherOpen, setCipherOpen] = useState(false);
  const [cipherAction, setCipherAction] = useState<"unmask" | "mask">("unmask");
  const [cipherInput, setCipherInput] = useState("");
  const [cipherResult, setCipherResult] = useState<string>("");
  const [cipherBusy, setCipherBusy] = useState(false);
  const [cronBusy, setCronBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((w) => {
      if (statusFilter !== "all" && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.uid.toLowerCase().includes(q) ||
        (w.phone || "").toLowerCase().includes(q) ||
        (w.email || "").toLowerCase().includes(q) ||
        w.customer_name.toLowerCase().includes(q) ||
        w.product_name.toLowerCase().includes(q) ||
        (w.note || "").toLowerCase().includes(q) ||
        (w.decoded_serial || "").toLowerCase().includes(q) ||
        (w.serial_sku || "").toLowerCase().includes(q)
      );
    });
  }, [list, search, statusFilter]);

  const pendingCount = useMemo(
    () => list.filter((w) => w.status === "pending").length,
    [list]
  );

  // Map slug sản phẩm trên sàn/web (khớp theo product_id, Danh mục SKU Tem, hoặc [SKU] trong tên SP)
  const productSlugResolvers = useMemo(() => {
    const byId = new Map<string, string>();
    const bySku = new Map<string, string>();
    for (const p of products) {
      if (p.slug) {
        byId.set(p.id, p.slug);
        if (p.sku) bySku.set(p.sku.trim().toUpperCase(), p.slug);
      }
    }
    const bySerialSku = new Map<string, string>();
    for (const c of catalogItems) {
      const slug = c.product?.slug || (c.product_id ? byId.get(c.product_id) : undefined);
      if (slug && c.serial_sku) {
        bySerialSku.set(c.serial_sku.trim().toUpperCase(), slug);
      }
    }
    return { byId, bySku, bySerialSku };
  }, [products, catalogItems]);

  function resolveProductSlug(w: DeviceWarranty): string | null {
    if (w.product_id) {
      const s = productSlugResolvers.byId.get(w.product_id);
      if (s) return s;
    }
    if (w.serial_sku) {
      const s = productSlugResolvers.bySerialSku.get(
        w.serial_sku.trim().toUpperCase()
      );
      if (s) return s;
    }
    const skuMatch = w.product_name.match(/\[([A-Za-z0-9._-]+)\]/);
    if (skuMatch) {
      const s = productSlugResolvers.bySku.get(skuMatch[1].trim().toUpperCase());
      if (s) return s;
    }
    return null;
  }

  const resolveUidAutofill = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim();
      const lettersOnly = clean.toUpperCase().replace(/[-\s]/g, "");
      if (!clean) return;
      lastResolvedRawRef.current = lettersOnly;
      setResolving(true);
      setResolvedHint(null);
      setFeedback(null);
      try {
        const res = await fetch("/api/admin/warranties/resolve-uid", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid: clean }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({
            ok: false,
            text: data.error || "Không giải mã được UID.",
          });
          return;
        }
        setUid(data.decoded.uidFormatted);
        if (data.catalog) {
          setCustomProductName(data.catalog.product_name);
          setWarrantyMonths(data.catalog.warranty_months);
          setBrand(data.catalog.brand || "iohome");
          setProductId(data.catalog.product_id || "");
          setProductDescription(data.catalog.description || "");
          setProductImageUrl(data.catalog.image_url || "");
          setSaveToCatalog(false);
          setResolvedHint({
            serialSku: data.decoded.serialSku,
            serial: data.decoded.serial,
            matched: true,
          });
        } else {
          setProductDescription("");
          setProductImageUrl("");
          setSaveToCatalog(isAdmin);
          setResolvedHint({
            serialSku: data.decoded.serialSku,
            serial: data.decoded.serial,
            matched: false,
          });
        }
      } finally {
        setResolving(false);
      }
    },
    [isAdmin]
  );

  // Tự động giải mã & tự điền ngay khi gõ tay / dán / bắn máy quét USB đủ 12 chữ cái A-Z
  useEffect(() => {
    if (allowLegacy) return;
    const lettersOnly = uid.trim().toUpperCase().replace(/[-\s]/g, "");
    if (!/^[A-Z]{12}$/.test(lettersOnly)) return;
    if (lettersOnly === lastResolvedRawRef.current) return;

    const timer = setTimeout(() => {
      resolveUidAutofill(uid);
    }, 220);
    return () => clearTimeout(timer);
  }, [uid, allowLegacy, resolveUidAutofill]);

  const parsedBatchUids = useMemo(() => {
    return batchText
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [batchText]);

  async function handleDownloadBatchTemplate() {
    const XLSX = await import("xlsx");
    const sampleRows = [
      {
        uid: "XWAZ-UXCB-KSTP",
        customer_name: "Công ty TNHH Dự Án ABC",
        phone: "0909123456",
        address: "Quận 7, TP. HCM",
        note: "Lô 50 camera dự án giai đoạn 1",
        warranty_months: "",
        sold_date: "2026-10-15",
      },
      {
        uid: "KMQW-XTRZ-BNHP",
        customer_name: "",
        phone: "",
        address: "",
        note: "",
        warranty_months: "",
        sold_date: "",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Mass_UID_Xuat_Ban");
    XLSX.writeFile(wb, "mau-mass-upload-uid-xuat-ban.xlsx");
  }

  async function submitBatchItems(
    itemsPayload: {
      uid: string;
      customer_name?: string;
      phone?: string;
      address?: string;
      note?: string;
      warranty_months?: number | string;
      sold_date?: string;
    }[]
  ) {
    setBatchBusy(true);
    setBatchResult(null);
    try {
      const res = await fetch("/api/admin/warranties/batch-scan-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: batchMode,
          allow_legacy: isAdmin && batchAllowLegacy,
          customer_name: batchCustomer,
          phone: batchPhone,
          address: batchAddress,
          note: batchNote,
          ...(batchAllowLegacy && batchProductName.trim()
            ? { product_name: batchProductName.trim() }
            : {}),
          ...(batchAllowLegacy ? { brand: batchBrand } : {}),
          warranty_months: batchWarrantyMonths,
          ...(isAdmin && batchSoldDate ? { sold_date: batchSoldDate } : {}),
          items: itemsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBatchResult({
          ok: false,
          text: data.error || "Xuất bán hàng loạt thất bại.",
          errors: Array.isArray(data.errors) ? data.errors.slice(0, 12) : undefined,
        });
        return;
      }

      if (Array.isArray(data.warranties) && data.warranties.length > 0) {
        setList((prev) => [
          ...(data.warranties as DeviceWarranty[]),
          ...prev,
        ]);
      }
      setBatchText("");
      setBatchResult({
        ok: true,
        text: data.message,
        errors:
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors.slice(0, 10)
            : undefined,
        unmatchedSkus:
          Array.isArray(data.unmatchedSkus) && data.unmatchedSkus.length > 0
            ? data.unmatchedSkus
            : undefined,
      });
    } catch (err) {
      setBatchResult({
        ok: false,
        text:
          err instanceof Error ? err.message : "Lỗi xử lý xuất bán hàng loạt.",
      });
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleBatchExcelFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBatchBusy(true);
    setBatchResult(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      if (rows.length === 0) {
        throw new Error("File Excel/CSV không có dòng dữ liệu nào.");
      }

      const itemsPayload = rows
        .map((r) => {
          const pick = (...keys: string[]) => {
            for (const k of keys) {
              if (r[k] !== undefined && String(r[k]).trim() !== "") {
                return String(r[k]).trim();
              }
              const foundKey = Object.keys(r).find(
                (rk) => rk.trim().toLowerCase() === k.toLowerCase()
              );
              if (foundKey && String(r[foundKey]).trim() !== "") {
                return String(r[foundKey]).trim();
              }
            }
            return "";
          };
          return {
            uid: pick("uid", "ma_uid", "code", "serial_uid"),
            customer_name: pick("customer_name", "khach_hang", "ten_khach"),
            phone: pick("phone", "sdt", "so_dien_thoai"),
            address: pick("address", "dia_chi"),
            note: pick("note", "ghi_chu"),
            warranty_months: pick("warranty_months", "thang_bh", "bh"),
            sold_date: pick("sold_date", "ngay_ban", "ngay_kich_hoat"),
          };
        })
        .filter((x) => x.uid);

      if (itemsPayload.length === 0) {
        throw new Error(
          "Không tìm thấy cột 'uid' hợp lệ trong file Excel/CSV."
        );
      }

      await submitBatchItems(itemsPayload);
    } catch (err) {
      setBatchResult({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi đọc file Excel/CSV.",
      });
      setBatchBusy(false);
    } finally {
      if (batchFileRef.current) batchFileRef.current.value = "";
    }
  }

  async function handleFastMarketplaceScan(rawCode?: string) {
    const targetUid = (rawCode ?? fastUidInput).trim();
    if (!targetUid || fastBusy) return;
    setFastBusy(true);
    try {
      const cleanOrder = fastOrderCode.trim();
      const noteValue = cleanOrder
        ? `${fastChannel}: ${cleanOrder}`
        : `Đơn sàn ${fastChannel} (Kho quét nhanh)`;

      const res = await fetch("/api/admin/warranties/scan-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: targetUid,
          mode: "pending_7d",
          note: noteValue,
          allow_legacy: isAdmin && allowLegacy,
          ...(isAdmin && allowLegacy && productId ? { product_id: productId } : {}),
          ...(isAdmin && allowLegacy && customProductName.trim()
            ? { product_name: customProductName.trim() }
            : {}),
          ...(isAdmin && allowLegacy ? { brand, warranty_months: warrantyMonths } : {}),
        }),
      });
      const data = await res.json();
      const nowTime = new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      if (!res.ok) {
        setFastLogs((prev) => [
          {
            ok: false,
            uid: targetUid.toUpperCase(),
            detail: data.error || "Lưu thất bại",
            time: nowTime,
          },
          ...prev.slice(0, 29),
        ]);
      } else {
        const w = data.warranty as DeviceWarranty;
        setList((prev) => [w, ...prev]);
        setFastLogs((prev) => [
          {
            ok: true,
            uid: w.uid,
            detail: `${w.product_name} (${w.warranty_months}T • Chờ 7 ngày)${
              cleanOrder ? ` • ${fastChannel} ${cleanOrder}` : ""
            }`,
            time: nowTime,
          },
          ...prev.slice(0, 29),
        ]);
      }
    } catch (err) {
      setFastLogs((prev) => [
        {
          ok: false,
          uid: targetUid.toUpperCase(),
          detail: err instanceof Error ? err.message : "Lỗi kết nối",
          time: new Date().toLocaleTimeString("vi-VN"),
        },
        ...prev.slice(0, 29),
      ]);
    } finally {
      setFastUidInput("");
      setFastBusy(false);
      setTimeout(() => fastUidRef.current?.focus(), 40);
    }
  }

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/warranties/scan-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid,
          brand,
          product_id: productId || null,
          product_name: customProductName,
          product_description: productDescription || null,
          product_image_url: productImageUrl || null,
          warranty_months: warrantyMonths,
          customer_name: customerName,
          phone,
          address,
          note,
          ...(isAdmin && soldDate ? { sold_date: soldDate } : {}),
          mode: scanMode,
          allow_legacy: allowLegacy,
          save_to_catalog: saveToCatalog,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu mã UID thất bại.");

      setList((prev) => [data.warranty as DeviceWarranty, ...prev]);
      setUid("");
      lastResolvedRawRef.current = "";
      setNote("");
      setResolvedHint(null);
      setFeedback({
        ok: true,
        text: data.decoded_serial
          ? `${data.message} (SKU tem: ${data.serial_sku} | Serial: ${data.decoded_serial})`
          : data.message,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Quét mã UID thất bại.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteWarranty(w: DeviceWarranty) {
    if (
      !confirm(
        `Xóa mã UID ${w.uid} (${w.product_name}) khỏi danh sách bảo hành?\n(Sau khi xóa bạn có thể quét lại mã này mới hoàn toàn)`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/warranties/${w.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xóa mã UID thất bại.");
      setList((prev) => prev.filter((item) => item.id !== w.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi xóa mã UID.");
    }
  }

  async function handleRunAutoActivate() {
    if (!isAdmin) return;
    setCronBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/cron/auto-activate-warranties", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể chạy tự kích hoạt.");
      setFeedback({ ok: true, text: data.message });
      if (data.activatedCount > 0) {
        window.location.reload();
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi chạy tự kích hoạt.",
      });
    } finally {
      setCronBusy(false);
    }
  }

  async function handleCipherTest(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !cipherInput.trim()) return;
    setCipherBusy(true);
    setCipherResult("");
    try {
      const res = await fetch("/api/admin/warranties/cipher-tool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: cipherAction, input: cipherInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi xử lý.");
      if (data.action === "mask") {
        setCipherResult(
          `Mã UID (có dấu -): ${data.codeFormatted}\nMã UID (liền): ${data.codeRaw}`
        );
      } else {
        const d = data.data;
        setCipherResult(
          `Serial gốc (${d.serial.length} ký tự): ${d.serial}\n` +
            `SKU Tem (${d.serialSku.length} ký tự): ${d.serialSku}\n` +
            `Nhóm: ${d.nhom} | Loại: ${d.loai} | SP: ${d.sp} | Cờ tính năng: ${d.flags} | Nguồn: ${d.nguon}V` +
            (d.vo ? ` | Mã vỏ: ${d.vo}` : " | Không vỏ") +
            `\nSTT: ${d.seq} | Năm: ${d.yearLetter} | Ngày Julian: ${d.julianDay}`
        );
      }
    } catch (err) {
      setCipherResult(
        `Lỗi: ${err instanceof Error ? err.message : "Không thể xử lý."}`
      );
    } finally {
      setCipherBusy(false);
    }
  }

  async function handleSaveEditDate(e: React.FormEvent) {
    e.preventDefault();
    if (!editDateTarget || !isAdmin) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/warranties/${editDateTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activated_at: editActivatedDate,
          warranty_months: editMonths,
          reason: editReason,
          activate_now: editActivateNow,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể sửa ngày BH.");
      setList((prev) =>
        prev.map((w) =>
          w.id === editDateTarget.id ? (data.warranty as DeviceWarranty) : w
        )
      );
      setEditDateTarget(null);
      setFeedback({ ok: true, text: data.message });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi cập nhật ngày BH.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSwapUid(e: React.FormEvent) {
    e.preventDefault();
    if (!swapTarget || !isAdmin) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/warranties/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_uid: swapTarget.uid,
          new_uid: newSwapUid.trim().toUpperCase(),
          note: swapNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Swap UID thất bại.");

      setList((prev) => [
        data.new_warranty as DeviceWarranty,
        ...prev.map((w) =>
          w.id === swapTarget.id
            ? {
                ...w,
                status: "swapped" as const,
                replaced_by_uid: newSwapUid.trim().toUpperCase(),
              }
            : w
        ),
      ]);
      setSwapTarget(null);
      setNewSwapUid("");
      setSwapNote("");
      setFeedback({ ok: true, text: data.message });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi đổi mới 1-1.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Trung tâm Bảo hành UID (IOHOME • AI VISION • SEFORT)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {isAdmin
              ? "Quét mã UID xuất bán (tự nhận sản phẩm theo SKU tem, tự kích hoạt sau 7 ngày), quản lý Danh mục SKU Tem & đổi mới 1-1"
              : "Quét mã QR / nhập mã UID khi bàn giao hoặc lắp đặt thiết bị tại công trình"}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCipherOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
            >
              <KeyRound className="w-3.5 h-3.5 text-brand-600" />
              Kiểm tra Mask12 / Unmask12
            </button>
            <button
              type="button"
              disabled={cronBusy}
              onClick={handleRunAutoActivate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${cronBusy ? "animate-spin" : ""}`}
              />
              Chạy tự kích hoạt (7 ngày)
            </button>
          </div>
        )}
      </div>

      {/* Tabs chuyển đổi giữa Quản lý bảo hành & Danh mục SKU Tem (Admin) */}
      {isAdmin && (
        <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("warranties")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition ${
              activeTab === "warranties"
                ? "bg-white text-brand-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Quét & Bảo hành UID ({list.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition ${
              activeTab === "catalog"
                ? "bg-white text-brand-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Database className="w-4 h-4" />
            Danh mục SKU Tem ({catalogItems.length})
          </button>
        </div>
      )}

      {/* Công cụ Admin kiểm tra Mask12 / Unmask12 */}
      {isAdmin && cipherOpen && (
        <form
          onSubmit={handleCipherTest}
          className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-sm flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              Công cụ kiểm tra mã hóa UID (dùng Secret Key trong /admin/settings)
            </h2>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCipherAction("unmask");
                  setCipherResult("");
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                  cipherAction === "unmask"
                    ? "bg-brand-600 text-white"
                    : "bg-white/10 text-slate-300"
                }`}
              >
                Unmask12 (Giải mã 12 chữ)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCipherAction("mask");
                  setCipherResult("");
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                  cipherAction === "mask"
                    ? "bg-brand-600 text-white"
                    : "bg-white/10 text-slate-300"
                }`}
              >
                Mask12 (Mã hóa Serial 18/21)
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={cipherInput}
              onChange={(e) => setCipherInput(e.target.value)}
              placeholder={
                cipherAction === "unmask"
                  ? "Nhập 12 chữ cái UID (VD: KMQW-XTRZ-BNHP)"
                  : "Nhập Serial gốc 18 hoặc 21 ký tự (VD: 01020310100501A001)"
              }
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm font-mono uppercase text-white placeholder:text-slate-400 outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={cipherBusy}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs"
            >
              {cipherBusy ? "Đang chạy..." : "Thực hiện"}
            </button>
          </div>

          {cipherResult && (
            <pre className="p-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-cyan-200 whitespace-pre-wrap">
              {cipherResult}
            </pre>
          )}
        </form>
      )}

      {/* === TAB 2: DANH MỤC SKU TEM (MASS UPLOAD + R2 IMAGE) === */}
      {isAdmin && activeTab === "catalog" && (
        <UidSkuCatalogTab
          initialItems={catalogItems}
          products={products}
          onCatalogUpdated={setCatalogItems}
        />
      )}

      {/* === TAB 1: QUÉT XUẤT BÁN & QUẢN LÝ BẢO HÀNH === */}
      {activeTab === "warranties" && (
        <>
          <form
            onSubmit={handleScanSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-brand-600" />
                Quét mã UID sản phẩm bán ra
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFastModeOpen((v) => {
                      const next = !v;
                      if (next) setTimeout(() => fastUidRef.current?.focus(), 80);
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shadow-xs border transition ${
                    fastModeOpen
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Kho đơn sàn (bắn tem tự lưu)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBatchOpen(true);
                    setBatchResult(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Mass Upload UID (Sỉ / Dự án)
                </button>
                <QrUidScanner
                  compact
                  buttonLabel="Quét tem UID bằng camera"
                  onScan={(code) => {
                    setUid(code);
                    resolveUidAutofill(code);
                  }}
                />
              </div>
            </div>

            {fastModeOpen && (
              <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-3 border border-amber-400/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                      <Zap className="w-4 h-4" />
                      CHẾ ĐỘ KHO QUÉT NHANH ĐƠN SÀN (SHOPEE / TIKTOK / LAZADA)
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Không cần tên khách, SĐT hay giá. Bắn súng mã vạch vào tem
                      UID (nhấn Enter) là máy tự giải mã SKU, lưu{" "}
                      <b>Chờ khách kích hoạt 7 ngày</b> & sẵn sàng bắn hộp tiếp
                      theo!
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {(["Shopee", "TikTok", "Lazada", "Sàn"] as const).map(
                      (ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => setFastChannel(ch)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            fastChannel === ch
                              ? "bg-amber-400 text-slate-950"
                              : "bg-white/10 text-slate-300 hover:bg-white/20"
                          }`}
                        >
                          {ch}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-5">
                    <label className="text-[11px] font-bold text-slate-300">
                      1. Mã đơn sàn / Mã vận đơn (tùy chọn — giữ nguyên khi bắn nhiều hộp)
                    </label>
                    <input
                      value={fastOrderCode}
                      onChange={(e) => setFastOrderCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          fastUidRef.current?.focus();
                        }
                      }}
                      placeholder="Bắn mã đơn Shopee / TikTok..."
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-sm font-mono text-white placeholder:text-slate-400 outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <label className="text-[11px] font-bold text-amber-300">
                      2. Bắn mã vạch / QR tem UID vào đây (Enter = tự lưu ngay)
                    </label>
                    <div className="flex gap-2 mt-1">
                      <input
                        ref={fastUidRef}
                        value={fastUidInput}
                        disabled={fastBusy}
                        onChange={(e) => setFastUidInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleFastMarketplaceScan();
                          }
                        }}
                        placeholder="Bắn tem UID (VD: FODI-UMGX-BJWU)..."
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white text-slate-950 font-mono font-bold uppercase text-sm outline-none ring-2 ring-amber-400"
                      />
                      <button
                        type="button"
                        disabled={fastBusy || !fastUidInput.trim()}
                        onClick={() => handleFastMarketplaceScan()}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0 disabled:opacity-50"
                      >
                        {fastBusy ? "Đang lưu..." : "Lưu ngay"}
                      </button>
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10 text-xs">
                    <label className="inline-flex items-center gap-2 text-amber-200 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowLegacy}
                        onChange={(e) => setAllowLegacy(e.target.checked)}
                        className="rounded border-amber-400"
                      />
                      Cho phép bắn mã chưa tạo Mask12 (Serial gốc 18/21 ký tự / mã cũ)
                    </label>
                    {allowLegacy && (
                      <span className="text-[11px] text-slate-300">
                        SP áp dụng:{" "}
                        <b className="text-white">
                          {customProductName.trim() ||
                            "Tự khớp theo Danh mục SKU Tem (hoặc chọn SP bên dưới)"}
                        </b>{" "}
                        ({warrantyMonths}T)
                      </span>
                    )}
                  </div>
                )}

                {fastLogs.length > 0 && (
                  <div className="bg-black/30 rounded-xl p-2.5 max-h-36 overflow-y-auto space-y-1 text-xs">
                    <div className="text-[11px] font-bold text-slate-400">
                      Lịch sử bắn phiên này (
                      {fastLogs.filter((l) => l.ok).length} thành công):
                    </div>
                    {fastLogs.map((lg, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between gap-2 ${
                          lg.ok ? "text-emerald-300" : "text-red-300"
                        }`}
                      >
                        <span className="truncate">
                          {lg.ok ? "✓" : "✕"}{" "}
                          <b className="font-mono">{lg.uid}</b> — {lg.detail}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {lg.time}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Chọn chế độ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScanMode("pending_7d")}
                className={`p-3 rounded-xl border text-left transition ${
                  scanMode === "pending_7d"
                    ? "bg-amber-50 border-amber-400 ring-1 ring-amber-300"
                    : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-600" />
                  Xuất bán — Chờ khách kích hoạt (Tự kích hoạt sau 7 ngày)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Khách quét UID nhập Email OTP để kích hoạt. Nếu không, hệ
                  thống tự kích hoạt sau 7 ngày.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setScanMode("activate_now")}
                className={`p-3 rounded-xl border text-left transition ${
                  scanMode === "activate_now"
                    ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300"
                    : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Kích hoạt ngay tại chỗ
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Dùng khi thợ lắp trực tiếp cho khách hoặc khách nhờ shop kích
                  hoạt liền tay.
                </div>
              </button>
            </div>

            {/* Nhập UID + Nút Giải mã & Tự điền */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5 flex gap-2">
                <input
                  required
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  placeholder="Mã UID 12 chữ (VD: KMQW-XTRZ-BNHP) *"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
                <button
                  type="button"
                  disabled={resolving || !uid.trim()}
                  onClick={() => resolveUidAutofill(uid)}
                  className="px-3 py-2.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                  title="Giải mã Unmask12 & tự nhận sản phẩm theo SKU tem"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {resolving ? "..." : "Tự điền"}
                </button>
              </div>

              <div className="sm:col-span-3">
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value as WarrantyBrand)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
                >
                  <option value="iohome">Hãng: IOHOME.VN</option>
                  <option value="aivision">Hãng: AI VISION</option>
                  <option value="sefort">Hãng: SEFORT</option>
                </select>
              </div>

              <div className="sm:col-span-4 flex gap-2">
                <select
                  value={productId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setProductId(id);
                    const found = products.find((p) => p.id === id);
                    if (found) {
                      setCustomProductName(found.name);
                      setWarrantyMonths(found.warranty_months);
                    }
                  }}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">-- Nhập tay / Hàng ngoài web --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.sku}] {p.name} ({p.warranty_months}T)
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  max={60}
                  value={warrantyMonths}
                  onChange={(e) =>
                    setWarrantyMonths(Number(e.target.value || 12))
                  }
                  title="Số tháng bảo hành"
                  className="w-20 px-2.5 py-2.5 rounded-xl border border-slate-200 text-sm text-center font-bold"
                />
              </div>
            </div>

            {resolvedHint && (
              <div
                className={`p-3 rounded-xl text-xs border flex flex-wrap items-center justify-between gap-2 ${
                  resolvedHint.matched
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <div>
                  {resolvedHint.matched ? (
                    <>
                      ✅ Đã tự nhận diện sản phẩm theo SKU tem{" "}
                      <b className="font-mono">{resolvedHint.serialSku}</b>{" "}
                      (Serial: <span className="font-mono">{resolvedHint.serial}</span>)
                    </>
                  ) : (
                    <>
                      Mã SKU tem <b className="font-mono">{resolvedHint.serialSku}</b>{" "}
                      chưa có trong Danh mục. Chọn/nhập tên SP bên dưới và tick
                      lưu để tự nhận từ lần sau!
                    </>
                  )}
                </div>
                {!resolvedHint.matched && isAdmin && (
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveToCatalog}
                      onChange={(e) => setSaveToCatalog(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    Nhớ SKU tem này cho lần sau
                  </label>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                value={customProductName}
                onChange={(e) => setCustomProductName(e.target.value)}
                placeholder="Tên sản phẩm hiển thị *"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                required={scanMode === "activate_now"}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={
                  scanMode === "pending_7d"
                    ? "Tên khách hàng (tùy chọn)"
                    : "Tên khách hàng *"
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                required={scanMode === "activate_now"}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={
                  scanMode === "pending_7d"
                    ? "SĐT khách hàng (tùy chọn)"
                    : "SĐT khách hàng *"
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                placeholder="Mô tả SP hiển thị khi tra cứu (tùy chọn)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Địa chỉ giao / lắp đặt (tùy chọn)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú nội bộ (tùy chọn)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {isAdmin && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                <label className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-brand-600" />
                  Ngày bán / kích hoạt (Chỉ Admin — bỏ trống = hôm nay):
                </label>
                <input
                  type="date"
                  value={soldDate}
                  onChange={(e) => setSoldDate(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                />
                {soldDate && (
                  <button
                    type="button"
                    onClick={() => setSoldDate("")}
                    className="text-xs text-slate-500 hover:text-slate-800 underline text-left"
                  >
                    Đặt lại hôm nay
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {saving
                  ? "Đang xác thực & lưu..."
                  : scanMode === "pending_7d"
                  ? "Xác nhận quét xuất bán (7 ngày)"
                  : "Kích hoạt bảo hành ngay"}
              </button>

              {isAdmin && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowLegacy}
                    onChange={(e) => setAllowLegacy(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Cho phép mã UID cũ (không kiểm tra Mask12)
                </label>
              )}
            </div>

            {feedback && (
              <p
                className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
                  feedback.ok
                    ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                    : "text-red-700 bg-red-50 border-red-200"
                }`}
              >
                {feedback.text}
              </p>
            )}
          </form>

          {/* Danh sách UID */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-2">
                <h2 className="font-extrabold text-slate-900">
                  Danh sách thiết bị bảo hành ({filtered.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: "all", label: `Tất cả (${list.length})` },
                    { key: "pending", label: `Chờ kích hoạt (${pendingCount})` },
                    { key: "active", label: "Đang bảo hành" },
                    { key: "swapped", label: "Đã đổi 1-1" },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setStatusFilter(t.key)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                        statusFilter === t.key
                          ? "bg-brand-600 text-white border-brand-600"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm UID, Mã PO, SKU tem, SĐT, Email..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {filtered.map((w) => {
                const rem = calculateWarrantyRemaining(
                  w.expires_at,
                  w.status,
                  w.auto_activate_at
                );
                const srcBadge =
                  SOURCE_BADGE[w.activation_source || "staff"] ||
                  SOURCE_BADGE.staff;
                const bBadge =
                  BRAND_BADGE[(w.brand as WarrantyBrand) || "iohome"] ||
                  BRAND_BADGE.iohome;
                return (
                  <div
                    key={w.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/admin/warranties/${w.id}`}
                          className="font-mono font-extrabold text-brand-700 hover:text-brand-800 underline decoration-brand-300 underline-offset-2 text-sm inline-flex items-center gap-1"
                          title="Xem chi tiết lịch sử bảo hành, mua hàng & khách hàng"
                        >
                          {w.uid}
                        </Link>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bBadge.cls}`}
                        >
                          {bBadge.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            rem.badgeVariant === "active"
                              ? "bg-emerald-100 text-emerald-800"
                              : rem.badgeVariant === "pending"
                              ? "bg-amber-100 text-amber-900"
                              : rem.badgeVariant === "swapped"
                              ? "bg-blue-100 text-blue-900"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {rem.label}
                        </span>
                        {w.status !== "pending" && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${srcBadge.cls}`}
                          >
                            {srcBadge.label}
                          </span>
                        )}
                        {w.replaced_from_uid && (
                          <span className="text-[11px] text-blue-700 font-semibold">
                            Đổi từ {w.replaced_from_uid}
                          </span>
                        )}
                        {w.replaced_by_uid && (
                          <span className="text-[11px] text-amber-800 font-semibold">
                            → Đã đổi sang {w.replaced_by_uid}
                          </span>
                        )}
                      </div>

                      <div className="text-sm font-bold text-slate-900">
                        {(() => {
                          const slug = resolveProductSlug(w);
                          if (!slug) return w.product_name;
                          return (
                            <Link
                              href={`/san-pham/${slug}`}
                              target="_blank"
                              className="hover:text-brand-700 underline decoration-slate-300 hover:decoration-brand-500 underline-offset-2 inline-flex items-center gap-1"
                              title="Mở trang sản phẩm trên web"
                            >
                              <span>{w.product_name}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                            </Link>
                          );
                        })()}
                      </div>

                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-2 gap-y-0.5">
                        <span>
                          Khách: <b>{w.customer_name}</b>
                          {w.phone ? ` (${w.phone})` : ""}
                        </span>
                        {w.email && (
                          <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                            <Mail className="w-3 h-3" />
                            {w.email}
                          </span>
                        )}
                        {w.status === "pending" && w.auto_activate_at ? (
                          <span className="text-amber-700 font-semibold">
                            • Tự kích hoạt ngày:{" "}
                            {formatDateVN(w.auto_activate_at)}
                          </span>
                        ) : (
                          <span>
                            • KH: {formatDateVN(w.activated_at)} → HH:{" "}
                            <b>{formatDateVN(w.expires_at)}</b>
                          </span>
                        )}
                        {w.serial_sku && (
                          <span className="font-mono text-[11px] text-slate-400">
                            • SKU tem: {w.serial_sku}
                          </span>
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="self-start sm:self-center flex flex-wrap items-center gap-1.5 shrink-0">
                        {w.status !== "swapped" && w.status !== "void" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditDateTarget(w);
                              setEditActivatedDate(
                                w.activated_at
                                  ? new Date(w.activated_at)
                                      .toISOString()
                                      .slice(0, 10)
                                  : new Date().toISOString().slice(0, 10)
                              );
                              setEditMonths(w.warranty_months || 12);
                              setEditReason("");
                              setEditActivateNow(w.status === "pending");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            Sửa ngày BH
                          </button>
                        )}
                        {w.status === "active" && (
                          <button
                            type="button"
                            onClick={() => {
                              setSwapTarget(w);
                              setNewSwapUid("");
                              setSwapNote("");
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            Đổi mới 1-1
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteWarranty(w)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                          title="Xóa mã UID bắn nhầm (Chỉ Admin)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xóa
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Modal Mass Upload Xuất bán UID hàng loạt (Khách sỉ / Dự án) */}
      {batchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-2xl p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5 text-base">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  Mass Upload Xuất bán UID hàng loạt (Sỉ / Dự án)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dán cả cột UID hoặc nhập từ file Excel/CSV (tối đa 500 mã/lượt).
                  Hệ thống tự giải mã <code>Unmask12</code> và tự khớp Tên SP,
                  Hãng, Mô tả & Ảnh từ Danh mục SKU Tem!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chế độ xuất bán */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBatchMode("pending_7d")}
                className={`p-2.5 rounded-xl border text-left transition ${
                  batchMode === "pending_7d"
                    ? "bg-amber-50 border-amber-400 ring-1 ring-amber-300"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900">
                  Xuất bán — Chờ khách OTP (tự kích hoạt 7 ngày)
                </div>
                <div className="text-[11px] text-slate-500">
                  Phù hợp giao đại lý / dự án / khách sỉ
                </div>
              </button>
              <button
                type="button"
                onClick={() => setBatchMode("activate_now")}
                className={`p-2.5 rounded-xl border text-left transition ${
                  batchMode === "activate_now"
                    ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900">
                  Kích hoạt bảo hành ngay toàn bộ lô
                </div>
                <div className="text-[11px] text-slate-500">
                  Bắt buộc có SĐT khách hàng chung hoặc trong file Excel
                </div>
              </button>
            </div>

            {/* Thông tin chung của lô hàng sỉ / dự án */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={batchCustomer}
                onChange={(e) => setBatchCustomer(e.target.value)}
                placeholder="Tên khách sỉ / Tên công trình dự án (áp chung)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="tel"
                value={batchPhone}
                onChange={(e) => setBatchPhone(e.target.value)}
                placeholder={
                  batchMode === "activate_now"
                    ? "SĐT khách hàng chung *"
                    : "SĐT khách hàng / Đại lý (tùy chọn)"
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={batchAddress}
                onChange={(e) => setBatchAddress(e.target.value)}
                placeholder="Địa chỉ công trình / đại lý (tùy chọn)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                placeholder="Mã PO / Mã đơn sỉ (VD: PO-20261225-002 — tra được ở /tra-cuu)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {isAdmin && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-brand-600" />
                      Ngày bán chung (Chỉ Admin — trống = hôm nay):
                    </label>
                    <input
                      type="date"
                      value={batchSoldDate}
                      onChange={(e) => setBatchSoldDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                    />
                    {batchSoldDate && (
                      <button
                        type="button"
                        onClick={() => setBatchSoldDate("")}
                        className="text-xs text-slate-500 underline"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batchAllowLegacy}
                      onChange={(e) => setBatchAllowLegacy(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Cho phép mã chưa tạo Mask12 (Serial / UID cũ)
                  </label>
                </div>

                {batchAllowLegacy && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-200">
                    <input
                      value={batchProductName}
                      onChange={(e) => setBatchProductName(e.target.value)}
                      placeholder="Tên sản phẩm áp chung cho lô chưa Mask12 *"
                      className="sm:col-span-6 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-semibold"
                    />
                    <select
                      value={batchBrand}
                      onChange={(e) =>
                        setBatchBrand(e.target.value as WarrantyBrand)
                      }
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold"
                    >
                      <option value="iohome">Hãng: IOHOME.VN</option>
                      <option value="aivision">Hãng: AI VISION</option>
                      <option value="sefort">Hãng: SEFORT</option>
                    </select>
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={batchWarrantyMonths}
                        onChange={(e) =>
                          setBatchWarrantyMonths(Number(e.target.value) || 12)
                        }
                        className="w-16 px-2 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-center"
                      />
                      <span className="text-xs text-slate-600 font-semibold">
                        tháng BH
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Cách 1: Dán trực tiếp dãy UID */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Cách 1: Dán danh sách mã UID (mỗi dòng 1 mã, hoặc bắn máy quét
                  USB liên tục)
                </label>
                <span className="text-xs font-bold text-brand-700">
                  {parsedBatchUids.length} mã UID
                </span>
              </div>
              <textarea
                rows={5}
                value={batchText}
                onChange={(e) => setBatchText(e.target.value)}
                placeholder={
                  "XWAZ-UXCB-KSTP\nKMQW-XTRZ-BNHP\n...\n(Có thể copy thẳng 1 cột từ Excel dán vào đây)"
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono uppercase outline-none focus:border-brand-500"
              />
            </div>

            {/* Nút hành động: Submit từ ô dán HOẶC Upload Excel/CSV */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBatchTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải Excel mẫu
                </button>
                <input
                  ref={batchFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleBatchExcelFile}
                />
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => batchFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Cách 2: Import file Excel/CSV
                </button>
              </div>

              <button
                type="button"
                disabled={batchBusy || parsedBatchUids.length === 0}
                onClick={() =>
                  submitBatchItems(parsedBatchUids.map((u) => ({ uid: u })))
                }
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                {batchBusy
                  ? "Đang giải mã & lưu lô..."
                  : `Xuất bán ${parsedBatchUids.length} mã UID`}
              </button>
            </div>

            {batchResult && (
              <div
                className={`p-3.5 rounded-2xl text-xs border space-y-1.5 max-h-48 overflow-y-auto ${
                  batchResult.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-700"
                }`}
              >
                <div className="font-bold">{batchResult.text}</div>
                {batchResult.unmatchedSkus &&
                  batchResult.unmatchedSkus.length > 0 && (
                    <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Lưu ý: Các mã SKU tem sau chưa có trong Danh mục SKU Tem:{" "}
                      <b className="font-mono">
                        {batchResult.unmatchedSkus.join(", ")}
                      </b>{" "}
                      (bạn có thể bổ sung trong tab Danh mục SKU Tem để trang tra
                      cứu tự hiển thị ảnh & mô tả).
                    </div>
                  )}
                {batchResult.errors && batchResult.errors.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] opacity-90">
                    {batchResult.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Sửa ngày bảo hành (Chỉ Admin) */}
      {editDateTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditDate}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-brand-600" />
                Điều chỉnh ngày bảo hành (Chỉ Admin)
              </h3>
              <button
                type="button"
                onClick={() => setEditDateTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-0.5">
              <div>
                UID: <b className="font-mono text-brand-700">{editDateTarget.uid}</b>
              </div>
              <div>Thiết bị: <b>{editDateTarget.product_name}</b></div>
              <div>
                Hiện tại: {formatDateVN(editDateTarget.activated_at)} →{" "}
                <b>{formatDateVN(editDateTarget.expires_at)}</b> ({editDateTarget.warranty_months}T)
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Ngày bắt đầu BH *
                </label>
                <input
                  required
                  type="date"
                  value={editActivatedDate}
                  onChange={(e) => setEditActivatedDate(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Thời hạn (tháng) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={120}
                  value={editMonths}
                  onChange={(e) => setEditMonths(Number(e.target.value) || 12)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                />
              </div>
            </div>

            {editDateTarget.status === "pending" && (
              <label className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActivateNow}
                  onChange={(e) => setEditActivateNow(e.target.checked)}
                  className="rounded border-emerald-400"
                />
                Chuyển luôn từ Chờ kích hoạt sang Đang bảo hành (active)
              </label>
            )}

            <div>
              <label className="text-xs font-bold text-slate-600">
                Lý do điều chỉnh (lưu vết kiểm tra) *
              </label>
              <input
                required
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="VD: Đơn đã bán từ 15/10, nhập bảo hành bổ sung"
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : "Lưu điều chỉnh ngày bảo hành"}
            </button>
          </form>
        </div>
      )}

      {/* Modal Đổi mới 1-1 Swap UID (Chỉ Admin) */}
      {swapTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSwapUid}
            className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-amber-600" />
                Đổi mới 1-1 (Swap UID)
              </h3>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div>
                UID cũ bị lỗi: <b className="font-mono">{swapTarget.uid}</b>
              </div>
              <div>Thiết bị: {swapTarget.product_name}</div>
              <div>
                Hạn BH giữ nguyên đến:{" "}
                <b>{formatDateVN(swapTarget.expires_at)}</b>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">
                Nhập hoặc quét mã UID thiết bị đổi mới *
              </label>
              <div className="flex gap-2">
                <input
                  required
                  value={newSwapUid}
                  onChange={(e) => setNewSwapUid(e.target.value)}
                  placeholder="VD: KMQW-XTRZ-BNHP"
                  className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
                <QrUidScanner
                  compact
                  buttonLabel="Quét"
                  onScan={(c) => setNewSwapUid(c)}
                />
              </div>
            </div>

            <input
              value={swapNote}
              onChange={(e) => setSwapNote(e.target.value)}
              placeholder="Lý do đổi mới (VD: Lỗi mạch cảm ứng)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm"
            >
              {saving ? "Đang xử lý..." : "Xác nhận đổi mới 1-1"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

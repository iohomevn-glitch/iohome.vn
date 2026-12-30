"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Database,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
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
  products: Pick<Product, "id" | "sku" | "name" | "warranty_months">[];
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
  const [allowLegacy, setAllowLegacy] = useState(false);
  const [saveToCatalog, setSaveToCatalog] = useState(false);
  const [resolvedHint, setResolvedHint] = useState<{
    serialSku: string;
    serial: string;
    matched: boolean;
  } | null>(null);

  // Modal Đổi mới 1-1 Swap UID (Chỉ Admin)
  const [swapTarget, setSwapTarget] = useState<DeviceWarranty | null>(null);
  const [newSwapUid, setNewSwapUid] = useState("");
  const [swapNote, setSwapNote] = useState("");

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
        (w.decoded_serial || "").toLowerCase().includes(q) ||
        (w.serial_sku || "").toLowerCase().includes(q)
      );
    });
  }, [list, search, statusFilter]);

  const pendingCount = useMemo(
    () => list.filter((w) => w.status === "pending").length,
    [list]
  );

  async function resolveUidAutofill(rawCode: string) {
    const clean = rawCode.trim();
    if (!clean) return;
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
        setFeedback({ ok: false, text: data.error || "Không giải mã được UID." });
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
          mode: scanMode,
          allow_legacy: allowLegacy,
          save_to_catalog: saveToCatalog,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu mã UID thất bại.");

      setList((prev) => [data.warranty as DeviceWarranty, ...prev]);
      setUid("");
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
              <QrUidScanner
                compact
                buttonLabel="Quét tem UID bằng camera"
                onScan={(code) => {
                  setUid(code);
                  resolveUidAutofill(code);
                }}
              />
            </div>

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
                  placeholder="Tìm UID, SKU tem, SĐT, Email..."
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
                        <span className="font-mono font-extrabold text-brand-700 text-sm">
                          {w.uid}
                        </span>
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
                        {w.product_name}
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

                    {isAdmin && w.status === "active" && (
                      <button
                        type="button"
                        onClick={() => {
                          setSwapTarget(w);
                          setNewSwapUid("");
                          setSwapNote("");
                        }}
                        className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold shrink-0"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        Đổi mới 1-1 (Swap UID)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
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

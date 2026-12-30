"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Cpu,
  Download,
  Edit3,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  Product,
  SkuHardwareBatch,
  UidSkuCatalogItem,
  WarrantyBrand,
} from "@/types/database";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";
import { formatBatchPeriodVN } from "@/lib/hardware-specs";

const BRAND_BADGE: Record<WarrantyBrand, { label: string; cls: string }> = {
  iohome: { label: "IOHOME", cls: "bg-brand-100 text-brand-800" },
  aivision: { label: "AI VISION", cls: "bg-sky-100 text-sky-800" },
  sefort: { label: "SEFORT", cls: "bg-slate-900 text-white" },
};

interface EditFormState {
  serial_sku: string;
  product_name: string;
  description: string;
  warranty_months: number;
  brand: WarrantyBrand;
  product_id: string;
  images: string[];
  default_mainboard: string;
  default_lens: string;
  default_shell_material: string;
  hardware_batches: SkuHardwareBatch[];
  isNew: boolean;
}

export function UidSkuCatalogTab({
  initialItems,
  products,
  onCatalogUpdated,
}: {
  initialItems: UidSkuCatalogItem[];
  products: Pick<Product, "id" | "sku" | "name" | "warranty_months">[];
  onCatalogUpdated?: (items: UidSkuCatalogItem[]) => void;
}) {
  const [items, setItems] = useState<UidSkuCatalogItem[]>(initialItems);
  const [search, setSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState<"all" | WarrantyBrand>("all");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    details?: string[];
  } | null>(null);
  const [editModal, setEditModal] = useState<EditFormState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [uploadingBatches, setUploadingBatches] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const batchFileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (brandFilter !== "all" && item.brand !== brandFilter) return false;
      if (!q) return true;
      const batchText = Array.isArray(item.hardware_batches_json)
        ? item.hardware_batches_json
            .map((b) => `${b.label || ""} ${b.mainboard || ""} ${b.lens || ""} ${b.mfg_code || ""}`)
            .join(" ")
            .toLowerCase()
        : "";
      return (
        item.serial_sku.toLowerCase().includes(q) ||
        item.product_name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
        (item.default_mainboard || "").toLowerCase().includes(q) ||
        (item.default_lens || "").toLowerCase().includes(q) ||
        batchText.includes(q) ||
        (item.product?.sku || "").toLowerCase().includes(q)
      );
    });
  }, [items, search, brandFilter]);

  function updateList(next: UidSkuCatalogItem[]) {
    setItems(next);
    onCatalogUpdated?.(next);
  }

  async function handleDownloadTemplate() {
    const XLSX = await import("xlsx");
    const sampleRows = [
      {
        serial_sku: "020216011112Y01",
        product_name: "[CT-J31BL.K2.Y01] Camera Wi-Fi/LAN cố định 3.0MP – 2 LED trắng",
        description:
          "Camera ngoài trời 3.0MP chuẩn IP66, đàm thoại 2 chiều, phát hiện chuyển động AI",
        warranty_months: 12,
        brand: "aivision",
        web_sku: "CT-J31BL.K2.Y01",
        default_mainboard: "GK7205V200",
        default_lens: "3.6mm F1.6",
        default_shell_material: "Vỏ kim loại",
      },
      {
        serial_sku: "020105110012A01",
        product_name: "Khóa vân tay SEFORT S500 Pro (Bản dự án)",
        description:
          "Khóa vân tay 5 chức năng, vỏ nhôm A01, nguồn 12V, chuyên dụng cho căn hộ & nhà phố",
        warranty_months: 24,
        brand: "sefort",
        web_sku: "",
        default_mainboard: "",
        default_lens: "",
        default_shell_material: "Hợp kim nhôm",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SKU_Tem_UID");
    XLSX.writeFile(wb, "mau-import-sku-tem-uid.xlsx");
  }

  async function handleDownloadBatchTemplate() {
    const XLSX = await import("xlsx");
    const sampleRows = [
      {
        serial_sku: "020216011112Y01",
        ten_dot: "Đợt 1 (T7 - T11/2026)",
        tu_ngay: "01/07/2026",
        den_ngay: "30/11/2026",
        ma_lo: "",
        mainboard: "T31N + GC2063",
        ong_kinh: "3.6mm F1.6",
        chat_lieu_vo: "Vỏ kim loại",
        ghi_chu: "Lô xưởng đợt 1",
      },
      {
        serial_sku: "020216011112Y01",
        ten_dot: "Đợt 2 (Từ T12/2026 trở đi)",
        tu_ngay: "01/12/2026",
        den_ngay: "",
        ma_lo: "",
        mainboard: "GK7205V200 + SC3336",
        ong_kinh: "4.0mm F1.6",
        chat_lieu_vo: "Vỏ kim loại",
        ghi_chu: "Nâng cấp mainboard mới từ tháng 12",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Giai_Doan_Mainboard");
    XLSX.writeFile(wb, "mau-giai-doan-mainboard-sku.xlsx");
  }

  async function handleBatchExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBatches(true);
    setFeedback(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      if (rows.length === 0) {
        throw new Error("File Excel/CSV giai đoạn không có dòng dữ liệu nào.");
      }

      const batchesPayload = rows.map((r) => {
        const pickRaw = (...keys: string[]) => {
          for (const k of keys) {
            if (r[k] !== undefined && String(r[k]).trim() !== "") return r[k];
            const foundKey = Object.keys(r).find(
              (rk) => rk.trim().toLowerCase() === k.toLowerCase()
            );
            if (foundKey && String(r[foundKey]).trim() !== "") {
              return r[foundKey];
            }
          }
          return "";
        };

        return {
          serial_sku: String(
            pickRaw("serial_sku", "sku_tem", "ma_sku_tem", "ma_sku", "sku")
          ).trim(),
          label: String(
            pickRaw("label", "ten_dot", "giai_doan", "dot_build")
          ).trim(),
          from_date: pickRaw("from_date", "tu_ngay", "ngay_bat_dau", "bat_dau"),
          to_date: pickRaw("to_date", "den_ngay", "ngay_ket_thuc", "ket_thuc"),
          mfg_code: String(
            pickRaw("mfg_code", "ma_lo", "ma_xuat_xuong", "ma_ngay")
          ).trim(),
          mainboard: String(pickRaw("mainboard", "main", "bo_mach")).trim(),
          lens: String(pickRaw("lens", "ong_kinh", "ok")).trim(),
          shell_material: String(
            pickRaw("shell_material", "chat_lieu_vo", "vo")
          ).trim(),
          note: String(pickRaw("note", "ghi_chu")).trim(),
        };
      });

      const res = await fetch("/api/admin/warranties/sku-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "import_batches",
          batches: batchesPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: data.error || "Import giai đoạn thất bại.",
          details: Array.isArray(data.errors) ? data.errors.slice(0, 8) : undefined,
        });
        return;
      }

      const bySku = new Map<string, UidSkuCatalogItem>();
      for (const it of items) bySku.set(it.serial_sku, it);
      for (const it of (data.items || []) as UidSkuCatalogItem[]) {
        bySku.set(it.serial_sku, it);
      }
      const merged = Array.from(bySku.values()).sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
      updateList(merged);
      setFeedback({
        ok: true,
        text: data.message,
        details:
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors.slice(0, 6)
            : undefined,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : "Lỗi đọc file Excel/CSV giai đoạn mainboard.",
      });
    } finally {
      setUploadingBatches(false);
      if (batchFileRef.current) batchFileRef.current.value = "";
    }
  }

  async function handleMassUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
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

      const payloadItems = rows.map((r) => {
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

        const mainboardVal = pick("default_mainboard", "mainboard", "main");
        const lensVal = pick("default_lens", "lens", "ong_kinh");
        const shellVal = pick("default_shell_material", "shell_material", "chat_lieu_vo");

        return {
          serial_sku: pick("serial_sku", "sku_tem", "ma_sku_tem", "ma_tem"),
          product_name: pick("product_name", "ten_san_pham", "name", "ten_sp"),
          description: pick("description", "mo_ta", "desc"),
          warranty_months: Number(pick("warranty_months", "thang_bh", "bh")) || 12,
          brand: pick("brand", "thuong_hieu") || "iohome",
          web_sku: pick("web_sku", "sku_web", "sku"),
          image_url: pick("image_url", "anh") || undefined,
          ...(mainboardVal ? { default_mainboard: mainboardVal } : {}),
          ...(lensVal ? { default_lens: lensVal } : {}),
          ...(shellVal ? { default_shell_material: shellVal } : {}),
        };
      });

      const res = await fetch("/api/admin/warranties/sku-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payloadItems }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: data.error || "Import thất bại.",
          details: Array.isArray(data.errors) ? data.errors.slice(0, 8) : undefined,
        });
        return;
      }

      // Hợp nhất các item mới/đã cập nhật vào danh sách
      const bySku = new Map<string, UidSkuCatalogItem>();
      for (const it of items) bySku.set(it.serial_sku, it);
      for (const it of (data.items || []) as UidSkuCatalogItem[]) {
        bySku.set(it.serial_sku, it);
      }
      const merged = Array.from(bySku.values()).sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
      updateList(merged);
      setFeedback({
        ok: true,
        text: data.message,
        details:
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors.slice(0, 6)
            : undefined,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi đọc file Excel/CSV.",
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editModal) return;
    setSaving(true);
    setFeedback(null);
    setModalError(null);
    try {
      const res = await fetch("/api/admin/warranties/sku-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serial_sku: editModal.serial_sku,
          product_name: editModal.product_name,
          description: editModal.description,
          warranty_months: editModal.warranty_months,
          brand: editModal.brand,
          product_id: editModal.product_id || null,
          image_url: editModal.images[0] || null,
          default_mainboard: editModal.default_mainboard.trim() || null,
          default_lens: editModal.default_lens.trim() || null,
          default_shell_material: editModal.default_shell_material.trim() || null,
          hardware_batches_json: editModal.hardware_batches,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu thất bại.");

      const savedItem = (data.items?.[0] || null) as UidSkuCatalogItem | null;
      if (savedItem) {
        const next = [
          savedItem,
          ...items.filter((i) => i.serial_sku !== savedItem.serial_sku),
        ];
        updateList(next);
      }
      setEditModal(null);
      setFeedback({ ok: true, text: data.message || "Đã lưu mã SKU tem!" });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Lỗi lưu mã SKU tem.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(serialSku: string) {
    if (!confirm(`Xóa mã SKU tem "${serialSku}" khỏi danh mục tự nhận diện?`)) {
      return;
    }
    const res = await fetch(
      `/api/admin/warranties/sku-catalog?serial_sku=${encodeURIComponent(
        serialSku
      )}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      updateList(items.filter((i) => i.serial_sku !== serialSku));
      setFeedback({ ok: true, text: `Đã xóa mã SKU tem ${serialSku}.` });
    } else {
      const data = await res.json();
      alert(data.error || "Không thể xóa.");
    }
  }

  function openNewModal() {
    setModalError(null);
    setEditModal({
      serial_sku: "",
      product_name: "",
      description: "",
      warranty_months: 12,
      brand: "iohome",
      product_id: "",
      images: [],
      default_mainboard: "",
      default_lens: "",
      default_shell_material: "",
      hardware_batches: [],
      isNew: true,
    });
  }

  function openEditModal(item: UidSkuCatalogItem) {
    setModalError(null);
    const thumb =
      item.image_url ||
      (Array.isArray(item.product?.images_json)
        ? item.product.images_json[0]
        : "") ||
      "";
    setEditModal({
      serial_sku: item.serial_sku,
      product_name: item.product_name,
      description: item.description || "",
      warranty_months: item.warranty_months,
      brand: item.brand,
      product_id: item.product_id || "",
      images: thumb ? [thumb] : [],
      default_mainboard: item.default_mainboard || "",
      default_lens: item.default_lens || "",
      default_shell_material: item.default_shell_material || "",
      hardware_batches: Array.isArray(item.hardware_batches_json)
        ? item.hardware_batches_json.map((b) => ({ ...b }))
        : [],
      isNew: false,
    });
  }

  function addBatchRow() {
    if (!editModal) return;
    setEditModal({
      ...editModal,
      hardware_batches: [
        ...editModal.hardware_batches,
        {
          id: `b_${Date.now()}_${editModal.hardware_batches.length + 1}`,
          label: `Đợt ${editModal.hardware_batches.length + 1}`,
          mfg_code: "",
          from_date: "",
          to_date: "",
          mainboard: editModal.default_mainboard || "",
          lens: editModal.default_lens || "",
          shell_material: editModal.default_shell_material || "",
          note: "",
        },
      ],
    });
  }

  function updateBatchRow(
    idx: number,
    patch: Partial<SkuHardwareBatch>
  ) {
    if (!editModal) return;
    const next = editModal.hardware_batches.map((b, i) =>
      i === idx ? { ...b, ...patch } : b
    );
    setEditModal({ ...editModal, hardware_batches: next });
  }

  function removeBatchRow(idx: number) {
    if (!editModal) return;
    setEditModal({
      ...editModal,
      hardware_batches: editModal.hardware_batches.filter((_, i) => i !== idx),
    });
  }

  return (
    <div className="space-y-4">
      {/* Thanh công cụ Mass Upload & Thêm mới */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-slate-900 text-base">
              Danh mục SKU Tem UID ({items.length} mã)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mapping 12 hoặc 15 ký tự đầu của Serial (<code>Unmask12</code>) →
              Tên sản phẩm, Mô tả, Ảnh R2 & Thương hiệu (IOHOME / AI VISION /
              SEFORT). Dùng được cho cả hàng có trên web lẫn hàng dự án/OEM.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              Tải Excel mẫu
            </button>

            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleMassUpload}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {uploading ? "Đang Import..." : "Mass Upload Excel/CSV"}
            </button>

            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm mã SKU tem
            </button>
          </div>
        </div>

        {/* Thanh import nhanh Giai đoạn Mainboard / Ống kính (Chỉ Admin) */}
        <div className="p-3 rounded-xl bg-slate-900 text-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs">
            <div className="font-extrabold text-cyan-300 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              Quản lý Mainboard &amp; Ống kính theo từng giai đoạn xuất xưởng (Chỉ Admin)
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Cùng 1 mã SKU có thể khai báo nhiều đợt build (Từ ngày → Đến ngày hoặc Mã lô VD <code>D359</code>). Máy tự khớp theo Ngày xuất xưởng trên Serial.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadBatchTemplate}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              Mẫu Excel Giai đoạn
            </button>
            <input
              ref={batchFileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleBatchExcelUpload}
            />
            <button
              type="button"
              disabled={uploadingBatches}
              onClick={() => batchFileRef.current?.click()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-extrabold disabled:opacity-50"
            >
              <Layers className="w-3.5 h-3.5" />
              {uploadingBatches ? "Đang Import..." : "Import Giai đoạn Mainboard"}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs border space-y-1 ${
              feedback.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            <div className="font-bold">{feedback.text}</div>
            {feedback.details && feedback.details.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] opacity-90">
                {feedback.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Bộ lọc & Danh sách */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `Tất cả (${items.length})`],
                ["iohome", "IOHOME"],
                ["aivision", "AI VISION"],
                ["sefort", "SEFORT"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setBrandFilter(val)}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                  brandFilter === val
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã SKU tem, tên SP, mô tả..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-10 text-sm text-slate-500 bg-slate-50 rounded-2xl">
            Chưa có mã SKU tem nào. Bấm <b>Tải Excel mẫu</b> rồi dùng{" "}
            <b>Mass Upload Excel/CSV</b> hoặc <b>Thêm mã SKU tem</b> ở trên.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const bBadge = BRAND_BADGE[item.brand] || BRAND_BADGE.iohome;
              const thumb =
                item.image_url ||
                (Array.isArray(item.product?.images_json)
                  ? item.product.images_json[0]
                  : null);
              return (
                <div
                  key={item.serial_sku}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                      {thumb ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={thumb}
                          alt={item.product_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-brand-700 text-xs sm:text-sm bg-brand-50 px-2 py-0.5 rounded-md">
                          {item.serial_sku}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bBadge.cls}`}
                        >
                          {bBadge.label}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          BH {item.warranty_months} tháng
                        </span>
                        {item.product?.sku && (
                          <span className="text-[11px] text-slate-500 font-mono">
                            Web SKU: {item.product.sku}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {item.product_name}
                      </div>
                      {item.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      {(item.default_mainboard ||
                        item.default_lens ||
                        item.default_shell_material ||
                        (Array.isArray(item.hardware_batches_json) &&
                          item.hardware_batches_json.length > 0)) && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                          {item.default_mainboard && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-cyan-200 font-mono font-semibold">
                              Main: {item.default_mainboard}
                            </span>
                          )}
                          {item.default_lens && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                              Ống kính: {item.default_lens}
                            </span>
                          )}
                          {item.default_shell_material && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                              {item.default_shell_material}
                            </span>
                          )}
                          {Array.isArray(item.hardware_batches_json) &&
                            item.hardware_batches_json.length > 0 && (
                              <span
                                className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold"
                                title={item.hardware_batches_json
                                  .map(
                                    (b) =>
                                      `${b.label || formatBatchPeriodVN(b)}: ${b.mainboard || "-"} / ${b.lens || "-"}`
                                  )
                                  .join("\n")}
                              >
                                {item.hardware_batches_json.length} giai đoạn build
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Sửa / Ảnh R2
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.serial_sku)}
                      className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600"
                      title="Xóa mã SKU tem"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa & Upload ảnh R2 */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveModal}
            className="bg-white rounded-3xl w-full max-w-2xl p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900">
                {editModal.isNew
                  ? "Thêm mã SKU Tem mới"
                  : `Cập nhật SKU Tem: ${editModal.serial_sku}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Mã SKU Tem (12 hoặc 15 ký tự) *
                </label>
                <input
                  required
                  disabled={!editModal.isNew}
                  value={editModal.serial_sku}
                  onChange={(e) =>
                    setEditModal({
                      ...editModal,
                      serial_sku: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="VD: 010203101005 hoặc 010203101005A01"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  Thương hiệu (Website) *
                </label>
                <select
                  value={editModal.brand}
                  onChange={(e) =>
                    setEditModal({
                      ...editModal,
                      brand: e.target.value as WarrantyBrand,
                    })
                  }
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="iohome">IOHOME.VN (Smarthome chung)</option>
                  <option value="aivision">AI VISION (aivision.io.vn — Camera)</option>
                  <option value="sefort">SEFORT (sefort.io.vn — Khóa cửa)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">
                Liên kết sản phẩm trên web IOHOME (tùy chọn — bỏ trống nếu hàng
                OEM/dự án)
              </label>
              <select
                value={editModal.product_id}
                onChange={(e) => {
                  const id = e.target.value;
                  const found = products.find((p) => p.id === id);
                  setEditModal({
                    ...editModal,
                    product_id: id,
                    product_name:
                      editModal.product_name || found?.name || "",
                    warranty_months:
                      found?.warranty_months || editModal.warranty_months,
                  });
                }}
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">-- Không liên kết (Hàng không bán trên web) --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name} ({p.warranty_months}T)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-600">
                  Tên sản phẩm hiển thị khi tra cứu *
                </label>
                <input
                  required
                  value={editModal.product_name}
                  onChange={(e) =>
                    setEditModal({ ...editModal, product_name: e.target.value })
                  }
                  placeholder="Tên thiết bị hiển thị cho khách..."
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Bảo hành (tháng) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={120}
                  value={editModal.warranty_months}
                  onChange={(e) =>
                    setEditModal({
                      ...editModal,
                      warranty_months: Number(e.target.value) || 12,
                    })
                  }
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">
                Mô tả sản phẩm / Thông số ngắn (hiển thị cho khách khi tra cứu)
              </label>
              <textarea
                rows={3}
                value={editModal.description}
                onChange={(e) =>
                  setEditModal({ ...editModal, description: e.target.value })
                }
                placeholder="VD: Camera AI 5MP ngoài trời IP66, nguồn 12V, hỗ trợ ONVIF & Smart Life..."
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <R2ImageUploader
              folder="products"
              images={editModal.images}
              onChange={(urls) => setEditModal({ ...editModal, images: urls })}
              maxFiles={1}
              allowCamera
              compact
              label="Ảnh sản phẩm hiển thị khi tra cứu (upload lên Cloudflare R2)"
            />

            {/* Thông số phần cứng nội bộ (Chỉ Admin) + Các giai đoạn xuất xưởng */}
            <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-cyan-300 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4" />
                  Thông số phần cứng xuất xưởng (Chỉ Admin)
                </div>
                <span className="text-[10px] text-slate-400">
                  Ẩn hoàn toàn với khách hàng
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-300">
                    Mainboard mặc định
                  </label>
                  <input
                    value={editModal.default_mainboard}
                    onChange={(e) =>
                      setEditModal({
                        ...editModal,
                        default_mainboard: e.target.value,
                      })
                    }
                    placeholder="VD: GK7205V200 / T31N"
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">
                    Ống kính mặc định
                  </label>
                  <input
                    value={editModal.default_lens}
                    onChange={(e) =>
                      setEditModal({
                        ...editModal,
                        default_lens: e.target.value,
                      })
                    }
                    placeholder="VD: 3.6mm F1.6 / 4.0mm"
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">
                    Chất liệu vỏ mặc định
                  </label>
                  <input
                    value={editModal.default_shell_material}
                    onChange={(e) =>
                      setEditModal({
                        ...editModal,
                        default_shell_material: e.target.value,
                      })
                    }
                    placeholder="VD: Vỏ kim loại / Vỏ nhựa ABS"
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-amber-300">
                      Các giai đoạn / đợt build khác nhau ({editModal.hardware_batches.length})
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Cùng 1 SKU nhưng đổi mainboard/ống kính theo từng đợt ngày xuất xưởng (để trống &ldquo;Đến ngày&rdquo; = áp dụng từ Từ ngày trở về sau).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addBatchRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-[11px] font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm giai đoạn
                  </button>
                </div>

                {editModal.hardware_batches.length > 0 && (
                  <div className="space-y-2">
                    {editModal.hardware_batches.map((b, idx) => (
                      <div
                        key={b.id || idx}
                        className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            value={b.label || ""}
                            onChange={(e) =>
                              updateBatchRow(idx, { label: e.target.value })
                            }
                            placeholder={`Tên giai đoạn (VD: Đợt ${idx + 1} T7-T11/2026)`}
                            className="flex-1 px-2 py-1 rounded-lg bg-slate-950/70 border border-white/15 text-xs font-bold text-amber-200 placeholder:text-slate-500"
                          />
                          <button
                            type="button"
                            onClick={() => removeBatchRow(idx)}
                            className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300"
                            title="Xóa giai đoạn này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400">
                              Từ ngày xuất xưởng
                            </label>
                            <input
                              type="date"
                              value={b.from_date || ""}
                              onChange={(e) =>
                                updateBatchRow(idx, { from_date: e.target.value })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400">
                              Đến ngày (bỏ trống = trở đi)
                            </label>
                            <input
                              type="date"
                              value={b.to_date || ""}
                              onChange={(e) =>
                                updateBatchRow(idx, { to_date: e.target.value })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400">
                              Hoặc Mã ngày lô (VD: D359)
                            </label>
                            <input
                              value={b.mfg_code || ""}
                              onChange={(e) =>
                                updateBatchRow(idx, {
                                  mfg_code: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="VD: D359"
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs font-mono uppercase text-white placeholder:text-slate-500"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            value={b.mainboard || ""}
                            onChange={(e) =>
                              updateBatchRow(idx, { mainboard: e.target.value })
                            }
                            placeholder="Mainboard đợt này *"
                            className="px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                          />
                          <input
                            value={b.lens || ""}
                            onChange={(e) =>
                              updateBatchRow(idx, { lens: e.target.value })
                            }
                            placeholder="Ống kính đợt này"
                            className="px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                          />
                          <input
                            value={b.shell_material || ""}
                            onChange={(e) =>
                              updateBatchRow(idx, {
                                shell_material: e.target.value,
                              })
                            }
                            placeholder="Chất liệu vỏ (tùy chọn)"
                            className="px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-white placeholder:text-slate-500"
                          />
                        </div>

                        <input
                          value={b.note || ""}
                          onChange={(e) =>
                            updateBatchRow(idx, { note: e.target.value })
                          }
                          placeholder="Ghi chú đợt build (tùy chọn)..."
                          className="w-full px-2 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 text-xs text-slate-200 placeholder:text-slate-500"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {modalError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? "Đang lưu..." : "Lưu mã SKU tem"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

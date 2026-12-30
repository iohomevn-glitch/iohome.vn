"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Download,
  Edit3,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Product, UidSkuCatalogItem, WarrantyBrand } from "@/types/database";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";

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
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (brandFilter !== "all" && item.brand !== brandFilter) return false;
      if (!q) return true;
      return (
        item.serial_sku.toLowerCase().includes(q) ||
        item.product_name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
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
        serial_sku: "010203101005",
        product_name: "Camera ngoài trời AI Vision J52BL 5.0MP",
        description:
          "Camera ngoài trời 5MP chuẩn IP66, đàm thoại 2 chiều, phát hiện chuyển động AI",
        warranty_months: 24,
        brand: "aivision",
        web_sku: "J52BL",
      },
      {
        serial_sku: "020105110012A01",
        product_name: "Khóa vân tay SEFORT S500 Pro (Bản dự án)",
        description:
          "Khóa vân tay 5 chức năng, vỏ nhôm A01, nguồn 12V, chuyên dụng cho căn hộ & nhà phố",
        warranty_months: 24,
        brand: "sefort",
        web_sku: "",
      },
      {
        serial_sku: "030101001005",
        product_name: "Công tắc cảm ứng 3 chạm Tuya Zigbee 3.0",
        description: "Công tắc mặt kính 2.5D viền nhôm, cần Hub Zigbee",
        warranty_months: 12,
        brand: "iohome",
        web_sku: "ZGB03USFR02",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SKU_Tem_UID");
    XLSX.writeFile(wb, "mau-import-sku-tem-uid.xlsx");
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

        return {
          serial_sku: pick("serial_sku", "sku_tem", "ma_sku_tem", "ma_tem"),
          product_name: pick("product_name", "ten_san_pham", "name", "ten_sp"),
          description: pick("description", "mo_ta", "desc"),
          warranty_months: Number(pick("warranty_months", "thang_bh", "bh")) || 12,
          brand: pick("brand", "thuong_hieu") || "iohome",
          web_sku: pick("web_sku", "sku_web", "sku"),
          image_url: pick("image_url", "anh") || undefined,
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
      alert(err instanceof Error ? err.message : "Lỗi lưu mã SKU tem.");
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
    setEditModal({
      serial_sku: "",
      product_name: "",
      description: "",
      warranty_months: 12,
      brand: "iohome",
      product_id: "",
      images: [],
      isNew: true,
    });
  }

  function openEditModal(item: UidSkuCatalogItem) {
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
      isNew: false,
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
            className="bg-white rounded-3xl w-full max-w-lg p-5 space-y-4 shadow-2xl my-auto"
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

"use client";

import React, { useRef, useState } from "react";
import {
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  Category,
  Product,
  ProductAddon,
  ProductVariant,
  SpecItem,
} from "@/types/database";
import { formatVnd, slugifyVN } from "@/lib/format";
import { CONNECTION_OPTIONS, resolveRequiresHub } from "@/lib/connection";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";

interface ProductRow extends Product {
  variants: ProductVariant[];
  addons: ProductAddon[];
}

const SOLUTION_TAG_OPTIONS = [
  { key: "cai-tao-nha-cu", label: "Cải tạo nhà cũ" },
  { key: "an-ninh", label: "An ninh & Chống trộm" },
  { key: "phong-ngu-khach", label: "Phòng ngủ / Khách" },
  { key: "nha-tro", label: "Nhà trọ & CHDV" },
];

const EMPTY_PRODUCT: ProductRow = {
  id: "",
  category_id: null,
  sku: "",
  name: "",
  slug: "",
  brand: "Tuya",
  connection_type: "Wi-Fi",
  requires_hub: false,
  base_price: 0,
  sale_price: null,
  weight_gram: 300,
  warranty_months: 12,
  description: "",
  specs_json: [],
  box_contents: "",
  install_notes: "",
  youtube_url: "",
  images_json: [],
  solution_tags: [],
  is_flash_sale: false,
  is_bestseller: false,
  is_new: true,
  is_freeship: false,
  is_active: true,
  created_at: "",
  variants: [],
  addons: [],
};

export function ProductsManager({
  initialProducts,
  categories,
}: {
  initialProducts: ProductRow[];
  categories: Category[];
}) {
  const [products, setProducts] = useState<ProductRow[]>(initialProducts);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Addon form inside modal
  const [addonProductId, setAddonProductId] = useState("");
  const [addonPrice, setAddonPrice] = useState(390000);

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const payload = {
        category_id: editing.category_id || null,
        sku: editing.sku.trim().toUpperCase(),
        name: editing.name.trim(),
        slug: (editing.slug.trim() || slugifyVN(editing.name)).toLowerCase(),
        brand: editing.brand.trim() || "Tuya",
        connection_type: editing.connection_type,
        requires_hub: resolveRequiresHub(
          editing.connection_type,
          editing.requires_hub
        ),
        base_price: Number(editing.base_price || 0),
        sale_price:
          editing.sale_price && Number(editing.sale_price) > 0
            ? Number(editing.sale_price)
            : null,
        weight_gram: Number(editing.weight_gram || 300),
        warranty_months: Number(editing.warranty_months || 12),
        description: editing.description || null,
        specs_json: (editing.specs_json || []).filter((s) => s.label.trim()),
        box_contents: editing.box_contents || null,
        install_notes: editing.install_notes || null,
        youtube_url: editing.youtube_url || null,
        images_json: editing.images_json || [],
        solution_tags: editing.solution_tags || [],
        is_flash_sale: editing.is_flash_sale,
        is_bestseller: editing.is_bestseller,
        is_new: editing.is_new,
        is_freeship: editing.is_freeship,
        is_active: editing.is_active,
      };

      let savedId = editing.id;
      let savedRow: Product;

      if (editing.id) {
        const { data, error } = await supabase
          .from("products")
          .update(payload)
          .eq("id", editing.id)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message || "Lỗi cập nhật SP.");
        savedRow = data as Product;
      } else {
        const { data, error } = await supabase
          .from("products")
          .insert(payload)
          .select("*")
          .single();
        if (error || !data) throw new Error(error?.message || "Lỗi tạo SP.");
        savedRow = data as Product;
        savedId = savedRow.id;
      }

      // Đồng bộ variants
      await supabase.from("product_variants").delete().eq("product_id", savedId);
      let savedVariants: ProductVariant[] = [];
      const validVars = (editing.variants || []).filter((v) =>
        v.variant_name.trim()
      );
      if (validVars.length > 0) {
        const { data: vData, error: vErr } = await supabase
          .from("product_variants")
          .insert(
            validVars.map((v) => ({
              product_id: savedId,
              variant_name: v.variant_name.trim(),
              sku: v.sku?.trim() || null,
              price: Number(v.price || 0),
              original_price: v.original_price ? Number(v.original_price) : null,
              weight_gram: Number(v.weight_gram || 300),
              stock: Math.max(0, Number(v.stock || 0)),
              image_url: v.image_url?.trim() || null,
            }))
          )
          .select("*");
        if (vErr) throw new Error(vErr.message);
        savedVariants = (vData || []) as ProductVariant[];
      }

      // Đồng bộ Mua kèm Deal sốc (addons)
      await supabase
        .from("product_addons")
        .delete()
        .eq("main_product_id", savedId);
      let savedAddons: ProductAddon[] = [];
      const validAddons = (editing.addons || []).filter(
        (a) => a.addon_product_id && a.addon_product_id !== savedId
      );
      if (validAddons.length > 0) {
        const { data: aData } = await supabase
          .from("product_addons")
          .insert(
            validAddons.map((a) => ({
              main_product_id: savedId,
              addon_product_id: a.addon_product_id,
              addon_price: Number(a.addon_price || 0),
              is_active: true,
            }))
          )
          .select("*");
        savedAddons = (aData || []) as ProductAddon[];
      }

      const fullRow: ProductRow = {
        ...savedRow,
        variants: savedVariants,
        addons: savedAddons,
      };

      setProducts((prev) =>
        editing.id
          ? prev.map((p) => (p.id === savedId ? fullRow : p))
          : [fullRow, ...prev]
      );
      setEditing(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi lưu sản phẩm.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(id: string) {
    if (!confirm("Xóa sản phẩm này? (Hoặc tắt kích hoạt để giữ lịch sử)")) return;
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) {
      alert(error.message);
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  function downloadCsvTemplate() {
    const header =
      "sku,name,brand,connection_type,requires_hub,base_price,sale_price,weight_gram,warranty_months,solution_tags,is_flash_sale,is_freeship,description\n";
    const sample =
      'IOH-DEMO-01,"Công tắc Tuya Wi-Fi 2 nút",Tuya,Wi-Fi,false,490000,389000,250,18,"cai-tao-nha-cu|phong-ngu-khach",true,true,"Công tắc cảm ứng thông minh không cần Hub"\n';
    const blob = new Blob(["\uFEFF" + header + sample], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "iohome-mau-import-san-pham.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(file: File | null) {
    if (!file) return;
    setImporting(true);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

      if (rows.length === 0) {
        throw new Error("File không có dữ liệu sản phẩm.");
      }

      const toInsert = rows
        .filter((r) => r.sku && r.name)
        .map((r) => {
          const name = String(r.name).trim();
          const sku = String(r.sku).trim().toUpperCase();
          const tagsStr = String(r.solution_tags || "");
          return {
            sku,
            name,
            slug: `${slugifyVN(name)}-${sku.toLowerCase()}`,
            brand: String(r.brand || "Tuya").trim(),
            connection_type: String(r.connection_type || "Wi-Fi").trim(),
            requires_hub:
              String(r.requires_hub || "").toLowerCase() === "true" ||
              r.requires_hub === true,
            base_price: Number(r.base_price || 0),
            sale_price: r.sale_price ? Number(r.sale_price) : null,
            weight_gram: Number(r.weight_gram || 300),
            warranty_months: Number(r.warranty_months || 12),
            solution_tags: tagsStr
              ? tagsStr
                  .split(/[|,]/)
                  .map((t) => t.trim())
                  .filter(Boolean)
              : [],
            is_flash_sale:
              String(r.is_flash_sale || "").toLowerCase() === "true",
            is_freeship: String(r.is_freeship || "").toLowerCase() === "true",
            description: String(r.description || ""),
            is_active: true,
          };
        });

      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("products")
        .upsert(toInsert, { onConflict: "sku" })
        .select("*");

      if (error) throw new Error(error.message);

      const importedRows: ProductRow[] = (data || []).map((p) => ({
        ...(p as Product),
        variants: [],
        addons: [],
      }));
      setProducts((prev) => {
        const map = new Map(prev.map((x) => [x.id, x]));
        importedRows.forEach((r) => map.set(r.id, r));
        return Array.from(map.values());
      });
      alert(`Đã import thành công ${importedRows.length} sản phẩm từ CSV/Excel!`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi import file.");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Quản lý Sản phẩm ({products.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Upload nhiều ảnh lên Cloudflare R2, phân loại + cân nặng, Mua kèm
            Deal sốc & Import CSV/Excel
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Tải file mẫu CSV
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => handleImportFile(e.target.files?.[0] || null)}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {importing ? "Đang import..." : "Import CSV / Excel"}
          </button>

          <button
            type="button"
            onClick={() =>
              setEditing({
                ...EMPTY_PRODUCT,
                category_id: categories[0]?.id || null,
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Thêm sản phẩm
          </button>
        </div>
      </div>

      {/* Product Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Sản phẩm</th>
              <th className="px-3 py-3">Kết nối</th>
              <th className="px-3 py-3">Giá bán</th>
              <th className="px-3 py-3">Biến thể / Kho</th>
              <th className="px-3 py-3">Nhãn</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p) => {
              const thumb =
                (Array.isArray(p.images_json) && p.images_json[0]) || "";
              const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
              return (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-100 overflow-hidden shrink-0">
                        {thumb && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 line-clamp-1">
                          {p.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          SKU: <b>{p.sku}</b> • {p.brand}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <div className="font-semibold">{p.connection_type}</div>
                    <div
                      className={
                        p.connection_type === "Zigbee" ||
                        p.connection_type === "Thread" ||
                        p.requires_hub
                          ? "text-amber-700"
                          : p.connection_type === "Bluetooth"
                          ? "text-indigo-700"
                          : p.connection_type === "Matter"
                          ? "text-teal-700"
                          : "text-sky-700"
                      }
                    >
                      {p.connection_type === "Zigbee"
                        ? "Bắt buộc có Hub"
                        : p.connection_type === "Thread"
                        ? "Cần Thread Border Router"
                        : p.connection_type === "Bluetooth"
                        ? "Cần Hub khi đi Internet"
                        : p.connection_type === "Wi-Fi" ||
                          p.connection_type === "LAN / PoE"
                        ? "Không cần Hub"
                        : p.requires_hub
                        ? "Cần Hub"
                        : "Không cần Hub"}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-extrabold text-red-600">
                      {formatVnd(p.sale_price || p.base_price)}
                    </div>
                    {p.sale_price && (
                      <div className="text-xs text-slate-400 line-through">
                        {formatVnd(p.base_price)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <div>
                      <b>{p.variants.length}</b> phân loại
                    </div>
                    <div className="text-slate-500">
                      Tổng kho: <b>{totalStock}</b>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-[11px]">
                    <div className="flex flex-wrap gap-1">
                      {p.is_flash_sale && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 font-bold">
                          Flash Sale
                        </span>
                      )}
                      {p.is_bestseller && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                          Bán chạy
                        </span>
                      )}
                      {p.is_freeship && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          Freeship
                        </span>
                      )}
                      {!p.is_active && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-bold">
                          Đang ẩn
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditing(p)}
                        className="p-2 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100"
                        title="Sửa sản phẩm"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                        title="Xóa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal CRUD Sản phẩm đầy đủ */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-2 sm:p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white rounded-3xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-extrabold text-base">
                {editing.id ? `Chỉnh sửa: ${editing.name}` : "Thêm sản phẩm mới"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Thông tin cơ bản */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700">
                    Tên sản phẩm *
                  </label>
                  <input
                    required
                    value={editing.name}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        name: e.target.value,
                        slug: editing.id ? editing.slug : slugifyVN(e.target.value),
                      })
                    }
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Mã SKU *
                  </label>
                  <input
                    required
                    value={editing.sku}
                    onChange={(e) =>
                      setEditing({ ...editing, sku: e.target.value })
                    }
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Slug URL
                  </label>
                  <input
                    value={editing.slug}
                    onChange={(e) =>
                      setEditing({ ...editing, slug: e.target.value })
                    }
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Danh mục
                  </label>
                  <select
                    value={editing.category_id || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        category_id: e.target.value || null,
                      })
                    }
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">-- Chọn danh mục --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.parent_id ? `↳ ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Thương hiệu
                  </label>
                  <input
                    value={editing.brand}
                    onChange={(e) =>
                      setEditing({ ...editing, brand: e.target.value })
                    }
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Chuẩn kết nối
                  </label>
                  <select
                    value={editing.connection_type}
                    onChange={(e) => {
                      const nextConn = e.target.value;
                      setEditing({
                        ...editing,
                        connection_type: nextConn,
                        requires_hub: resolveRequiresHub(
                          nextConn,
                          editing.requires_hub
                        ),
                      });
                    }}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {CONNECTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.adminLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  {(() => {
                    const meta = CONNECTION_OPTIONS.find(
                      (o) => o.value === editing.connection_type
                    );
                    if (meta?.autoHubRule === "always") {
                      return (
                        <div className="w-full px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
                          ✓ {meta.adminHint}
                        </div>
                      );
                    }
                    if (meta?.autoHubRule === "never") {
                      return (
                        <div className="w-full px-3 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900">
                          ✓ {meta.adminHint}
                        </div>
                      );
                    }
                    if (meta?.autoHubRule === "bluetooth_internet") {
                      return (
                        <div className="w-full px-3 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-900">
                          ✓ {meta.adminHint}
                        </div>
                      );
                    }
                    return (
                      <div className="w-full space-y-1 pb-1">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editing.requires_hub}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                requires_hub: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-brand-600"
                          />
                          Phiên bản này cần có Hub / Gateway trung tâm
                        </label>
                        {meta?.adminHint && (
                          <p className="text-[11px] text-slate-500">
                            {meta.adminHint}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Giá, cân nặng, bảo hành */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Giá gốc (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editing.base_price}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        base_price: Number(e.target.value || 0),
                      })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Giá khuyến mãi
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editing.sale_price || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        sale_price: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Cân nặng (gram)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editing.weight_gram}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        weight_gram: Number(e.target.value || 0),
                      })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Bảo hành (tháng)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editing.warranty_months}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        warranty_months: Number(e.target.value || 12),
                      })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              {/* Cờ hiển thị & Solution tags */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    Cờ hiển thị trang chủ
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold">
                    {(
                      [
                        ["is_flash_sale", "Flash Sale"],
                        ["is_bestseller", "Bán chạy"],
                        ["is_new", "Hàng mới"],
                        ["is_freeship", "Freeship"],
                        ["is_active", "Đang bán"],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editing[k]}
                          onChange={(e) =>
                            setEditing({ ...editing, [k]: e.target.checked })
                          }
                          className="accent-brand-600"
                        />
                        {lbl}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    Thẻ Nhu cầu (4 thẻ trang chủ)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SOLUTION_TAG_OPTIONS.map((t) => {
                      const active = (editing.solution_tags || []).includes(t.key);
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              solution_tags: active
                                ? editing.solution_tags.filter((x) => x !== t.key)
                                : [...(editing.solution_tags || []), t.key],
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                            active
                              ? "bg-brand-600 text-white border-brand-600"
                              : "bg-white text-slate-600 border-slate-200"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Upload nhiều ảnh lên Cloudflare R2 */}
              <R2ImageUploader
                folder="products"
                images={editing.images_json || []}
                onChange={(urls) => setEditing({ ...editing, images_json: urls })}
                maxFiles={10}
                label="Bộ ảnh sản phẩm (Upload trực tiếp lên Cloudflare R2)"
              />

              {/* Phân loại sản phẩm (Variants) */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Phân loại (1/2/3 nút, màu sắc, tồn kho, cân nặng)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        variants: [
                          ...editing.variants,
                          {
                            id: "",
                            product_id: editing.id,
                            variant_name: "",
                            sku: "",
                            price: editing.sale_price || editing.base_price,
                            original_price: editing.base_price,
                            weight_gram: editing.weight_gram,
                            stock: 10,
                            image_url: null,
                          },
                        ],
                      })
                    }
                    className="text-xs font-bold text-brand-600"
                  >
                    + Thêm phân loại
                  </button>
                </div>

                {editing.variants.map((v, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-xl"
                  >
                    <input
                      placeholder="Tên (VD: 2 Nút Trắng)"
                      value={v.variant_name}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          variants: editing.variants.map((x, i) =>
                            i === idx ? { ...x, variant_name: e.target.value } : x
                          ),
                        })
                      }
                      className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      placeholder="SKU"
                      value={v.sku || ""}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          variants: editing.variants.map((x, i) =>
                            i === idx ? { ...x, sku: e.target.value } : x
                          ),
                        })
                      }
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Giá bán"
                      value={v.price}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          variants: editing.variants.map((x, i) =>
                            i === idx ? { ...x, price: Number(e.target.value) } : x
                          ),
                        })
                      }
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Gram"
                      value={v.weight_gram}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          variants: editing.variants.map((x, i) =>
                            i === idx
                              ? { ...x, weight_gram: Number(e.target.value) }
                              : x
                          ),
                        })
                      }
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Kho"
                      value={v.stock}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          variants: editing.variants.map((x, i) =>
                            i === idx ? { ...x, stock: Number(e.target.value) } : x
                          ),
                        })
                      }
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          variants: editing.variants.filter((_, i) => i !== idx),
                        })
                      }
                      className="col-span-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Mua kèm Deal sốc */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Cấu hình Mua kèm Deal sốc (VD: Công tắc Zigbee kèm Hub Zigbee)
                </h3>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={addonProductId}
                    onChange={(e) => setAddonProductId(e.target.value)}
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">-- Chọn sản phẩm mua kèm --</option>
                    {products
                      .filter((p) => p.id !== editing.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatVnd(p.sale_price || p.base_price)})
                        </option>
                      ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={addonPrice}
                    onChange={(e) => setAddonPrice(Number(e.target.value || 0))}
                    placeholder="Giá deal sốc"
                    className="w-36 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!addonProductId) return;
                      setEditing({
                        ...editing,
                        addons: [
                          ...editing.addons.filter(
                            (a) => a.addon_product_id !== addonProductId
                          ),
                          {
                            id: "",
                            main_product_id: editing.id,
                            addon_product_id: addonProductId,
                            addon_price: addonPrice,
                            is_active: true,
                          },
                        ],
                      });
                      setAddonProductId("");
                    }}
                    className="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
                  >
                    + Gắn Deal sốc
                  </button>
                </div>

                {editing.addons.map((a) => {
                  const target = products.find((p) => p.id === a.addon_product_id);
                  return (
                    <div
                      key={a.addon_product_id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-orange-50 border border-orange-200 text-xs"
                    >
                      <span>
                        <b>{target?.name || a.addon_product_id}</b> — Giá mua kèm:{" "}
                        <b className="text-red-600">{formatVnd(a.addon_price)}</b>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            addons: editing.addons.filter(
                              (x) => x.addon_product_id !== a.addon_product_id
                            ),
                          })
                        }
                        className="text-red-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Thông số kỹ thuật */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Bảng thông số kỹ thuật
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        specs_json: [
                          ...(editing.specs_json || []),
                          { label: "", value: "" },
                        ],
                      })
                    }
                    className="text-xs font-bold text-brand-600"
                  >
                    + Thêm thông số
                  </button>
                </div>
                {(editing.specs_json || []).map((sp: SpecItem, idx: number) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input
                      placeholder="Tên thông số (VD: Điện áp)"
                      value={sp.label}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          specs_json: editing.specs_json.map((x, i) =>
                            i === idx ? { ...x, label: e.target.value } : x
                          ),
                        })
                      }
                      className="col-span-5 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                    <input
                      placeholder="Giá trị (VD: AC 100-240V)"
                      value={sp.value}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          specs_json: editing.specs_json.map((x, i) =>
                            i === idx ? { ...x, value: e.target.value } : x
                          ),
                        })
                      }
                      className="col-span-6 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          specs_json: editing.specs_json.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="col-span-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Box contents, Install notes, YouTube, Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 pt-4">
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Trong hộp gồm có gì
                  </label>
                  <textarea
                    rows={2}
                    value={editing.box_contents || ""}
                    onChange={(e) =>
                      setEditing({ ...editing, box_contents: e.target.value })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">
                    Lưu ý lắp đặt
                  </label>
                  <textarea
                    rows={2}
                    value={editing.install_notes || ""}
                    onChange={(e) =>
                      setEditing({ ...editing, install_notes: e.target.value })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700">
                    Link video YouTube hướng dẫn lắp đặt & cài app Smart Life
                  </label>
                  <input
                    value={editing.youtube_url || ""}
                    onChange={(e) =>
                      setEditing({ ...editing, youtube_url: e.target.value })
                    }
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700">
                    Mô tả chi tiết sản phẩm
                  </label>
                  <textarea
                    rows={4}
                    value={editing.description || ""}
                    onChange={(e) =>
                      setEditing({ ...editing, description: e.target.value })
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                {saving ? "Đang lưu..." : "Lưu sản phẩm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

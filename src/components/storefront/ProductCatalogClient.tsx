"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Flame,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Truck,
  Wifi,
  X,
} from "lucide-react";
import type { Category, CategoryNode, Product } from "@/types/database";
import { ProductCard } from "./ProductCard";
import { calcDiscountPercent, getEffectivePrice } from "@/lib/format";

const PRICE_RANGES = [
  { key: "under-1m", label: "Dưới 1 triệu", min: 0, max: 1_000_000 },
  { key: "1m-3m", label: "1 triệu - 3 triệu", min: 1_000_000, max: 3_000_000 },
  { key: "3m-5m", label: "3 triệu - 5 triệu", min: 3_000_000, max: 5_000_000 },
  { key: "5m-8m", label: "5 triệu - 8 triệu", min: 5_000_000, max: 8_000_000 },
  { key: "8m-10m", label: "8 triệu - 10 triệu", min: 8_000_000, max: 10_000_000 },
  { key: "over-10m", label: "Trên 10 triệu", min: 10_000_000, max: Infinity },
];

const SOLUTION_TAG_LABELS: Record<string, string> = {
  "cai-tao-nha-cu": "Cải tạo nhà cũ (Không đục tường)",
  "an-ninh": "An ninh & Chống trộm",
  "phong-ngu-khach": "Tiện nghi Phòng ngủ / Phòng khách",
  "nha-tro": "Giải pháp Nhà trọ & CHDV",
};

interface InitialFilters {
  q: string;
  categorySlug: string;
  tag: string;
  sale: boolean;
  freeship: boolean;
  noHub: boolean;
  priceRange: string;
  brand: string;
  connection: string;
  sort: string;
}

export function ProductCatalogClient({
  products,
  categoriesTree,
  categoriesFlat,
  initial,
}: {
  products: Product[];
  categoriesTree: CategoryNode[];
  categoriesFlat: Category[];
  initial: InitialFilters;
}) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q);
  const [categorySlug, setCategorySlug] = useState(initial.categorySlug);
  const [tag, setTag] = useState(initial.tag);
  const [saleOnly, setSaleOnly] = useState(initial.sale);
  const [freeshipOnly, setFreeshipOnly] = useState(initial.freeship);
  const [noHubOnly, setNoHubOnly] = useState(initial.noHub);
  const [priceRange, setPriceRange] = useState(initial.priceRange);
  const [brand, setBrand] = useState(initial.brand);
  const [connection, setConnection] = useState(initial.connection);
  const [sort, setSort] = useState(initial.sort || "newest");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const brands = useMemo(() => {
    const set = new Set<string>(["Tuya", "Smart Life", "AI VISION", "IOHOME"]);
    products.forEach((p) => {
      if (p.brand) set.add(p.brand);
    });
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    let targetCategoryIds: Set<string> | null = null;
    if (categorySlug) {
      const cat = categoriesFlat.find((c) => c.slug === categorySlug);
      if (cat) {
        targetCategoryIds = new Set([cat.id]);
        categoriesFlat
          .filter((c) => c.parent_id === cat.id)
          .forEach((child) => targetCategoryIds!.add(child.id));
      }
    }

    const qLower = q.trim().toLowerCase();
    const rangeObj = PRICE_RANGES.find((r) => r.key === priceRange);

    const list = products.filter((p) => {
      if (qLower) {
        const hitName = p.name.toLowerCase().includes(qLower);
        const hitSku = p.sku.toLowerCase().includes(qLower);
        const hitBrand = p.brand.toLowerCase().includes(qLower);
        if (!hitName && !hitSku && !hitBrand) return false;
      }

      if (targetCategoryIds && (!p.category_id || !targetCategoryIds.has(p.category_id))) {
        return false;
      }

      if (tag && !(p.solution_tags || []).includes(tag)) {
        return false;
      }

      if (saleOnly) {
        const pct = calcDiscountPercent(
          Number(p.base_price),
          p.sale_price ? Number(p.sale_price) : null
        );
        if (!p.is_flash_sale && pct < 10) return false;
      }

      if (freeshipOnly && !p.is_freeship) return false;
      if (
        noHubOnly &&
        (p.requires_hub ||
          p.connection_type === "Zigbee" ||
          p.connection_type === "Bluetooth")
      ) {
        return false;
      }

      if (rangeObj) {
        const eff = getEffectivePrice(
          Number(p.base_price),
          p.sale_price ? Number(p.sale_price) : null
        );
        if (eff < rangeObj.min || eff >= rangeObj.max) return false;
      }

      if (brand && p.brand.toLowerCase() !== brand.toLowerCase()) return false;

      if (connection) {
        if (!p.connection_type.toLowerCase().includes(connection.toLowerCase())) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...list];
    if (sort === "price_asc") {
      sorted.sort(
        (a, b) =>
          getEffectivePrice(Number(a.base_price), a.sale_price) -
          getEffectivePrice(Number(b.base_price), b.sale_price)
      );
    } else if (sort === "price_desc") {
      sorted.sort(
        (a, b) =>
          getEffectivePrice(Number(b.base_price), b.sale_price) -
          getEffectivePrice(Number(a.base_price), a.sale_price)
      );
    } else if (sort === "discount") {
      sorted.sort(
        (a, b) =>
          calcDiscountPercent(Number(b.base_price), b.sale_price) -
          calcDiscountPercent(Number(a.base_price), a.sale_price)
      );
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    return sorted;
  }, [
    products,
    categoriesFlat,
    q,
    categorySlug,
    tag,
    saleOnly,
    freeshipOnly,
    noHubOnly,
    priceRange,
    brand,
    connection,
    sort,
  ]);

  function resetAll() {
    setQ("");
    setCategorySlug("");
    setTag("");
    setSaleOnly(false);
    setFreeshipOnly(false);
    setNoHubOnly(false);
    setPriceRange("");
    setBrand("");
    setConnection("");
    setSort("newest");
    router.replace("/san-pham");
  }

  const activeCategoryName = categoriesFlat.find(
    (c) => c.slug === categorySlug
  )?.name;

  const filterSidebarContent = (
    <div className="space-y-5">
      {/* Khoảng giá (6 mốc) */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Khoảng giá
        </h3>
        <div className="space-y-1">
          {PRICE_RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setPriceRange(priceRange === r.key ? "" : r.key)}
              className={`w-full text-left px-3 py-2 rounded-xl text-sm transition ${
                priceRange === r.key
                  ? "bg-brand-600 text-white font-semibold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Danh mục */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Danh mục Smarthome
        </h3>
        <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => setCategorySlug("")}
            className={`w-full text-left px-3 py-1.5 rounded-lg text-sm ${
              !categorySlug
                ? "bg-brand-50 text-brand-700 font-bold"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            Tất cả danh mục
          </button>
          {categoriesTree.map((parent) => (
            <div key={parent.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => setCategorySlug(parent.slug)}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-sm font-semibold ${
                  categorySlug === parent.slug
                    ? "bg-brand-600 text-white"
                    : "text-slate-800 hover:bg-slate-100"
                }`}
              >
                {parent.name}
              </button>
              {parent.children.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setCategorySlug(sub.slug)}
                  className={`w-full text-left pl-6 pr-3 py-1 rounded-lg text-xs ${
                    categorySlug === sub.slug
                      ? "bg-brand-100 text-brand-800 font-bold"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  • {sub.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Thương hiệu */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Thương hiệu
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {brands.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBrand(brand === b ? "" : b)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                brand === b
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-slate-700 border-slate-200 hover:border-brand-300"
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      {/* Chuẩn kết nối */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Chuẩn kết nối
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {[
            "Wi-Fi",
            "Zigbee",
            "Bluetooth",
            "Matter",
            "Thread",
            "Apple HomeKit",
            "Xiaomi Mi Home",
            "LAN / PoE",
            "RF 433 / Hồng ngoại IR",
          ].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setConnection(connection === c ? "" : c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                connection === c
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-slate-700 border-slate-200 hover:border-brand-300"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={resetAll}
        className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 flex items-center justify-center gap-1.5"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Đặt lại bộ lọc
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-5 space-y-4">
      {/* Header & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {activeCategoryName ||
                (tag && SOLUTION_TAG_LABELS[tag]) ||
                "Tất cả thiết bị Nhà Thông Minh"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Hiển thị <b>{filtered.length}</b> sản phẩm phù hợp
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm tên sản phẩm hoặc mã SKU..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Bộ lọc
            </button>
          </div>
        </div>

        {/* 3 Nút lọc nhanh 1 chạm + Sắp xếp */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSaleOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                saleOnly
                  ? "bg-red-600 text-white border-red-600 shadow-sm"
                  : "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Sale sốc
            </button>

            <button
              type="button"
              onClick={() => setFreeshipOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                freeshipOnly
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              Freeship
            </button>

            <button
              type="button"
              onClick={() => setNoHubOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                noHubOnly
                  ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                  : "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100"
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              Không cần Hub (Wi-Fi)
            </button>

            {tag && (
              <button
                type="button"
                onClick={() => setTag("")}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-brand-100 text-brand-800"
              >
                {SOLUTION_TAG_LABELS[tag] || tag}
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <label htmlFor="sort-select" className="text-xs text-slate-500">
              Sắp xếp:
            </label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 outline-none focus:border-brand-500"
            >
              <option value="newest">Mới nhất</option>
              <option value="price_asc">Giá thấp → cao</option>
              <option value="price_desc">Giá cao → thấp</option>
              <option value="discount">Giảm giá sâu</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sticky top-28 shadow-card">
            {filterSidebarContent}
          </div>
        </aside>

        {/* Product Results */}
        <div className="lg:col-span-9">
          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <div className="text-lg font-bold text-slate-800">
                Không tìm thấy sản phẩm phù hợp
              </div>
              <p className="text-sm text-slate-500">
                Thử bỏ bớt điều kiện lọc hoặc tìm theo từ khóa khác (VD: công tắc,
                Zigbee, khóa vân tay, camera...).
              </p>
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-bold"
              >
                <RotateCcw className="w-4 h-4" />
                Xem lại tất cả sản phẩm
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {filtered.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative w-[88%] max-w-sm bg-white h-full z-10 flex flex-col shadow-2xl">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Bộ lọc thông minh</h2>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {filterSidebarContent}
            </div>
            <div className="p-3 border-t border-slate-200 pb-safe">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="w-full py-3 rounded-xl bg-brand-600 text-white font-bold text-sm"
              >
                Xem {filtered.length} kết quả
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

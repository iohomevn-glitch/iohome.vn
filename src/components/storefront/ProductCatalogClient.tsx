"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Cctv,
  ExternalLink,
  Flame,
  Gauge,
  KeyRound,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Truck,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import type { Category, CategoryNode, Product } from "@/types/database";
import { ProductCard } from "./ProductCard";
import { calcDiscountPercent, getEffectivePrice } from "@/lib/format";

type RentalGroupKey = "all" | "meter" | "cb" | "lock" | "camera";

const RENTAL_GROUPS: {
  key: RentalGroupKey;
  label: string;
  catSlugs: string[];
}[] = [
  { key: "all", label: "Tất cả thiết bị Nhà trọ", catSlugs: [] },
  {
    key: "meter",
    label: "Đồng hồ điện & nước",
    catSlugs: ["dong-ho-dien-nuoc-thong-minh"],
  },
  {
    key: "cb",
    label: "CB đo điện kWh",
    catSlugs: ["cb-thong-minh"],
  },
  {
    key: "lock",
    label: "Khóa cổng & phòng từ xa",
    catSlugs: [
      "khoa-cua-cong",
      "khoa-cua-go",
      "khoa-cua-nhom",
      "khoa-khach-san",
      "khoa-tu",
      "thiet-bi-kiem-soat-ra-vao",
      "bo-dieu-khien-khong-day",
    ],
  },
  {
    key: "camera",
    label: "Camera hành lang & bãi xe",
    catSlugs: ["camera-ai-vision", "camera-trong-nha", "camera-ngoai-troi"],
  },
];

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
  const [rentalGroup, setRentalGroup] = useState<RentalGroupKey>("all");

  // Đồng bộ state khi điều hướng từ Header / Mobile Drawer / Mega Menu
  useEffect(() => {
    setQ(initial.q);
    setCategorySlug(initial.categorySlug);
    setTag(initial.tag);
    setSaleOnly(initial.sale);
    setFreeshipOnly(initial.freeship);
    setNoHubOnly(initial.noHub);
    setPriceRange(initial.priceRange);
    setBrand(initial.brand);
    setConnection(initial.connection);
    setSort(initial.sort || "newest");
    setRentalGroup("all");
  }, [
    initial.q,
    initial.categorySlug,
    initial.tag,
    initial.sale,
    initial.freeship,
    initial.noHub,
    initial.priceRange,
    initial.brand,
    initial.connection,
    initial.sort,
  ]);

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

    let rentalCatIds: Set<string> | null = null;
    if (tag === "nha-tro" && rentalGroup !== "all") {
      const grp = RENTAL_GROUPS.find((g) => g.key === rentalGroup);
      if (grp && grp.catSlugs.length > 0) {
        rentalCatIds = new Set(
          categoriesFlat
            .filter((c) => grp.catSlugs.includes(c.slug))
            .map((c) => c.id)
        );
      }
    }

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

      if (rentalCatIds && (!p.category_id || !rentalCatIds.has(p.category_id))) {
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
    rentalGroup,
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
    setRentalGroup("all");
    router.replace("/san-pham");
  }

  function handleSelectCategory(slug: string) {
    setCategorySlug(slug);
    if (slug && tag) {
      setTag("");
    }
    setRentalGroup("all");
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
            onClick={() => handleSelectCategory("")}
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
                onClick={() => handleSelectCategory(parent.slug)}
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
                  onClick={() => handleSelectCategory(sub.slug)}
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
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-5 space-y-4 w-full min-w-0">
      {/* Khối chuyên biệt khi xem Giải pháp Nhà trọ & CHDV */}
      {tag === "nha-tro" && !categorySlug && (
        <section className="rounded-3xl bg-gradient-to-br from-orange-50 via-amber-50 to-white border border-orange-200 p-4 sm:p-6 shadow-card space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
                <Building2 className="w-3.5 h-3.5" />
                Giải pháp chuyên biệt cho Chủ Nhà trọ & Căn hộ dịch vụ (CHDV)
              </span>
              <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 leading-snug">
                Hệ sinh thái phần cứng & phần mềm quản lý vận hành{" "}
                <span className="text-orange-600">IOHOME Rental</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Chọn lọc đúng các thiết bị cốt lõi cho nhà trọ & CHDV: Đồng hồ
                điện/nước thông minh tự chốt chỉ số, CB đo kWh đóng ngắt từ xa,
                Khóa cổng/phòng cấp mã TTLock & Tuya và Camera AI giám sát hành
                lang, bãi xe.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="https://rental.iohome.vn"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-sm transition w-full sm:w-auto"
              >
                Mở hệ thống rental.iohome.vn
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              { icon: Gauge, label: "Đồng hồ điện / nước tự chốt số" },
              { icon: Zap, label: "CB đo kWh & đóng ngắt từ xa" },
              { icon: KeyRound, label: "Khóa vân tay cấp mã qua App" },
              { icon: Cctv, label: "Camera hành lang & bãi xe 24/7" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/90 border border-orange-100 text-slate-700 font-semibold"
                >
                  <Icon className="w-4 h-4 text-orange-600 shrink-0" />
                  <span className="leading-snug">{item.label}</span>
                </div>
              );
            })}
          </div>

          {/* Lọc nhanh 4 nhóm thiết bị Nhà trọ */}
          <div className="flex flex-wrap gap-2 pt-1">
            {RENTAL_GROUPS.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setRentalGroup(g.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  rentalGroup === g.key
                    ? "bg-orange-600 text-white border-orange-600 shadow-xs"
                    : "bg-white text-slate-700 border-orange-200 hover:bg-orange-50"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </section>
      )}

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
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full pb-0.5">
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

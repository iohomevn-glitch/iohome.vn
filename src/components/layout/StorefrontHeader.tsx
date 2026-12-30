"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Flame,
  LayoutGrid,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  ShoppingCart,
  Wrench,
  X,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import type { CategoryNode, PublicSettings } from "@/types/database";

const NAV_LINKS = [
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/tron-goi-lap-dat", label: "Trọn gói lắp đặt Smarthome" },
  { href: "/tra-cuu", label: "Tra cứu bảo hành" },
  { href: "/blog", label: "Blog" },
  { href: "/khuyen-mai", label: "Khuyến mãi - hot", hot: true },
];

export function StorefrontHeader({
  categories,
  settings,
}: {
  categories: CategoryNode[];
  settings: PublicSettings;
}) {
  const router = useRouter();
  const { totalCount } = useCart();
  const [query, setQuery] = useState("");
  const [megaOpen, setMegaOpen] = useState(false);
  const [activeParentId, setActiveParentId] = useState<string>(
    categories[0]?.id || ""
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeParentId && categories[0]?.id) {
      setActiveParentId(categories[0].id);
    }
  }, [categories, activeParentId]);

  const activeParent =
    categories.find((c) => c.id === activeParentId) || categories[0];

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(
      trimmed ? `/san-pham?q=${encodeURIComponent(trimmed)}` : "/san-pham"
    );
    setMobileMenuOpen(false);
  }

  return (
    <>
      {/* Top Info Bar (Desktop) */}
      <div className="hidden md:block bg-slate-900 text-slate-200 text-xs">
        <div className="max-w-7xl mx-auto px-4 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Nhà Thông Minh Tuya Chính Hãng • Bảo hành điện tử UID
            </span>
            <span className="text-slate-500">|</span>
            <span>
              Miễn phí ship đơn từ{" "}
              {new Intl.NumberFormat("vi-VN").format(settings.freeship_threshold)}₫
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href={`tel:${settings.hotline.replace(/\s+/g, "")}`}
              className="hover:text-white font-medium flex items-center gap-1"
            >
              <Phone className="w-3.5 h-3.5 text-amber-400" />
              Hotline: {settings.hotline}
            </a>
            <Link
              href="/tra-cuu"
              className="hover:text-white flex items-center gap-1"
            >
              <Wrench className="w-3.5 h-3.5 text-sky-400" />
              Tra cứu đơn & bảo hành
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm w-full">
        <div className="max-w-7xl mx-auto px-3 sm:px-4">
          {/* Row 1: Logo + Search + Cart */}
          <div className="h-14 md:h-16 flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 shrink-0"
              aria-label="Mở danh mục"
            >
              <Menu className="w-6 h-6" />
            </button>

            <Link
              href="/"
              className="flex items-center gap-2 shrink-0 group"
              aria-label="Trang chủ IOHOME.VN"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-iohome.png"
                alt="IOHOME.VN"
                className="h-10 sm:h-11 w-auto object-contain"
              />
              <div className="leading-tight hidden sm:block">
                <div className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900">
                  IOHOME<span className="text-brand-600">.VN</span>
                </div>
                <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                  Tuya Smarthome
                </div>
              </div>
            </Link>

            {/* Search bar */}
            <form
              onSubmit={handleSearch}
              className="flex-1 min-w-0 max-w-xl mx-auto relative"
            >
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm công tắc Zigbee, khóa vân tay, mã SKU..."
                className="w-full min-w-0 h-10 pl-3.5 pr-10 rounded-xl bg-slate-100 border border-transparent focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-sm outline-none transition"
              />
              <button
                type="submit"
                aria-label="Tìm kiếm"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-brand-50"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {/* Quick actions right */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <a
                href={settings.zalo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-semibold transition"
              >
                Chat Zalo
              </a>

              <Link
                href="/gio-hang"
                className="relative inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 font-semibold text-sm transition"
                aria-label="Giỏ hàng"
              >
                <ShoppingCart className="w-5 h-5" />
                <span className="hidden sm:inline">Giỏ hàng</span>
                {totalCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-accent-600 text-white text-[11px] font-bold flex items-center justify-center shadow">
                    {totalCount > 99 ? "99+" : totalCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* Row 2 (Desktop): Mega Menu Trigger + 5 Main Nav Links */}
          <div className="hidden lg:flex items-center gap-6 h-11 border-t border-slate-100">
            <div
              className="relative h-full flex items-center"
              onMouseEnter={() => setMegaOpen(true)}
              onMouseLeave={() => setMegaOpen(false)}
            >
              <button
                type="button"
                onClick={() => setMegaOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition"
              >
                <LayoutGrid className="w-4 h-4" />
                Danh mục sản phẩm
                <ChevronDown className="w-4 h-4" />
              </button>

              {/* Desktop Mega Menu Panel */}
              {megaOpen && categories.length > 0 && (
                <div className="absolute left-0 top-full pt-1 w-[780px] z-50">
                  <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-12 min-h-[380px]">
                    {/* Left Column: 8 Parent Categories */}
                    <div className="col-span-5 bg-slate-50 border-r border-slate-200 py-2">
                      {categories.map((cat) => {
                        const isActive = activeParent?.id === cat.id;
                        return (
                          <Link
                            key={cat.id}
                            href={`/san-pham?danh-muc=${cat.slug}`}
                            onMouseEnter={() => setActiveParentId(cat.id)}
                            onClick={() => setMegaOpen(false)}
                            className={`flex items-center justify-between px-4 py-2.5 text-sm font-medium transition ${
                              isActive
                                ? "bg-white text-brand-700 font-semibold border-l-4 border-brand-600"
                                : "text-slate-700 hover:bg-white/70"
                            }`}
                          >
                            <span>{cat.name}</span>
                            {cat.children.length > 0 && (
                              <ChevronRight className="w-4 h-4 text-slate-400" />
                            )}
                          </Link>
                        );
                      })}
                    </div>

                    {/* Right Pane: Subcategories */}
                    <div className="col-span-7 p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                          <h3 className="font-bold text-slate-900">
                            {activeParent?.name}
                          </h3>
                          {activeParent && (
                            <Link
                              href={`/san-pham?danh-muc=${activeParent.slug}`}
                              onClick={() => setMegaOpen(false)}
                              className="text-xs font-semibold text-brand-600 hover:underline"
                            >
                              Xem tất cả →
                            </Link>
                          )}
                        </div>

                        {activeParent && activeParent.children.length > 0 ? (
                          <div className="grid grid-cols-2 gap-2">
                            {activeParent.children.map((sub) => (
                              <Link
                                key={sub.id}
                                href={`/san-pham?danh-muc=${sub.slug}`}
                                onClick={() => setMegaOpen(false)}
                                className="px-3 py-2 rounded-xl text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700 transition"
                              >
                                {sub.name}
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-500">
                            Khám phá toàn bộ sản phẩm thuộc nhóm{" "}
                            <span className="font-semibold text-slate-700">
                              {activeParent?.name}
                            </span>{" "}
                            chính hãng tại IOHOME.VN.
                          </p>
                        )}
                      </div>

                      <div className="mt-4 p-3 rounded-xl bg-gradient-to-r from-brand-50 to-sky-50 border border-brand-100 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-brand-800">
                            Cần tư vấn giải pháp không đục tường?
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Kỹ thuật IOHOME khảo sát & báo giá trọn gói tận nơi
                          </div>
                        </div>
                        <Link
                          href="/tron-goi-lap-dat"
                          onClick={() => setMegaOpen(false)}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                        >
                          Nhận tư vấn
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 5 Thanh Header chính */}
            <nav className="flex items-center gap-6">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm font-semibold transition flex items-center gap-1 ${
                    item.hot
                      ? "text-accent-600 hover:text-accent-500"
                      : "text-slate-700 hover:text-brand-600"
                  }`}
                >
                  {item.hot && <Flame className="w-4 h-4 fill-accent-500 text-accent-600" />}
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </header>

      {/* Mobile Drawer + Accordion */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[86%] max-w-sm bg-white h-full flex flex-col shadow-2xl z-10 overflow-hidden">
            <div className="px-4 py-3.5 bg-brand-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="bg-white rounded-xl p-1 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo-iohome.png"
                    alt="IOHOME.VN"
                    className="h-8 w-auto object-contain"
                  />
                </div>
                <div>
                  <div className="font-extrabold text-base">IOHOME.VN</div>
                  <div className="text-[11px] text-brand-100">
                    Nhà Thông Minh Tuya Chính Hãng
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25"
                aria-label="Đóng menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {/* 5 Điều hướng chính */}
              <div className="p-3 grid grid-cols-1 gap-1">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold ${
                      item.hot
                        ? "bg-orange-50 text-accent-600"
                        : "text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {item.hot && <Flame className="w-4 h-4" />}
                      {item.label}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </Link>
                ))}
              </div>

              {/* 8 Nhóm danh mục Accordion */}
              <div className="p-3">
                <div className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Danh mục Smarthome
                </div>
                <div className="space-y-1">
                  {categories.map((cat) => {
                    const isOpen = expandedCatId === cat.id;
                    const hasChildren = cat.children.length > 0;
                    return (
                      <div
                        key={cat.id}
                        className="rounded-xl border border-slate-100 overflow-hidden"
                      >
                        <div className="flex items-center">
                          <Link
                            href={`/san-pham?danh-muc=${cat.slug}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex-1 px-3 py-2.5 text-sm font-semibold text-slate-800 hover:text-brand-600"
                          >
                            {cat.name}
                          </Link>
                          {hasChildren && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCatId(isOpen ? null : cat.id)
                              }
                              className="p-2.5 text-slate-500 hover:bg-slate-50"
                              aria-label={`Mở rộng ${cat.name}`}
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform ${
                                  isOpen ? "rotate-180 text-brand-600" : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                        {hasChildren && isOpen && (
                          <div className="bg-slate-50 px-3 py-2 space-y-1 border-t border-slate-100">
                            {cat.children.map((sub) => (
                              <Link
                                key={sub.id}
                                href={`/san-pham?danh-muc=${sub.slug}`}
                                onClick={() => setMobileMenuOpen(false)}
                                className="block px-2 py-2 rounded-lg text-sm text-slate-600 hover:bg-white hover:text-brand-700"
                              >
                                • {sub.name}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer Mobile Drawer */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 grid grid-cols-2 gap-2 pb-safe">
              <a
                href={`tel:${settings.hotline.replace(/\s+/g, "")}`}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-brand-600 text-white text-xs font-bold"
              >
                <Phone className="w-4 h-4" />
                Gọi {settings.hotline}
              </a>
              <a
                href={settings.zalo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
              >
                Chat Zalo
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  FileText,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Ticket,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { APP_BUILD_SHA, APP_VERSION_LABEL } from "@/lib/app-version";
import type { Profile } from "@/types/database";

const ADMIN_NAV: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}[] = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard, exact: true },
  { href: "/admin/reports", label: "Báo cáo doanh thu", icon: BarChart3 },
  { href: "/admin/orders", label: "Đơn hàng", icon: ShoppingBag },
  { href: "/admin/tickets", label: "Phiếu kỹ thuật", icon: Wrench },
  { href: "/admin/receipts", label: "Phiếu thu", icon: Receipt },
  { href: "/admin/warranties", label: "Bảo hành UID", icon: ShieldCheck },
  { href: "/admin/inventory", label: "Kho hàng UID", icon: Boxes },
  { href: "/admin/products", label: "Sản phẩm", icon: Package },
  { href: "/admin/categories", label: "Danh mục", icon: FolderTree },
  { href: "/admin/banners", label: "Banner & Sale", icon: ImageIcon },
  { href: "/admin/vouchers", label: "Voucher", icon: Ticket },
  { href: "/admin/reviews", label: "Đánh giá", icon: Star },
  { href: "/admin/posts", label: "Blog & Chính sách", icon: FileText },
  { href: "/admin/staff", label: "Nhân sự thợ", icon: Users },
  { href: "/admin/settings", label: "Cài đặt chung", icon: Settings },
];

const TECH_NAV: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}[] = [
  { href: "/admin/tickets", label: "Phiếu của tôi", icon: Wrench },
  { href: "/admin/warranties", label: "Kích hoạt UID", icon: ShieldCheck },
  { href: "/admin/receipts", label: "Thu tiền", icon: Receipt },
];

export function AdminShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isTech = profile.role === "technician";
  const navItems = isTech ? TECH_NAV : ADMIN_NAV;

  async function handleLogout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  // Giao diện Mobile-first gọn nhẹ dành riêng cho Thợ / Kỹ thuật viên
  if (isTech) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 bg-brand-700 text-white px-4 h-14 flex items-center justify-between shadow">
          <div className="flex items-center gap-2.5">
            <div className="bg-white rounded-lg p-1 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-iohome.png"
                alt="IOHOME.VN"
                className="h-7 w-auto object-contain"
              />
            </div>
            <div>
              <div className="font-extrabold text-sm leading-tight">
                IOHOME Kỹ Thuật
              </div>
              <div className="text-[11px] text-brand-100">
                {profile.full_name || "Kỹ thuật viên"} • {APP_VERSION_LABEL}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
          >
            <LogOut className="w-3.5 h-3.5" />
            Đăng xuất
          </button>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-3 py-4 pb-24">
          {children}
        </main>

        {/* Sticky Bottom Navigation 1 tay cho Kỹ thuật viên */}
        <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 shadow-sticky pb-safe">
          <div className="max-w-3xl mx-auto grid grid-cols-3">
            {TECH_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-bold transition ${
                    active ? "text-brand-700" : "text-slate-500"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${active ? "text-brand-600" : "text-slate-400"}`}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  // Giao diện Quản trị đầy đủ cho Admin
  return (
    <div className="min-h-screen bg-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-slate-900 text-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-2.5">
            <div className="bg-white rounded-xl p-1 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-iohome.png"
                alt="IOHOME.VN"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div>
              <div className="font-extrabold text-white text-sm">
                IOHOME Admin
              </div>
              <div className="text-[11px] text-slate-400">
                {profile.full_name || "Chủ shop"}
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-1.5">
          <Link
            href="/"
            className="block w-full text-center py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
          >
            Xem Website Khách hàng
          </Link>
          <div
            className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-400"
            title={APP_BUILD_SHA ? `Commit ${APP_BUILD_SHA}` : undefined}
          >
            <span>Phiên bản</span>
            <span className="font-mono font-semibold text-slate-300">
              {APP_VERSION_LABEL}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header for Admin */}
        <header className="lg:hidden sticky top-0 z-30 bg-slate-900 text-white h-14 px-3 flex items-center justify-between shadow">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-xl bg-white/10"
              aria-label="Mở menu quản trị"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="bg-white rounded-lg p-0.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-iohome.png"
                alt="IOHOME.VN"
                className="h-7 w-auto object-contain"
              />
            </div>
            <span className="font-extrabold text-sm">IOHOME Admin</span>
          </div>
          <Link
            href="/"
            className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white/10"
          >
            Storefront
          </Link>
        </header>

        <main className="flex-1 p-3 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Drawer for Admin */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 bg-slate-900 text-white h-full z-10 flex flex-col">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="font-extrabold">IOHOME Admin</div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href, item.exact);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                      active
                        ? "bg-brand-600 text-white"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-800 pb-safe space-y-2">
              <div
                className="flex items-center justify-between px-2 text-[11px] text-slate-400"
                title={APP_BUILD_SHA ? `Commit ${APP_BUILD_SHA}` : undefined}
              >
                <span>Phiên bản phần mềm</span>
                <span className="font-mono font-semibold text-slate-300">
                  {APP_VERSION_LABEL}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

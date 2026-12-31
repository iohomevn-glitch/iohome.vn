import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  DollarSign,
  FolderTree,
  Image as ImageIcon,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDateTimeVN, formatVnd } from "@/lib/format";
import { ORDER_STATUS_META } from "@/lib/order-audit";
import type { OrderStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");
  if (session.profile.role === "technician") redirect("/admin/tickets");

  const supabase = createSupabaseAdminClient();
  const now = new Date();
  const startOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).toISOString();
  const startOfMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  ).toISOString();

  const [ordersRes, ticketsRes, lowStockRes, paidReceiptsRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, order_code, customer_name, phone, total_amount, status, created_at")
      .neq("status", "void")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("service_tickets")
      .select("id, ticket_code, type, customer_name, phone, status, technician_name, created_at")
      .in("status", ["new", "in_progress", "waiting_parts"])
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("product_variants")
      .select("id, variant_name, sku, stock, product:products(name, slug)")
      .lte("stock", 5)
      .order("stock", { ascending: true })
      .limit(15),
    supabase
      .from("receipts")
      .select("order_id, total_amount, status, paid_at")
      .neq("status", "void")
      .limit(500),
  ]);

  const orders = ordersRes.data || [];
  const openTickets = ticketsRes.data || [];
  const lowStock = lowStockRes.data || [];
  const allReceipts = paidReceiptsRes.data || [];

  const paidReceiptsThisMonth = allReceipts.filter(
    (r) => r.status === "paid" && r.paid_at && r.paid_at >= startOfMonth
  );

  // Gom số tiền đã thu & chờ thu theo từng đơn hàng
  const paidByOrder = new Map<string, number>();
  const pendingByOrder = new Map<string, number>();
  for (const r of allReceipts) {
    if (!r.order_id) continue;
    const amt = Number(r.total_amount || 0);
    if (r.status === "paid") {
      paidByOrder.set(r.order_id, (paidByOrder.get(r.order_id) || 0) + amt);
    } else if (r.status === "unpaid" || r.status === "cash_reported") {
      pendingByOrder.set(r.order_id, (pendingByOrder.get(r.order_id) || 0) + amt);
    }
  }

  const newOrdersCount = orders.filter((o) => o.status === "new").length;
  const validOrders = orders.filter(
    (o) => o.status !== "cancelled" && o.status !== "void"
  );

  const todayOrderRevenue = validOrders
    .filter((o) => o.created_at >= startOfDay)
    .reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const monthOrderRevenue = validOrders
    .filter((o) => o.created_at >= startOfMonth)
    .reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const monthReceiptRevenue = paidReceiptsThisMonth.reduce(
    (s, r) => s + Number(r.total_amount || 0),
    0
  );

  const totalDebtAmount = validOrders.reduce((s, o) => {
    const total = Number(o.total_amount || 0);
    const paid = paidByOrder.get(o.id) || 0;
    return s + Math.max(0, total - paid);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Tổng quan IOHOME.VN
          </h1>
          <p className="text-sm text-slate-500">
            Theo dõi đơn hàng mới, doanh thu, kho sắp hết & phiếu kỹ thuật đang mở
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/reports"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <TrendingUp className="w-4 h-4" />
            Báo cáo & Xuất Excel
          </Link>
          <Link
            href="/admin/products"
            className="px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Package className="w-4 h-4" />
            Quản lý & Thêm sản phẩm
          </Link>
          <Link
            href="/admin/tickets"
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
          >
            Phiếu kỹ thuật
          </Link>
          <Link
            href="/admin/receipts"
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            Tạo phiếu thu
          </Link>
        </div>
      </div>

      {/* Lối tắt nhanh các mục Quản trị */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { href: "/admin/products", label: "Sản phẩm", icon: Package, cls: "bg-orange-50 text-orange-700 border-orange-200" },
          { href: "/admin/orders", label: "Đơn hàng", icon: ShoppingBag, cls: "bg-blue-50 text-blue-700 border-blue-200" },
          { href: "/admin/categories", label: "Danh mục", icon: FolderTree, cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
          { href: "/admin/banners", label: "Banner & Sale", icon: ImageIcon, cls: "bg-pink-50 text-pink-700 border-pink-200" },
          { href: "/admin/warranties", label: "Bảo hành UID", icon: ShieldCheck, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
          { href: "/admin/inventory", label: "Kho hàng UID", icon: Boxes, cls: "bg-cyan-50 text-cyan-800 border-cyan-200" },
          { href: "/admin/tickets", label: "Phiếu kỹ thuật", icon: Wrench, cls: "bg-amber-50 text-amber-800 border-amber-200" },
          { href: "/admin/receipts", label: "Phiếu thu", icon: Receipt, cls: "bg-teal-50 text-teal-700 border-teal-200" },
          { href: "/admin/vouchers", label: "Voucher", icon: Ticket, cls: "bg-purple-50 text-purple-700 border-purple-200" },
          { href: "/admin/staff", label: "Nhân sự thợ", icon: Users, cls: "bg-sky-50 text-sky-700 border-sky-200" },
          { href: "/admin/settings", label: "Cài đặt", icon: Settings, cls: "bg-slate-100 text-slate-700 border-slate-200" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-2xl border p-3 flex flex-col items-center justify-center text-center gap-1.5 hover:shadow-sm transition ${item.cls}`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-xs font-bold">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Đơn hàng mới</span>
            <ShoppingBag className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {newOrdersCount}
          </div>
          <Link
            href="/admin/orders"
            className="text-[11px] font-semibold text-brand-600 hover:underline"
          >
            Xem danh sách đơn →
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Doanh thu hôm nay</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-700">
            {formatVnd(todayOrderRevenue)}
          </div>
          <div className="text-[11px] text-slate-400">
            Từ đơn hàng hợp lệ trong ngày
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Doanh thu tháng này</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900">
            {formatVnd(monthOrderRevenue)}
          </div>
          <div className="text-[11px] text-slate-500">
            Thực thu: <b className="text-emerald-700">{formatVnd(monthReceiptRevenue)}</b>
            {totalDebtAmount > 0 && (
              <>
                {" "}• Còn nợ:{" "}
                <b className="text-amber-700">{formatVnd(totalDebtAmount)}</b>
              </>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Phiếu kỹ thuật mở</span>
            <Wrench className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-600">
            {openTickets.length}
          </div>
          <Link
            href="/admin/tickets"
            className="text-[11px] font-semibold text-brand-600 hover:underline"
          >
            Phân công & theo dõi →
          </Link>
        </div>
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Đơn hàng gần đây */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-slate-900">Đơn hàng mới nhất</h2>
            <Link
              href="/admin/orders"
              className="text-xs font-bold text-brand-600 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {orders.slice(0, 6).map((o) => {
              const stMeta =
                ORDER_STATUS_META[o.status as OrderStatus] ||
                ORDER_STATUS_META.new;
              const orderTotal = Number(o.total_amount || 0);
              const paid = paidByOrder.get(o.id) || 0;
              const pending = pendingByOrder.get(o.id) || 0;
              const debt = Math.max(0, orderTotal - paid);

              return (
                <div
                  key={o.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-brand-700">
                        {o.order_code}
                      </span>
                      <span>— {o.customer_name}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {o.phone} • {formatDateTimeVN(o.created_at)}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <div className="font-extrabold text-red-600">
                      {formatVnd(orderTotal)}
                    </div>
                    <div className="flex items-center justify-end gap-1 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </span>
                    </div>
                    {orderTotal > 0 && o.status !== "cancelled" && (
                      <div className="text-[10px] font-semibold">
                        {debt <= 0 ? (
                          <span className="text-emerald-700">✓ Đã thu đủ</span>
                        ) : paid > 0 ? (
                          <span className="text-amber-700">
                            Thu {formatVnd(paid)} • Nợ {formatVnd(debt)}
                          </span>
                        ) : pending > 0 ? (
                          <span className="text-sky-700">
                            Chờ thu {formatVnd(pending)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Chưa thu</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {orders.length === 0 && (
              <p className="text-sm text-slate-400 py-4 text-center">
                Chưa có đơn hàng nào.
              </p>
            )}
          </div>
        </div>

        {/* Sản phẩm sắp hết hàng (stock <= 5) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Sắp hết hàng (tồn ≤ 5)
            </h2>
            <Link
              href="/admin/inventory"
              className="text-xs font-bold text-brand-600 hover:underline"
            >
              Nhập kho
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {lowStock.map((v) => {
              const prod = Array.isArray(v.product) ? v.product[0] : v.product;
              return (
                <div
                  key={v.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">
                      {prod?.name || "Sản phẩm"}
                    </div>
                    <div className="text-slate-500">
                      {v.variant_name} {v.sku ? `• ${v.sku}` : ""}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-extrabold shrink-0 ${
                      v.stock === 0
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    Còn {v.stock}
                  </span>
                </div>
              );
            })}
            {lowStock.length === 0 && (
              <p className="text-sm text-emerald-600 py-4 text-center">
                Tất cả phân loại sản phẩm đều còn tồn kho tốt!
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Phiếu kỹ thuật đang mở */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-slate-900">
            Phiếu Lắp đặt / Bảo hành / Sửa chữa đang mở
          </h2>
          <Link
            href="/admin/tickets"
            className="text-xs font-bold text-brand-600 hover:underline"
          >
            Mở bảng phiếu
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {openTickets.slice(0, 6).map((t) => (
            <Link
              key={t.id}
              href="/admin/tickets"
              className="p-3.5 rounded-2xl border border-slate-200 hover:border-brand-400 transition space-y-1"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-extrabold text-brand-700">
                  {t.ticket_code}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold uppercase text-[10px]">
                  {t.type}
                </span>
              </div>
              <div className="font-bold text-sm text-slate-900">
                {t.customer_name} • {t.phone}
              </div>
              <div className="text-xs text-slate-500">
                Thợ: <b>{t.technician_name || "Chưa phân công"}</b>
              </div>
            </Link>
          ))}
          {openTickets.length === 0 && (
            <p className="text-sm text-slate-400 col-span-full py-4 text-center">
              Không có phiếu kỹ thuật nào đang mở.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

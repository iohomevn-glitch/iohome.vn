"use client";

import React, { useMemo, useState } from "react";
import {
  Banknote,
  Calendar,
  Download,
  QrCode,
  Receipt as ReceiptIcon,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import type { Order, Receipt } from "@/types/database";
import { formatDateTimeVN, formatDateVN, formatVnd } from "@/lib/format";

type PeriodKey = "today" | "week" | "month" | "prev_month" | "year" | "custom";

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getRangeForPeriod(
  period: PeriodKey,
  customStart: string,
  customEnd: string
): { start: Date; end: Date; label: string } {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );

  if (period === "today") {
    return { start: startOfToday, end: endOfToday, label: "Hôm nay" };
  }
  if (period === "week") {
    // Thứ 2 đầu tuần -> hôm nay
    const dow = now.getDay(); // 0=CN, 1=T2...
    const diffToMon = dow === 0 ? 6 : dow - 1;
    const monday = new Date(startOfToday);
    monday.setDate(monday.getDate() - diffToMon);
    return { start: monday, end: endOfToday, label: "Tuần này" };
  }
  if (period === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return {
      start,
      end: endOfToday,
      label: `Tháng ${now.getMonth() + 1}/${now.getFullYear()}`,
    };
  }
  if (period === "prev_month") {
    const start = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      1,
      0,
      0,
      0,
      0
    );
    const end = new Date(
      now.getFullYear(),
      now.getMonth(),
      0,
      23,
      59,
      59,
      999
    );
    return {
      start,
      end,
      label: `Tháng ${start.getMonth() + 1}/${start.getFullYear()}`,
    };
  }
  if (period === "year") {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    return { start, end: endOfToday, label: `Năm ${now.getFullYear()}` };
  }

  const s = customStart
    ? new Date(`${customStart}T00:00:00+07:00`)
    : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const e = customEnd
    ? new Date(`${customEnd}T23:59:59+07:00`)
    : endOfToday;
  return {
    start: Number.isNaN(s.getTime()) ? startOfToday : s,
    end: Number.isNaN(e.getTime()) ? endOfToday : e,
    label: `${formatDateVN(s)} — ${formatDateVN(e)}`,
  };
}

export function ReportsManager({
  orders,
  receipts,
}: {
  orders: Order[];
  receipts: Receipt[];
}) {
  const now = new Date();
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [customStart, setCustomStart] = useState(
    toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [customEnd, setCustomEnd] = useState(toDateInputValue(now));
  const [exporting, setExporting] = useState(false);

  const range = useMemo(
    () => getRangeForPeriod(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const report = useMemo(() => {
    const sMs = range.start.getTime();
    const eMs = range.end.getTime();

    const ordersInRange = orders.filter((o) => {
      const t = new Date(o.created_at).getTime();
      return t >= sMs && t <= eMs;
    });

    const receiptsInRange = receipts.filter((r) => {
      const refDate = r.paid_at || r.created_at;
      const t = new Date(refDate).getTime();
      return t >= sMs && t <= eMs;
    });

    const validOrders = ordersInRange.filter(
      (o) => o.status !== "cancelled" && o.status !== "void"
    );
    const paidReceipts = receiptsInRange.filter((r) => r.status === "paid");
    const unpaidReceipts = receiptsInRange.filter(
      (r) => r.status === "unpaid" || r.status === "cash_reported"
    );

    const orderRevenue = validOrders.reduce(
      (sum, o) => sum + Number(o.total_amount || 0),
      0
    );
    const paidReceiptsTotal = paidReceipts.reduce(
      (sum, r) => sum + Number(r.total_amount || 0),
      0
    );
    const paidVietQr = paidReceipts
      .filter((r) => r.payment_method === "vietqr")
      .reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
    const paidCash = paidReceipts
      .filter((r) => r.payment_method === "cash")
      .reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
    const paidCompanyAccount = paidReceipts
      .filter((r) => r.account_type === "company")
      .reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
    const paidPersonalAccount = paidReceipts
      .filter((r) => r.account_type !== "company")
      .reduce((sum, r) => sum + Number(r.total_amount || 0), 0);

    // Phiếu thu lẻ / dịch vụ (không gắn đơn hàng) để tránh cộng trùng với doanh thu đơn hàng
    const standalonePaidReceipts = paidReceipts
      .filter((r) => !r.order_id)
      .reduce((sum, r) => sum + Number(r.total_amount || 0), 0);

    // Tính tổng tiền đã thực thu cho từng đơn hàng (tính trên toàn bộ phiếu thu paid gắn order_id)
    const paidByOrderId = new Map<string, number>();
    for (const r of receipts) {
      if (r.order_id && r.status === "paid") {
        paidByOrderId.set(
          r.order_id,
          (paidByOrderId.get(r.order_id) || 0) + Number(r.total_amount || 0)
        );
      }
    }

    const orderDebtList = validOrders
      .map((o) => {
        const total = Number(o.total_amount || 0);
        const paid = paidByOrderId.get(o.id) || 0;
        const debt = Math.max(0, total - paid);
        return { order: o, total, paid, debt };
      })
      .filter((x) => x.debt > 0);

    const orderPaidTotal = validOrders.reduce(
      (sum, o) =>
        sum +
        Math.min(Number(o.total_amount || 0), paidByOrderId.get(o.id) || 0),
      0
    );
    const totalOrderDebt = orderDebtList.reduce((sum, x) => sum + x.debt, 0);

    const netTotalRevenue = orderRevenue + standalonePaidReceipts;
    const unpaidReceivables = unpaidReceipts.reduce(
      (sum, r) => sum + Number(r.total_amount || 0),
      0
    );

    // Thống kê gộp theo ngày (hoặc theo tháng nếu chọn cả năm)
    const byBucket = new Map<
      string,
      {
        label: string;
        ordersCount: number;
        orderRevenue: number;
        standaloneReceipts: number;
        netRevenue: number;
      }
    >();

    const groupByMonth = period === "year";
    const keyOf = (iso: string) => {
      const d = new Date(iso);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return groupByMonth ? `${y}-${m}` : `${y}-${m}-${day}`;
    };
    const labelOf = (key: string) => {
      if (groupByMonth) {
        const [y, m] = key.split("-");
        return `Tháng ${m}/${y}`;
      }
      const [y, m, d] = key.split("-");
      return `${d}/${m}/${y}`;
    };

    for (const o of validOrders) {
      const k = keyOf(o.created_at);
      const row = byBucket.get(k) || {
        label: labelOf(k),
        ordersCount: 0,
        orderRevenue: 0,
        standaloneReceipts: 0,
        netRevenue: 0,
      };
      row.ordersCount += 1;
      row.orderRevenue += Number(o.total_amount || 0);
      row.netRevenue += Number(o.total_amount || 0);
      byBucket.set(k, row);
    }

    for (const r of paidReceipts) {
      if (r.order_id) continue;
      const k = keyOf(r.paid_at || r.created_at);
      const row = byBucket.get(k) || {
        label: labelOf(k),
        ordersCount: 0,
        orderRevenue: 0,
        standaloneReceipts: 0,
        netRevenue: 0,
      };
      row.standaloneReceipts += Number(r.total_amount || 0);
      row.netRevenue += Number(r.total_amount || 0);
      byBucket.set(k, row);
    }

    const timeline = Array.from(byBucket.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([, val]) => val);

    return {
      ordersInRange,
      receiptsInRange,
      validOrders,
      paidReceipts,
      unpaidReceipts,
      orderRevenue,
      paidReceiptsTotal,
      paidVietQr,
      paidCash,
      paidCompanyAccount,
      paidPersonalAccount,
      standalonePaidReceipts,
      netTotalRevenue,
      unpaidReceivables,
      paidByOrderId,
      orderPaidTotal,
      totalOrderDebt,
      orderDebtList,
      timeline,
    };
  }, [orders, receipts, range, period]);

  async function handleExportExcel() {
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      // Sheet 1: Tổng hợp
      const summaryRows = [
        { "Chỉ tiêu": "Kỳ báo cáo", "Giá trị": range.label },
        {
          "Chỉ tiêu": "Từ ngày",
          "Giá trị": formatDateVN(range.start),
        },
        {
          "Chỉ tiêu": "Đến ngày",
          "Giá trị": formatDateVN(range.end),
        },
        {
          "Chỉ tiêu": "Tổng doanh thu thuần (Đơn hợp lệ + Phiếu thu lẻ)",
          "Giá trị": report.netTotalRevenue,
        },
        {
          "Chỉ tiêu": "Doanh thu Đơn hàng web & PO hợp lệ",
          "Giá trị": report.orderRevenue,
        },
        {
          "Chỉ tiêu": "Số đơn hàng hợp lệ",
          "Giá trị": report.validOrders.length,
        },
        {
          "Chỉ tiêu": "Tổng Phiếu thu đã xác nhận (paid)",
          "Giá trị": report.paidReceiptsTotal,
        },
        {
          "Chỉ tiêu": "  • Trong đó: Phiếu thu lẻ / dịch vụ (không trùng đơn)",
          "Giá trị": report.standalonePaidReceipts,
        },
        {
          "Chỉ tiêu": "  • Thu vào TK Công ty (VAT)",
          "Giá trị": report.paidCompanyAccount,
        },
        {
          "Chỉ tiêu": "  • Thu vào TK Cá nhân (Không VAT)",
          "Giá trị": report.paidPersonalAccount,
        },
        {
          "Chỉ tiêu": "  • Thu qua VietQR",
          "Giá trị": report.paidVietQr,
        },
        {
          "Chỉ tiêu": "  • Thu Tiền mặt",
          "Giá trị": report.paidCash,
        },
        {
          "Chỉ tiêu": "Công nợ đơn hàng & PO còn phải thu",
          "Giá trị": report.totalOrderDebt,
        },
        {
          "Chỉ tiêu": "Đã thực thu từ đơn hàng & PO trong kỳ",
          "Giá trị": report.orderPaidTotal,
        },
        {
          "Chỉ tiêu": "Phiếu thu đang chờ chuyển khoản (unpaid)",
          "Giá trị": report.unpaidReceivables,
        },
      ];
      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      XLSX.utils.book_append_sheet(wb, wsSummary, "Tong_Hop");

      // Sheet 2: Chi tiết đơn hàng (kèm Đã thu & Còn nợ)
      const orderRows = report.ordersInRange.map((o) => {
        const total = Number(o.total_amount || 0);
        const paid = report.paidByOrderId.get(o.id) || 0;
        const debt =
          o.status === "cancelled" || o.status === "void"
            ? 0
            : Math.max(0, total - paid);
        return {
          "Mã đơn": o.order_code,
          "Ngày tạo": formatDateTimeVN(o.created_at),
          "Khách hàng": o.customer_name,
          "SĐT": o.phone,
          "Trạng thái": o.status,
          "Thanh toán": o.payment_method,
          "Tạm tính": Number(o.subtotal || 0),
          "Giảm giá": Number(o.discount_amount || 0),
          "Phí ship": Number(o.shipping_fee || 0),
          "Tổng tiền": total,
          "Đã thu": paid,
          "Còn nợ": debt,
          "Lý do Void": o.void_note || "",
        };
      });
      const wsOrders = XLSX.utils.json_to_sheet(
        orderRows.length > 0
          ? orderRows
          : [{ "Thông báo": "Không có đơn hàng trong kỳ này" }]
      );
      XLSX.utils.book_append_sheet(wb, wsOrders, "Chi_Tiet_Don_Hang");

      // Sheet 3: Chi tiết phiếu thu (phân tách TK Công ty / TK Cá nhân)
      const receiptRows = report.receiptsInRange.map((r) => ({
        "Mã phiếu thu": r.receipt_code,
        "Ngày thu / tạo": formatDateTimeVN(r.paid_at || r.created_at),
        "Khách hàng": r.customer_name,
        "Công ty khách": r.buyer_company_name || "",
        "MST khách": r.buyer_tax_code || "",
        "SĐT": r.phone,
        "Tài khoản nhận":
          r.account_type === "company" ? "TK Công ty (VAT)" : "TK Cá nhân",
        "Nguồn": r.order_id ? "Từ đơn hàng" : r.ticket_id ? "Phiếu dịch vụ" : "Thu lẻ / Cọc",
        "Hình thức": r.payment_method === "vietqr" ? "VietQR" : "Tiền mặt",
        "Trạng thái": r.status,
        "Số tiền": Number(r.total_amount || 0),
        "Ghi chú": r.note || "",
        "Lý do Void": r.void_note || "",
      }));
      const wsReceipts = XLSX.utils.json_to_sheet(
        receiptRows.length > 0
          ? receiptRows
          : [{ "Thông báo": "Không có phiếu thu trong kỳ này" }]
      );
      XLSX.utils.book_append_sheet(wb, wsReceipts, "Chi_Tiet_Phieu_Thu");

      const fileDate = toDateInputValue(new Date());
      XLSX.writeFile(wb, `bao-cao-doanh-thu-iohome-${period}-${fileDate}.xlsx`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Báo cáo Doanh thu & Xuất Excel
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Tổng hợp doanh thu đơn hàng & phiếu thu theo Tuần / Tháng / Năm (tự
            động chống cộng trùng phiếu thu từ đơn hàng)
          </p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExportExcel}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-sm disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {exporting ? "Đang xuất Excel..." : "Xuất báo cáo Excel (.xlsx)"}
        </button>
      </div>

      {/* Bộ chọn kỳ báo cáo */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["today", "Hôm nay"],
              ["week", "Tuần này"],
              ["month", "Tháng này"],
              ["prev_month", "Tháng trước"],
              ["year", "Cả năm nay"],
              ["custom", "Tùy chọn ngày"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                period === key
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <Calendar className="w-4 h-4 text-brand-600" />
            <span className="font-bold text-slate-600">Từ ngày:</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 font-semibold"
            />
            <span className="font-bold text-slate-600">Đến ngày:</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 font-semibold"
            />
          </div>
        )}

        <div className="text-xs text-slate-500">
          Đang xem kỳ: <b className="text-slate-900">{range.label}</b> (
          {formatDateVN(range.start)} → {formatDateVN(range.end)})
        </div>
      </div>

      {/* 4 KPI tổng hợp */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Tổng doanh thu thuần</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-700">
            {formatVnd(report.netTotalRevenue)}
          </div>
          <div className="text-[11px] text-slate-400">
            Đơn hợp lệ + Phiếu thu lẻ (không trùng)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Đơn hàng ({report.validOrders.length})</span>
            <ShoppingBag className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900">
            {formatVnd(report.orderRevenue)}
          </div>
          <div className="text-[11px] text-slate-400">
            Loại trừ đơn đã hủy & soft-void
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Phiếu thu đã thu ({report.paidReceipts.length})</span>
            <ReceiptIcon className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-indigo-700">
            {formatVnd(report.paidReceiptsTotal)}
          </div>
          <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-0.5">
              <QrCode className="w-3 h-3" /> QR: {formatVnd(report.paidVietQr)}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Banknote className="w-3 h-3" /> TM: {formatVnd(report.paidCash)}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2 pt-0.5 border-t border-slate-100">
            <span className="text-indigo-700 font-semibold">
              Cty: {formatVnd(report.paidCompanyAccount)}
            </span>
            <span>Cá nhân: {formatVnd(report.paidPersonalAccount)}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-card space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Công nợ đơn / PO ({report.orderDebtList.length})</span>
            <Banknote className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-700">
            {formatVnd(report.totalOrderDebt)}
          </div>
          <div className="text-[11px] text-slate-500">
            Đã thu đơn: <b>{formatVnd(report.orderPaidTotal)}</b>
          </div>
        </div>
      </div>

      {/* Bảng đơn hàng / PO còn công nợ */}
      {report.orderDebtList.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200 p-4 sm:p-5 shadow-card space-y-3">
          <h2 className="font-extrabold text-amber-900">
            Đơn hàng / PO còn công nợ trong kỳ ({report.orderDebtList.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3">Mã đơn / PO</th>
                  <th className="py-2 px-3">Khách hàng</th>
                  <th className="py-2 px-3 text-right">Tổng đơn</th>
                  <th className="py-2 px-3 text-right">Đã thu</th>
                  <th className="py-2 pl-3 text-right">Còn nợ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.orderDebtList.map(({ order, total, paid, debt }) => (
                  <tr key={order.id} className="hover:bg-amber-50/40">
                    <td className="py-2.5 pr-3 font-mono font-bold text-brand-700">
                      {order.order_code}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <b>{order.customer_name}</b>
                      {order.phone ? ` (${order.phone})` : ""}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatVnd(total)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                      {formatVnd(paid)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-extrabold text-red-600">
                      {formatVnd(debt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bảng chi tiết theo Ngày / Tháng */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <h2 className="font-extrabold text-slate-900">
          Chi tiết doanh thu theo {period === "year" ? "Tháng" : "Ngày"}
        </h2>
        {report.timeline.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            Chưa có dữ liệu doanh thu trong kỳ {range.label}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3">Thời gian</th>
                  <th className="py-2 px-3 text-right">Số đơn</th>
                  <th className="py-2 px-3 text-right">Doanh thu đơn</th>
                  <th className="py-2 px-3 text-right">Phiếu thu lẻ</th>
                  <th className="py-2 pl-3 text-right">Tổng thuần</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.timeline.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-bold text-slate-800">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600">
                      {row.ordersCount}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatVnd(row.orderRevenue)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-indigo-700">
                      {formatVnd(row.standaloneReceipts)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-extrabold text-emerald-700">
                      {formatVnd(row.netRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

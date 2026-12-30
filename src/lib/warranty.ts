import type { WarrantyStatus } from "@/types/database";

export interface WarrantyRemainingInfo {
  isExpired: boolean;
  label: string;
  months: number;
  days: number;
  badgeVariant: "pending" | "active" | "expired" | "swapped" | "void";
}

export function calculateWarrantyRemaining(
  expiresAt: string,
  status: WarrantyStatus,
  autoActivateAt?: string | null
): WarrantyRemainingInfo {
  if (status === "pending") {
    let label = "Chờ khách kích hoạt bảo hành";
    let daysLeft = 7;
    if (autoActivateAt) {
      const diffMs = new Date(autoActivateAt).getTime() - Date.now();
      daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      label =
        daysLeft > 0
          ? `Chờ kích hoạt (tự kích hoạt sau ${daysLeft} ngày)`
          : "Sắp tự động kích hoạt bảo hành";
    }
    return {
      isExpired: false,
      label,
      months: 0,
      days: daysLeft,
      badgeVariant: "pending",
    };
  }

  if (status === "void") {
    return {
      isExpired: true,
      label: "Đã hủy bảo hành",
      months: 0,
      days: 0,
      badgeVariant: "void",
    };
  }

  if (status === "swapped") {
    return {
      isExpired: false,
      label: "Đã đổi mới 1-1 sang mã UID khác",
      months: 0,
      days: 0,
      badgeVariant: "swapped",
    };
  }

  const now = new Date();
  const end = new Date(expiresAt);

  if (status === "expired" || end.getTime() <= now.getTime()) {
    return {
      isExpired: true,
      label: "Đã hết hạn bảo hành",
      months: 0,
      days: 0,
      badgeVariant: "expired",
    };
  }

  // Tính chính xác số tháng và ngày còn lại theo lịch
  let months =
    (end.getFullYear() - now.getFullYear()) * 12 +
    (end.getMonth() - now.getMonth());
  const anchor = new Date(now);
  anchor.setMonth(anchor.getMonth() + months);

  if (anchor.getTime() > end.getTime()) {
    months -= 1;
    anchor.setTime(now.getTime());
    anchor.setMonth(anchor.getMonth() + months);
  }

  const diffMs = Math.max(0, end.getTime() - anchor.getTime());
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let label = "";
  if (months > 0 && days > 0) {
    label = `Còn ${months} tháng ${days} ngày`;
  } else if (months > 0) {
    label = `Còn ${months} tháng`;
  } else {
    label = `Còn ${Math.max(1, days)} ngày`;
  }

  return {
    isExpired: false,
    label,
    months,
    days,
    badgeVariant: "active",
  };
}

export function addMonthsToDate(startDate: Date, months: number): Date {
  const result = new Date(startDate);
  result.setMonth(result.getMonth() + months);
  return result;
}

export function addDaysToDate(startDate: Date, days: number): Date {
  return new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000);
}

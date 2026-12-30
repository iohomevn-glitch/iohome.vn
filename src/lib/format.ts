import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatVnd(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("vi-VN").format(Math.round(num)) + "₫";
}

export function formatDateVN(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return "—";
  const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}

export function formatDateTimeVN(
  dateStr: string | Date | null | undefined
): string {
  if (!dateStr) return "—";
  const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}

export function slugifyVN(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s.\-()]/g, "").replace(/^\+84/, "0");
}

export function maskPhone(phone: string): string {
  const clean = normalizePhone(phone);
  if (clean.length < 7) return clean;
  return `${clean.slice(0, 4)}***${clean.slice(-3)}`;
}

/**
 * Che chặt số điện thoại cho trang tra cứu công khai:
 * Chỉ giữ 2 số đầu + 2 số cuối (VD: 0987824089 -> 09******89), không lộ 4 số cuối.
 */
export function maskPhoneStrict(phone: string): string {
  const clean = normalizePhone(phone);
  if (!clean) return "";
  if (clean.length <= 4) return "****";
  return `${clean.slice(0, 2)}${"*".repeat(Math.max(4, clean.length - 4))}${clean.slice(-2)}`;
}

/**
 * Che mờ họ tên cho trang tra cứu công khai:
 * VD: "PHAM CONG SON" -> "P*** C*** S**"
 */
export function maskCustomerName(name: string): string {
  const clean = name.trim();
  if (!clean) return "";
  if (clean.toLowerCase().includes("chờ khách kích hoạt")) {
    return clean;
  }
  return clean
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 1) return "*";
      return `${word[0]}${"*".repeat(Math.min(4, word.length - 1))}`;
    })
    .join(" ");
}

export function generateBusinessCode(prefix: "DH" | "DV" | "PT"): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${yy}${mm}${dd}-${rand}`;
}

export function extractYoutubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const regExp =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

export function calcDiscountPercent(
  basePrice: number,
  salePrice: number | null | undefined
): number {
  if (!salePrice || salePrice >= basePrice || basePrice <= 0) return 0;
  return Math.round(((basePrice - salePrice) / basePrice) * 100);
}

export function getEffectivePrice(
  basePrice: number,
  salePrice: number | null | undefined
): number {
  if (salePrice !== null && salePrice !== undefined && salePrice > 0 && salePrice < basePrice) {
    return salePrice;
  }
  return basePrice;
}

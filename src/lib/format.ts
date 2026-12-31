import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Quy tắc ghi số chuẩn Việt Nam trên toàn hệ thống:
 * - Dấu chấm (.) cho hàng ngàn: 1.000.000, 2.590.000
 * - Dấu phẩy (,) cho phần thập phân (số lẻ): 1.250,5 hoặc 4,8
 */
export function formatNumberVN(
  value: number | string | null | undefined,
  maxDecimals = 2
): string {
  const num = typeof value === "number" ? value : parseNumberVN(value);
  if (!Number.isFinite(num)) return "0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const fixed =
    maxDecimals <= 0
      ? String(Math.round(abs))
      : Number(abs.toFixed(maxDecimals)).toString();
  const [intPart, decPart] = fixed.split(".");
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart ? `${sign}${groupedInt},${decPart}` : `${sign}${groupedInt}`;
}

/**
 * Chuyển chuỗi số người dùng gõ/dán (chuẩn VN "2.590.000", "1.250,5" hoặc copy từ Excel "2,590,000") sang number.
 */
export function parseNumberVN(
  raw: string | number | null | undefined
): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? "").trim();
  if (!s) return 0;

  // Bỏ mọi ký tự trừ số, dấu '.', dấu ',', dấu '-'
  const cleaned = s.replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;

  // Nếu có cả '.' và ',': ký tự xuất hiện sau cùng là dấu thập phân
  const lastDot = cleaned.lastIndexOf(".");
  const lastComma = cleaned.lastIndexOf(",");
  let normalized = cleaned;

  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      // Chuẩn VN: 1.250.000,5
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Chuẩn US dán từ Excel: 1,250,000.5
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    // Chỉ có dấu phẩy: nếu sau dấu phẩy cuối là đúng 3 chữ số & có nhiều dấu phẩy (hoặc >=4 chữ số tổng kiểu 1,000) -> vẫn phân biệt:
    // Theo quy tắc VN: dấu phẩy (,) là số lẻ trừ khi có >= 2 dấu phẩy (vd 1,000,000)
    const commaCount = (cleaned.match(/,/g) || []).length;
    if (commaCount > 1) {
      normalized = cleaned.replace(/,/g, "");
    } else {
      normalized = cleaned.replace(",", ".");
    }
  } else if (lastDot !== -1) {
    // Chỉ có dấu chấm: theo quy tắc VN dấu chấm (.) là phân cách hàng ngàn
    const dotCount = (cleaned.match(/\./g) || []).length;
    const afterDot = cleaned.slice(lastDot + 1);
    if (dotCount > 1 || afterDot.length === 3) {
      normalized = cleaned.replace(/\./g, "");
    } else {
      // Số JS nội bộ truyền vào (vd "4.8" hoặc "12.5")
      normalized = cleaned;
    }
  }

  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Định dạng hiển thị trong ô nhập liệu (input) theo chuẩn VN:
 * - Hàng ngàn phân cách bằng dấu chấm (.)
 * - Phần lẻ (nếu allowDecimal) phân cách bằng dấu phẩy (,)
 */
export function formatNumberInputVN(
  raw: string | number | null | undefined,
  allowDecimal = false
): string {
  if (raw === null || raw === undefined || raw === "") return "";
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "";
    return formatNumberVN(raw, allowDecimal ? 4 : 0);
  }

  const str = String(raw).trim();
  if (!str) return "";

  if (!allowDecimal) {
    // Nếu đầu vào là chuỗi thập phân chuẩn JS/Postgres (vd "650000.00" hoặc "1250.5") -> làm tròn số nguyên, tránh gộp thành 65000000
    if (/^-?\d+\.\d{1,2}$/.test(str)) {
      const rounded = Math.round(Number(str));
      if (Number.isFinite(rounded)) {
        return formatNumberVN(rounded, 0);
      }
    }
    const digits = str.replace(/[^\d]/g, "");
    if (!digits) return "";
    const stripped = digits.replace(/^0+(?=\d)/, "");
    return stripped.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  // Cho phép số lẻ dùng dấu phẩy (,)
  // Nếu đầu vào là chuỗi số chuẩn JS từ state (vd "1250.5") -> đổi dấu '.' thập phân thành ','
  let working = str.replace(/[^\d.,]/g, "");
  if (!working) return "";

  if (working.includes(",")) {
    working = working.replace(/\./g, "");
  } else {
    const dotCount = (working.match(/\./g) || []).length;
    const lastDot = working.lastIndexOf(".");
    if (dotCount === 1 && working.slice(lastDot + 1).length !== 3) {
      working = working.replace(".", ",");
    } else {
      working = working.replace(/\./g, "");
    }
  }

  const hasComma = working.includes(",");
  const [rawInt, ...restDec] = working.split(",");
  const intDigits = rawInt.replace(/^0+(?=\d)/, "") || (hasComma ? "0" : "");
  const formattedInt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (!hasComma) return formattedInt;
  const decDigits = restDec.join("").replace(/[^\d]/g, "");
  return `${formattedInt},${decDigits}`;
}

export function formatVnd(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `${formatNumberVN(Math.round(num), 0)}₫`;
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

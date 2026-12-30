// ============================================================================
// Bit-exact TypeScript port of IOHOME VBA Mask12 / Unmask12 (XTEA + Feistel)
// Encodes 18-char (no shell) or 21-char (with shell) serial -> 12 A-Z letters
// Secret Key: 32 hex characters configured by Admin in /admin/settings
// ============================================================================

const ALPHABET_AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const M_HALF = 308915776; // 26^6
const TWEAK = "CAM12B";
const XTEA_DELTA = 0x9e3779b9;
const MAX_L = 260100000;
const MAX_R = 305344000;

export interface DecodedSerialInfo {
  serial: string;
  serialSku: string; // 12 chars (no vo) or 15 chars (with vo)
  uidRaw: string; // 12 uppercase letters, e.g. KMQWXTRZBNHP
  uidFormatted: string; // XXXX-XXXX-XXXX
  nhom: string; // 00..99
  loai: string; // 00..99
  sp: string; // 00..99
  flags: string; // 4 binary digits e.g. 1010
  nguon: "05" | "12";
  vo: string | null; // e.g. A01 or null
  seq: string; // 00..99
  yearLetter: string; // A..Z
  julianDay: string; // 000..366
}

export interface MaskResult {
  ok: boolean;
  code?: string;
  codeFormatted?: string;
  error?: string;
}

export interface UnmaskResult {
  ok: boolean;
  data?: DecodedSerialInfo;
  error?: string;
}

export function isValidSecretKeyHex(hex: string | null | undefined): boolean {
  if (!hex) return false;
  return /^[0-9a-fA-F]{32}$/.test(hex.trim());
}

/**
 * Chuẩn hóa mã UID nhập tay hoặc quét QR:
 * - Nếu là 12 chữ cái A-Z (có hoặc không có dấu '-' / khoảng trắng) -> trả về dạng XXXX-XXXX-XXXX
 * - Nếu là mã dạng khác (VD: mã demo cũ IOH-2026-0001) -> giữ nguyên chữ HOA đã trim
 */
export function canonicalizeUid(input: string): string {
  const trimmed = input.trim().toUpperCase();
  const lettersOnly = trimmed.replace(/[-\s]/g, "");
  if (/^[A-Z]{12}$/.test(lettersOnly)) {
    return `${lettersOnly.slice(0, 4)}-${lettersOnly.slice(4, 8)}-${lettersOnly.slice(8, 12)}`;
  }
  return trimmed;
}

export function stripUidDashes(input: string): string {
  return input.trim().toUpperCase().replace(/[-\s]/g, "");
}

export function isMask12Format(input: string): boolean {
  return /^[A-Z]{12}$/.test(stripUidDashes(input));
}

function getKeyWords(secretKeyHex: string): [number, number, number, number] {
  const clean = secretKeyHex.trim();
  if (!isValidSecretKeyHex(clean)) {
    throw new Error("SECRET_KEY_HEX phải gồm đúng 32 ký tự Hex (0-9, a-f).");
  }
  return [
    parseInt(clean.slice(0, 8), 16) >>> 0,
    parseInt(clean.slice(8, 16), 16) >>> 0,
    parseInt(clean.slice(16, 24), 16) >>> 0,
    parseInt(clean.slice(24, 32), 16) >>> 0,
  ];
}

function xteaEncrypt(
  v0In: number,
  v1In: number,
  k: [number, number, number, number]
): [number, number] {
  let v0 = v0In >>> 0;
  let v1 = v1In >>> 0;
  let sum = 0;

  for (let i = 0; i < 32; i++) {
    const t0 =
      (((((v1 << 4) >>> 0) ^ (v1 >>> 5)) + v1) >>> 0) ^
      ((sum + k[sum & 3]) >>> 0);
    v0 = (v0 + t0) >>> 0;
    sum = (sum + XTEA_DELTA) >>> 0;
    const t1 =
      (((((v0 << 4) >>> 0) ^ (v0 >>> 5)) + v0) >>> 0) ^
      ((sum + k[(sum >>> 11) & 3]) >>> 0);
    v1 = (v1 + t1) >>> 0;
  }

  return [v0 >>> 0, v1 >>> 0];
}

function roundFn(
  val: number,
  roundIdx: number,
  tweak: string,
  modVal: number,
  k: [number, number, number, number]
): number {
  const hi = Math.floor(val / 4294967296);
  const lo = val - hi * 4294967296;
  let v0 = lo >>> 0;
  let v1 = (hi + roundIdx * 65536) >>> 0;

  [v0, v1] = xteaEncrypt(v0, v1, k);

  for (let i = 0; i < tweak.length; i += 4) {
    let acc = 0;
    for (let j = 0; j < 4; j++) {
      if (i + j < tweak.length) {
        acc = acc * 256 + tweak.charCodeAt(i + j);
      }
    }
    const chunk = acc >>> 0;
    v0 = (v0 ^ chunk) >>> 0;
    [v0, v1] = xteaEncrypt(v0, v1, k);
  }

  const u0 = v0 >>> 0;
  const u48 = (v1 & 0xffff) * 4294967296 + u0;
  let res = u48 - Math.floor(u48 / modVal) * modVal;
  while (res >= modVal) res -= modVal;
  while (res < 0) res += modVal;
  return res;
}

function addMod(a: number, b: number, m: number): number {
  const s = a + b;
  return s >= m ? s - m : s;
}

function subMod(a: number, b: number, m: number): number {
  const s = a - b;
  return s < 0 ? s + m : s;
}

function encodeAlpha(valIn: number, count: number): string {
  const base = ALPHABET_AZ.length;
  let val = valIn;
  let res = "";
  for (let i = 0; i < count; i++) {
    const q = Math.floor(val / base);
    const rem = val - q * base;
    res = ALPHABET_AZ[rem] + res;
    val = q;
  }
  return res;
}

function decodeAlpha(txt: string): number {
  const base = ALPHABET_AZ.length;
  let acc = 0;
  for (let i = 0; i < txt.length; i++) {
    const pos = ALPHABET_AZ.indexOf(txt[i]);
    if (pos < 0) return -1;
    acc = acc * base + pos;
  }
  return acc;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function pad3(n: number): string {
  return String(n).padStart(3, "0");
}

export function mask12(
  serialInput: string,
  secretKeyHex: string,
  withDash = false
): MaskResult {
  if (!isValidSecretKeyHex(secretKeyHex)) {
    return {
      ok: false,
      error: "Chưa cấu hình Secret Key UID hợp lệ (32 ký tự Hex) trong Cài đặt.",
    };
  }

  const s = serialInput.trim().toUpperCase();
  if (!s) return { ok: false, error: "Serial không được để trống." };

  let hasVo = false;
  let skuLen = 12;
  if (s.length === 18) {
    hasVo = false;
    skuLen = 12;
  } else if (s.length === 21) {
    hasVo = true;
    skuLen = 15;
  } else {
    return {
      ok: false,
      error: "LOI: PHAI LA 18 (KHONG VO) HOAC 21 KY TU (P 2 SO)",
    };
  }

  const sku = s.slice(0, skuLen);
  const tail6 = s.slice(-6);

  if (!/^\d{12}$/.test(sku.slice(0, 12))) {
    return { ok: false, error: "LOI: 12 KY TU DAU CUA SKU PHAI LA SO" };
  }

  const nhom = Number(sku.slice(0, 2));
  const bChuc = Math.floor(nhom / 10);
  const bDonVi = nhom % 10;
  const loai = Number(sku.slice(2, 4));
  const sp = Number(sku.slice(4, 6));

  let flags = 0;
  for (let i = 0; i < 4; i++) {
    const ch = sku[6 + i];
    if (ch !== "0" && ch !== "1") {
      return { ok: false, error: "LOI: 4 CO TINH NANG CHI DUOC LA 0 HOAC 1" };
    }
    flags = flags * 2 + Number(ch);
  }

  const nguonStr = sku.slice(10, 12);
  let nguonIdx: number;
  if (nguonStr === "05") {
    nguonIdx = 0;
  } else if (nguonStr === "12") {
    nguonIdx = 1;
  } else {
    return { ok: false, error: "LOI: NGUON CHI HO TRO 05 HOAC 12" };
  }

  let voIdx = 0;
  if (hasVo) {
    const voStr = sku.slice(12, 15);
    if (!/^[A-Z]\d{2}$/.test(voStr)) {
      return { ok: false, error: "LOI: MA VO PHAI DANG [A-Z][00-99]" };
    }
    voIdx = 1 + (voStr.charCodeAt(0) - 65) * 100 + Number(voStr.slice(1, 3));
  }

  if (!/^\d{2}[A-Z]\d{3}$/.test(tail6)) {
    return {
      ok: false,
      error: "LOI: SAI DINH DANG 6 KY TU CUOI (P 2 SO + Q)",
    };
  }

  const seq = Number(tail6.slice(0, 2));
  const yrIdx = tail6.charCodeAt(2) - 65;
  const jul = Number(tail6.slice(3, 6));
  if (jul > 366) {
    return { ok: false, error: "LOI: NGAY JULIAN PHAI TU 000 DEN 366" };
  }

  let L = ((voIdx * 100 + sp) * 100 + loai) * 10 + bChuc;
  let RVal =
    ((((bDonVi * 16 + flags) * 2 + nguonIdx) * 100 + seq) * 26 + yrIdx) * 367 +
    jul;

  const k = getKeyWords(secretKeyHex);
  for (let r = 0; r <= 7; r++) {
    if (r % 2 === 0) {
      const fVal = roundFn(RVal, r, TWEAK, M_HALF, k);
      L = addMod(L, fVal, M_HALF);
    } else {
      const fVal = roundFn(L, r, TWEAK, M_HALF, k);
      RVal = addMod(RVal, fVal, M_HALF);
    }
  }

  const raw = encodeAlpha(L, 6) + encodeAlpha(RVal, 6);
  const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  return {
    ok: true,
    code: withDash ? formatted : raw,
    codeFormatted: formatted,
  };
}

export function unmask12(codeInput: string, secretKeyHex: string): UnmaskResult {
  if (!isValidSecretKeyHex(secretKeyHex)) {
    return {
      ok: false,
      error: "Chưa cấu hình Secret Key UID hợp lệ (32 ký tự Hex) trong Cài đặt.",
    };
  }

  const s = stripUidDashes(codeInput);
  if (!s) return { ok: false, error: "Mã UID không được để trống." };
  if (s.length !== 12) {
    return { ok: false, error: "Mã UID bảo hành phải gồm đúng 12 chữ cái A-Z." };
  }

  let L = decodeAlpha(s.slice(0, 6));
  let RVal = decodeAlpha(s.slice(6, 12));
  if (L < 0 || RVal < 0) {
    return { ok: false, error: "Mã UID chỉ được chứa các chữ cái A-Z." };
  }

  const k = getKeyWords(secretKeyHex);
  for (let r = 7; r >= 0; r--) {
    if (r % 2 === 0) {
      const fVal = roundFn(RVal, r, TWEAK, M_HALF, k);
      L = subMod(L, fVal, M_HALF);
    } else {
      const fVal = roundFn(L, r, TWEAK, M_HALF, k);
      RVal = subMod(RVal, fVal, M_HALF);
    }
  }

  if (L >= MAX_L || RVal >= MAX_R) {
    return {
      ok: false,
      error: "Mã UID không hợp lệ (mã giả hoặc gõ nhầm ký tự).",
    };
  }

  let q = Math.floor(L / 10);
  const bChuc = L - q * 10;
  let tmp = q;

  q = Math.floor(tmp / 100);
  const loai = tmp - q * 100;
  tmp = q;

  q = Math.floor(tmp / 100);
  const sp = tmp - q * 100;
  const voIdx = q;

  q = Math.floor(RVal / 367);
  const jul = RVal - q * 367;
  tmp = q;

  q = Math.floor(tmp / 26);
  const yrIdx = tmp - q * 26;
  tmp = q;

  q = Math.floor(tmp / 100);
  const seq = tmp - q * 100;
  tmp = q;

  q = Math.floor(tmp / 2);
  const nguonIdx = tmp - q * 2;
  tmp = q;

  q = Math.floor(tmp / 16);
  const flagsNum = tmp - q * 16;
  const bDonVi = q;

  const nhom = bChuc * 10 + bDonVi;
  const nguon: "05" | "12" = nguonIdx === 0 ? "05" : "12";
  const vo =
    voIdx === 0
      ? null
      : `${String.fromCharCode(65 + Math.floor((voIdx - 1) / 100))}${pad2(
          (voIdx - 1) % 100
        )}`;

  const flags =
    String((flagsNum >> 3) & 1) +
    String((flagsNum >> 2) & 1) +
    String((flagsNum >> 1) & 1) +
    String(flagsNum & 1);
  const yearLetter = String.fromCharCode(65 + yrIdx);

  const serialSku =
    pad2(nhom) + pad2(loai) + pad2(sp) + flags + nguon + (vo || "");
  const serial = serialSku + pad2(seq) + yearLetter + pad3(jul);

  return {
    ok: true,
    data: {
      serial,
      serialSku,
      uidRaw: s,
      uidFormatted: `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`,
      nhom: pad2(nhom),
      loai: pad2(loai),
      sp: pad2(sp),
      flags,
      nguon,
      vo,
      seq: pad2(seq),
      yearLetter,
      julianDay: pad3(jul),
    },
  };
}

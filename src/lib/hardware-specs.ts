import type { DecodedCameraSpecs } from "@/lib/uid-cipher";
import type {
  DeviceWarranty,
  SkuHardwareBatch,
  UidSkuCatalogItem,
} from "@/types/database";

/**
 * Chuẩn hóa ngày từ nhiều định dạng (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, hoặc Excel serial date)
 * về chuẩn YYYY-MM-DD. Trả về null nếu rỗng hoặc không hợp lệ.
 */
export function normalizeDateYmd(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;

  // Excel serial date (số ngày kể từ 1899-12-30)
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 20000 && raw < 90000) {
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(raw) * 86400 * 1000;
    const d = new Date(utcMs);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  const s = String(raw).trim();
  if (!s) return null;

  // Số chuỗi kiểu Excel serial
  if (/^\d{5}$/.test(s)) {
    const n = Number(s);
    if (n > 20000 && n < 90000) {
      return normalizeDateYmd(n);
    }
  }

  // YYYY-MM-DD hoặc YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const yyyy = Number(isoMatch[1]);
    const mm = Number(isoMatch[2]);
    const dd = Number(isoMatch[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${String(yyyy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY hoặc DD-MM-YYYY
  const vnMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (vnMatch) {
    const dd = Number(vnMatch[1]);
    const mm = Number(vnMatch[2]);
    const yyyy = Number(vnMatch[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${String(yyyy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    }
  }

  return null;
}

export function formatYmdToVn(ymd: string | null | undefined): string {
  if (!ymd) return "";
  const m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(ymd);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatBatchPeriodVN(batch: SkuHardwareBatch): string {
  const parts: string[] = [];
  if (batch.mfg_code) {
    parts.push(`Mã ${batch.mfg_code}`);
  }
  if (batch.from_date && batch.to_date) {
    parts.push(`${formatYmdToVn(batch.from_date)} → ${formatYmdToVn(batch.to_date)}`);
  } else if (batch.from_date) {
    parts.push(`Từ ${formatYmdToVn(batch.from_date)} trở đi`);
  } else if (batch.to_date) {
    parts.push(`Đến ${formatYmdToVn(batch.to_date)}`);
  }
  return parts.join(" • ") || "Giai đoạn chung";
}

function cleanText(raw: unknown, maxLen = 200): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

export function sanitizeHardwareBatches(raw: unknown): SkuHardwareBatch[] {
  if (!Array.isArray(raw)) return [];
  const out: SkuHardwareBatch[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;

    const from_date = normalizeDateYmd(obj.from_date);
    const to_date = normalizeDateYmd(obj.to_date);
    const mfg_code = cleanText(obj.mfg_code, 60)?.toUpperCase() || null;
    const label = cleanText(obj.label, 120);
    const mainboard = cleanText(obj.mainboard, 160);
    const lens = cleanText(obj.lens, 120);
    const shell_material = cleanText(obj.shell_material, 120);
    const note = cleanText(obj.note, 300);

    // Bỏ qua dòng hoàn toàn trống
    if (!mainboard && !lens && !shell_material && !note) continue;
    // Bỏ qua dòng không có cả mã lô lẫn mốc ngày
    if (!mfg_code && !from_date && !to_date) continue;

    let id = cleanText(obj.id, 64) || `b_${i + 1}_${from_date || mfg_code || "x"}`;
    if (seenIds.has(id)) {
      id = `${id}_${i + 1}`;
    }
    seenIds.add(id);

    out.push({
      id,
      label,
      mfg_code,
      from_date,
      to_date,
      mainboard,
      lens,
      shell_material,
      note,
    });
  }

  // Sắp xếp theo từ ngày mới nhất lên đầu
  return out.sort((a, b) => (b.from_date || "").localeCompare(a.from_date || ""));
}

export interface ResolvedHardwareProfile {
  mainboard: string | null;
  lens: string | null;
  shellMaterial: string | null;
  hardwareNote: string | null;
  matchedBatchLabel: string | null;
  matchedBatchPeriod: string | null;
  source: "device_override" | "sku_batch" | "sku_default" | "none";
}

function matchMfgCode(batchCodes: string | null | undefined, mfgCode: string): boolean {
  if (!batchCodes) return false;
  const list = batchCodes
    .toUpperCase()
    .split(/[,;\s|]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  return list.includes(mfgCode.toUpperCase());
}

/**
 * Khớp thông số phần cứng (Mainboard, Ống kính, Chất liệu vỏ) theo 3 mức ưu tiên (CHỈ DÙNG PHÍA ADMIN):
 * 1. Ghi đè riêng từng máy (device_warranties.hardware_*)
 * 2. Giai đoạn / Đợt build của SKU (uid_sku_catalog.hardware_batches_json khớp theo ngày/mã xuất xưởng trên Serial)
 * 3. Mặc định của SKU (uid_sku_catalog.default_*)
 */
export function resolveDeviceHardwareProfile(params: {
  serialSpecs: DecodedCameraSpecs | null;
  catalog: Pick<
    UidSkuCatalogItem,
    | "default_mainboard"
    | "default_lens"
    | "default_shell_material"
    | "hardware_batches_json"
  > | null;
  warranty: Pick<
    DeviceWarranty,
    | "hardware_mainboard"
    | "hardware_lens"
    | "hardware_shell_material"
    | "hardware_note"
  >;
}): ResolvedHardwareProfile {
  const { serialSpecs, catalog, warranty } = params;
  const batches = Array.isArray(catalog?.hardware_batches_json)
    ? catalog!.hardware_batches_json
    : [];

  let matchedBatch: SkuHardwareBatch | null = null;

  if (serialSpecs && batches.length > 0) {
    // Ưu tiên 1: Khớp chính xác mã ngày xuất xưởng (VD: D359)
    matchedBatch =
      batches.find((b) => matchMfgCode(b.mfg_code, serialSpecs.manufactureCode)) ||
      null;

    // Ưu tiên 2: Khớp theo khoảng ngày xuất xưởng (from_date <= mfgIso <= to_date)
    if (!matchedBatch && serialSpecs.manufactureDateIso) {
      const mfgIso = serialSpecs.manufactureDateIso;
      const candidates = batches.filter((b) => {
        if (!b.from_date && !b.to_date) return false;
        if (b.from_date && mfgIso < b.from_date) return false;
        if (b.to_date && mfgIso > b.to_date) return false;
        return true;
      });

      if (candidates.length > 0) {
        // Ưu tiên giai đoạn đóng kín (có cả from & to), sau đó ưu tiên from_date gần nhất (mới nhất)
        candidates.sort((a, b) => {
          const aClosed = a.from_date && a.to_date ? 1 : 0;
          const bClosed = b.from_date && b.to_date ? 1 : 0;
          if (aClosed !== bClosed) return bClosed - aClosed;
          return (b.from_date || "").localeCompare(a.from_date || "");
        });
        matchedBatch = candidates[0];
      }
    }
  }

  const hasDeviceOverride = Boolean(
    warranty.hardware_mainboard ||
      warranty.hardware_lens ||
      warranty.hardware_shell_material ||
      warranty.hardware_note
  );

  const mainboard =
    warranty.hardware_mainboard ||
    matchedBatch?.mainboard ||
    catalog?.default_mainboard ||
    null;

  const lens =
    warranty.hardware_lens ||
    matchedBatch?.lens ||
    catalog?.default_lens ||
    null;

  const shellMaterial =
    warranty.hardware_shell_material ||
    matchedBatch?.shell_material ||
    catalog?.default_shell_material ||
    null;

  const hardwareNote = warranty.hardware_note || matchedBatch?.note || null;

  let source: ResolvedHardwareProfile["source"] = "none";
  if (hasDeviceOverride) {
    source = "device_override";
  } else if (
    matchedBatch &&
    (matchedBatch.mainboard || matchedBatch.lens || matchedBatch.shell_material)
  ) {
    source = "sku_batch";
  } else if (
    catalog?.default_mainboard ||
    catalog?.default_lens ||
    catalog?.default_shell_material
  ) {
    source = "sku_default";
  }

  return {
    mainboard,
    lens,
    shellMaterial,
    hardwareNote,
    matchedBatchLabel: matchedBatch?.label || null,
    matchedBatchPeriod: matchedBatch ? formatBatchPeriodVN(matchedBatch) : null,
    source,
  };
}

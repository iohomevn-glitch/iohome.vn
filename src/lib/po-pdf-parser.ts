import { extractTextItems, type StructuredTextItem } from "unpdf";
import { formatVnd, normalizePhone } from "@/lib/format";

export interface ParsedPoItem {
  sku: string;
  product_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  warranty_months: number;
}

export interface ParsedPoResult {
  order_code: string;
  po_date: string | null; // YYYY-MM-DD
  customer_name: string;
  phone: string;
  address_detail: string;
  payment_note: string;
  items: ParsedPoItem[];
  subtotal: number;
  install_fee: number;
  vat_label: string | null;
  vat_amount: number;
  declared_total: number | null;
  computed_total: number;
  total_matches: boolean;
  warnings: string[];
  raw_preview: string;
}

function parseVndNumber(raw: string | null | undefined): number {
  if (!raw) return 0;
  const cleaned = raw
    .replace(/[^\d.,-]/g, "")
    .replace(/[.,](?=\d{3}(\D|$))/g, "")
    .replace(/,/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

function parseVnDateToIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (!m) return null;
  const dd = m[1].padStart(2, "0");
  const mm = m[2].padStart(2, "0");
  const yyyy = m[3];
  return `${yyyy}-${mm}-${dd}`;
}

interface TextLine {
  y: number;
  items: StructuredTextItem[];
  text: string;
}

/**
 * Nhóm các StructuredTextItem theo hàng ngang (Y gần nhau trong khoảng tolerance).
 * Trong không gian tọa độ PDF, gốc (0,0) ở góc dưới-trái => Y lớn hơn nằm phía trên.
 */
function groupItemsByLine(
  items: StructuredTextItem[],
  yTolerance = 3.5
): TextLine[] {
  const nonEmpty = items.filter((it) => it.str && it.str.trim().length > 0);
  const sorted = [...nonEmpty].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y;
    return a.x - b.x;
  });

  const lines: TextLine[] = [];
  for (const item of sorted) {
    let target = lines.find((ln) => Math.abs(ln.y - item.y) <= yTolerance);
    if (!target) {
      target = { y: item.y, items: [], text: "" };
      lines.push(target);
    }
    target.items.push(item);
  }

  for (const ln of lines) {
    ln.items.sort((a, b) => a.x - b.x);
    let joined = "";
    for (let i = 0; i < ln.items.length; i++) {
      const cur = ln.items[i];
      const prev = ln.items[i - 1];
      if (prev) {
        const gap = cur.x - (prev.x + prev.width);
        if (gap > 2.2 && !joined.endsWith(" ") && !cur.str.startsWith(" ")) {
          joined += " ";
        }
      }
      joined += cur.str;
    }
    ln.text = joined.replace(/\s+/g, " ").trim();
  }

  return lines.sort((a, b) => b.y - a.y);
}

function joinItemsText(items: StructuredTextItem[]): string {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  let out = "";
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const prev = sorted[i - 1];
    if (prev) {
      const gap = cur.x - (prev.x + prev.width);
      if (gap > 1.8 && !out.endsWith(" ") && !cur.str.startsWith(" ")) {
        out += " ";
      }
    }
    out += cur.str;
  }
  return out.replace(/\s+/g, " ").trim();
}

/**
 * Chuẩn hóa tên sản phẩm: chỉ lấy phần tiêu đề chính (bỏ mô tả kỹ thuật dài nhiều dòng bên dưới).
 */
function extractShortProductTitle(lines: TextLine[]): string {
  if (lines.length === 0) return "";
  const titleParts: string[] = [];

  // Lấy fontSize lớn nhất hoặc font đậm ở dòng đầu tiên làm chuẩn tiêu đề
  const firstFont = (lines[0].items[0]?.fontFamily || "").toLowerCase();
  const firstSize = lines[0].items[0]?.fontSize || 0;
  const firstLooksBold =
    firstFont.includes("bold") ||
    firstFont.includes("semibold") ||
    firstFont.includes("black") ||
    firstFont.includes("700") ||
    firstFont.includes("600");

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const txt = ln.text.trim();
    if (!txt) continue;

    // Dừng ngay khi gặp dấu bullet hoặc mô tả thông số kỹ thuật
    if (
      i > 0 &&
      (/^[•●▪\-+*+]/.test(txt) ||
        /^(Độ phân giải|Kết nối|Loại:|Chất liệu|Chống nước|Hỗ trợ|Điều khiển|Có POE|CAT5e|CAT6|16 cổng|8 cổng|4 cổng|Kích thước)/i.test(
          txt
        ))
    ) {
      break;
    }

    if (i === 0) {
      titleParts.push(txt);
      continue;
    }

    const curFont = (ln.items[0]?.fontFamily || "").toLowerCase();
    const curSize = ln.items[0]?.fontSize || 0;
    const curLooksBold =
      curFont.includes("bold") ||
      curFont.includes("semibold") ||
      curFont.includes("black") ||
      curFont.includes("700") ||
      curFont.includes("600");

    // Nếu dòng 1 in đậm thì chỉ lấy các dòng tiếp theo cũng in đậm (tên SP xuống dòng 2)
    if (firstLooksBold && !curLooksBold) break;
    if (firstSize > 0 && curSize > 0 && curSize < firstSize - 0.6) break;

    titleParts.push(txt);
    if (titleParts.length >= 3) break;
  }

  return titleParts.join(" ").replace(/\s+/g, " ").trim();
}

function guessWarrantyMonths(sku: string, name: string): number {
  const txt = `${sku} ${name}`.toLowerCase();
  if (txt.includes("cảm biến") || txt.includes("sensor")) return 24;
  return 12;
}

/**
 * Parser tọa độ chuyên biệt cho mẫu PDF "IOHOME VIỆT NAM — BẢNG BÁO GIÁ THIẾT BỊ & LẮP ĐẶT"
 * (hỗ trợ cả PO 1 trang lẫn nhiều trang).
 */
export async function parseIohomePoPdf(
  pdfBytes: Uint8Array
): Promise<ParsedPoResult> {
  const { items: pages } = await extractTextItems(pdfBytes);
  const warnings: string[] = [];

  if (!pages || pages.length === 0) {
    throw new Error("File PDF không có nội dung hoặc bị lỗi định dạng.");
  }

  const pageLines = pages.map((p) => groupItemsByLine(p));
  const fullText = pageLines
    .map((lines) => lines.map((l) => l.text).join("\n"))
    .join("\n");

  if (fullText.trim().length < 20) {
    throw new Error(
      "File PDF này là dạng ảnh scan (không có lớp chữ). Hiện tính năng đọc miễn phí hỗ trợ file PDF xuất trực tiếp từ phần mềm/báo giá."
    );
  }

  // Phát hiện & chặn nhầm loại chứng từ (VD: PHIẾU GIAO HÀNG không có Đơn giá / Thành tiền)
  const isDeliveryNote =
    /\bPHIẾU\s+GIAO\s+HÀNG\b/i.test(fullText) ||
    /Số\s*phiếu\s*[:\-]?\s*PGH[-_]/i.test(fullText);
  const hasPriceColumns =
    /Đơn\s*giá/i.test(fullText) && /Thành\s*tiền/i.test(fullText);

  if (isDeliveryNote && !hasPriceColumns) {
    const mPgh = fullText.match(/Số\s*phiếu\s*[:\-]?\s*([A-Z0-9\-_]+)/i);
    const mRefPo = fullText.match(/Theo\s*báo\s*giá\s*số\s*[:\-]?\s*([A-Z0-9\-_]+)/i);
    const pghLabel = mPgh ? ` (${mPgh[1].toUpperCase()})` : "";
    const refLabel = mRefPo
      ? ` — tham chiếu báo giá ${mRefPo[1].toUpperCase()}`
      : "";
    throw new Error(
      `File này là PHIẾU GIAO HÀNG${pghLabel}${refLabel}, KHÔNG có cột Đơn giá / Thành tiền nên hệ thống đã chặn không nhập để tránh ghi đè mất giá trị đơn PO cũ. Vui lòng chọn đúng file BẢNG BÁO GIÁ / PO!`
    );
  }

  // =========================================================================
  // 1. BÓC THÔNG TIN HEADER (TRANG 1)
  // =========================================================================
  const p1Lines = pageLines[0] || [];
  let orderCode = "";
  let poDate: string | null = null;
  let customerName = "";
  let phone = "";
  let addressDetail = "";
  let paymentNote = "";

  // Tìm ranh giới Y của bảng sản phẩm trên trang 1 để không đọc nhầm địa chỉ vào bảng
  const headerRowLine = p1Lines.find(
    (ln) =>
      /\bSTT\b/i.test(ln.text) &&
      /(Đơn giá|Thành tiền|Tên sản phẩm)/i.test(ln.text)
  );
  const tableHeaderY = headerRowLine ? headerRowLine.y : 0;

  // Tìm tọa độ X của cột phải ("Số điện thoại:" / "Hình thức:") để tách sạch 2 cột thông tin khách hàng
  let rightInfoColX = 330;
  for (const ln of p1Lines) {
    if (ln.y <= tableHeaderY) continue;
    const phoneLabel = ln.items.find((it) =>
      /Số điện thoại|Hình thức/i.test(it.str)
    );
    if (phoneLabel) {
      rightInfoColX = Math.min(rightInfoColX, phoneLabel.x - 6);
    }
  }

  // Bóc các trường header
  const addressParts: string[] = [];
  const paymentParts: string[] = [];
  let collectingAddress = false;
  let collectingPayment = false;

  for (const ln of p1Lines) {
    if (tableHeaderY > 0 && ln.y <= tableHeaderY + 2) {
      collectingAddress = false;
      collectingPayment = false;
      continue;
    }

    const txt = ln.text;

    if (!orderCode) {
      const mPo = txt.match(/Số\s*PO\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-_/.]{2,})/i);
      if (mPo) orderCode = mPo[1].trim().toUpperCase();
    }
    if (!poDate) {
      const mDate = txt.match(/Ngày\s*lập\s*[:\-]?\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4})/i);
      if (mDate) poDate = parseVnDateToIso(mDate[1]);
    }

    // Tách cột trái / phải cho khu vực thông tin khách hàng
    const leftItems = ln.items.filter((it) => it.x < rightInfoColX);
    const rightItems = ln.items.filter((it) => it.x >= rightInfoColX);
    const leftText = joinItemsText(leftItems);
    const rightText = joinItemsText(rightItems);

    if (/Khách hàng\s*\/?\s*Dự án\s*:/i.test(leftText)) {
      collectingAddress = false;
      const val = leftText.replace(/^.*Khách hàng\s*\/?\s*Dự án\s*:\s*/i, "").trim();
      if (val) customerName = val;
    } else if (/Địa chỉ công trình\s*:/i.test(leftText)) {
      collectingAddress = true;
      const val = leftText.replace(/^.*Địa chỉ công trình\s*:\s*/i, "").trim();
      if (val) addressParts.push(val);
    } else if (collectingAddress && leftText) {
      // Dòng địa chỉ xuống dòng (ví dụ "TP.HCM")
      if (!/^(BẢNG BÁO GIÁ|Báo giá có hiệu lực|IOHOME|Hotline|Website)/i.test(leftText)) {
        addressParts.push(leftText);
      }
    }

    if (/Số điện thoại\s*:/i.test(rightText)) {
      collectingPayment = false;
      const val = rightText.replace(/^.*Số điện thoại\s*:\s*/i, "").trim();
      const digits = normalizePhone(val);
      if (digits.length >= 9) phone = digits;
    } else if (/Hình thức\s*:/i.test(rightText)) {
      collectingPayment = true;
      const val = rightText.replace(/^.*Hình thức\s*:\s*/i, "").trim();
      if (val) paymentParts.push(val);
    } else if (collectingPayment && rightText) {
      if (!/^(Số PO|Ngày lập|Tiền tệ|Trạng thái)/i.test(rightText)) {
        paymentParts.push(rightText);
      }
    }
  }

  addressDetail = addressParts
    .join(" ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  paymentNote = paymentParts.join(" ").replace(/\s+/g, " ").trim();

  // Fallback regex toàn văn nếu layout hơi lệch cột (nhưng bỏ qua cụm "Theo báo giá số: PO-...")
  if (!orderCode) {
    const cleanedForPo = fullText.replace(/Theo\s*báo\s*giá\s*số\s*[:\-]?\s*PO[-_A-Z0-9]+/gi, "");
    const m = cleanedForPo.match(/\b(PO[-_][A-Z0-9\-_]{3,})\b/i);
    if (m) orderCode = m[1].toUpperCase();
  }
  if (!customerName) {
    const m = fullText.match(
      /Khách hàng\s*\/?\s*Dự án\s*:\s*([^\n]+?)(?=\s+Số điện thoại|$)/i
    );
    if (m) customerName = m[1].trim();
  }
  if (!phone) {
    const m = fullText.match(/Số điện thoại\s*:\s*([0-9\s.+()-]{9,18})/i);
    if (m) {
      const norm = normalizePhone(m[1]);
      if (norm.length >= 9) phone = norm;
    }
  }

  // =========================================================================
  // 2. BÓC BẢNG SẢN PHẨM THEO TỌA ĐỘ CỘT (HỖ TRỢ NHIỀU TRANG)
  // =========================================================================
  const parsedItems: ParsedPoItem[] = [];

  // Xác định ranh giới X của từng cột từ dòng header
  interface ColBounds {
    sttMaxX: number;
    skuMaxX: number;
    nameMinX: number;
    nameMaxX: number;
    unitMaxX: number;
    qtyMaxX: number;
    priceMaxX: number;
  }

  let detectedCols: ColBounds | null = null;
  if (headerRowLine) {
    const findX = (re: RegExp) =>
      headerRowLine.items.find((it) => re.test(it.str))?.x ?? null;

    const xStt = findX(/^STT$/i);
    const xMa = findX(/^Mã/i);
    const xHinh = findX(/^Hình/i);
    const xTen = findX(/^Tên/i);
    const xDvt = findX(/^ĐVT$/i);
    const xSl = findX(/^SL$/i);
    const xGia = findX(/^Đơn/i);
    const xThanh = findX(/^Thành/i);

    if (xTen !== null && xDvt !== null && xSl !== null && xGia !== null && xThanh !== null) {
      detectedCols = {
        sttMaxX: xMa !== null ? xMa - 4 : (xStt ?? 30) + 25,
        skuMaxX: xHinh !== null ? xHinh - 4 : xTen - 8,
        nameMinX: xTen - 6,
        nameMaxX: xDvt - 6,
        unitMaxX: xSl - 4,
        qtyMaxX: xGia - 6,
        priceMaxX: xThanh - 6,
      };
    }
  }

  if (detectedCols) {
    const cols = detectedCols;
    for (let pageIdx = 0; pageIdx < pageLines.length; pageIdx++) {
      const lines = pageLines[pageIdx];
      let inTable = pageIdx > 0; // Trang 2+ có thể tiếp nối bảng ngay từ đầu

      // Tìm vị trí bắt đầu & kết thúc bảng trên trang này
      const tableItems: StructuredTextItem[] = [];
      for (const ln of lines) {
        if (
          /\bSTT\b/i.test(ln.text) &&
          /(Đơn giá|Thành tiền|Tên sản phẩm)/i.test(ln.text)
        ) {
          inTable = true;
          continue;
        }
        if (
          inTable &&
          /(ĐIỀU KHOẢN|Tổng tiền hàng|TỔNG CỘNG THANH TOÁN|Bằng chữ:|XÁC NHẬN CỦA KHÁCH HÀNG)/i.test(
            ln.text
          )
        ) {
          inTable = false;
          break;
        }
        if (inTable) {
          tableItems.push(...ln.items);
        }
      }

      if (tableItems.length === 0) continue;

      // Tìm các mốc dòng dựa vào cột STT (số nguyên 1, 2, 3...)
      const sttMarkers = tableItems
        .filter(
          (it) =>
            it.x < cols.sttMaxX &&
            /^\d{1,3}$/.test(it.str.trim()) &&
            Number(it.str.trim()) > 0
        )
        .sort((a, b) => b.y - a.y);

      if (sttMarkers.length === 0) continue;

      // Với mỗi dòng STT, tính dải Y thuộc dòng đó
      // Lưu ý: Trong mẫu PDF IOHOME, STT / Mã SP / ĐVT / SL / Đơn giá / Thành tiền được căn giữa theo chiều dọc (vertical-align: middle)
      // nên phần mô tả tên SP nằm ở CẢ PHÍA TRÊN lẫn PHÍA DƯỚI tọa độ Y của STT!
      // Vì vậy ranh giới giữa dòng i và dòng i+1 phải cắt theo ranh giới thực của khối Tên SP hoặc điểm giữa an toàn.
      const nameItemsAll = tableItems.filter(
        (it) => it.x >= cols.nameMinX && it.x < cols.nameMaxX
      );
      const nameLinesAll = groupItemsByLine(nameItemsAll, 3.2);
      const maxNameFs = nameLinesAll.reduce(
        (mx, ln) => Math.max(mx, ln.items[0]?.fontSize || 0),
        0
      );

      // Xác định các dòng bắt đầu tên sản phẩm (fontSize lớn như tiêu đề 8.4pt, chuyển từ mô tả 7.5pt hoặc cách dòng lớn)
      const isTitleLine = (ln: TextLine) =>
        maxNameFs > 0 && (ln.items[0]?.fontSize || 0) >= maxNameFs - 0.35;

      const titleBlockStarts: number[] = [];
      for (let idx = 0; idx < nameLinesAll.length; idx++) {
        const ln = nameLinesAll[idx];
        if (!isTitleLine(ln)) continue;
        if (idx === 0) {
          titleBlockStarts.push(ln.y);
          continue;
        }
        const prevLn = nameLinesAll[idx - 1];
        const verticalGap = prevLn.y - ln.y;
        if (!isTitleLine(prevLn) || verticalGap > 13.5) {
          titleBlockStarts.push(ln.y);
        }
      }

      const rowTops: number[] = [];
      for (let i = 0; i < sttMarkers.length; i++) {
        if (i === 0) {
          rowTops.push(Infinity);
          continue;
        }
        const markerY = sttMarkers[i].y;
        const prevMarkerY = sttMarkers[i - 1].y;

        // Ưu tiên mốc bắt đầu khối tiêu đề khớp số thứ tự dòng (nếu tìm đủ đúng số dòng STT)
        if (
          titleBlockStarts.length === sttMarkers.length &&
          titleBlockStarts[i] < prevMarkerY &&
          titleBlockStarts[i] >= markerY - 12
        ) {
          rowTops.push(titleBlockStarts[i] + 4);
          continue;
        }

        // Tìm mốc bắt đầu khối tiêu đề nằm giữa prevMarkerY và markerY
        const blockStart = titleBlockStarts.find(
          (y) => y < prevMarkerY - 4 && y >= markerY - 12
        );
        if (blockStart !== undefined) {
          rowTops.push(blockStart + 4);
        } else {
          rowTops.push((prevMarkerY + markerY) / 2);
        }
      }

      for (let i = 0; i < sttMarkers.length; i++) {
        const upperY = rowTops[i];
        const lowerY = i + 1 < rowTops.length ? rowTops[i + 1] : -Infinity;

        const rowSlice = tableItems.filter(
          (it) => it.y <= upperY && it.y > lowerY
        );

        const skuText = joinItemsText(
          rowSlice.filter((it) => it.x >= cols.sttMaxX && it.x < cols.skuMaxX)
        );
        const nameLines = groupItemsByLine(
          rowSlice.filter((it) => it.x >= cols.nameMinX && it.x < cols.nameMaxX),
          3.2
        );
        const shortName = extractShortProductTitle(nameLines);

        const unitText = joinItemsText(
          rowSlice.filter((it) => it.x >= cols.nameMaxX && it.x < cols.unitMaxX)
        );
        const qtyText = joinItemsText(
          rowSlice.filter((it) => it.x >= cols.unitMaxX && it.x < cols.qtyMaxX)
        );
        const priceText = joinItemsText(
          rowSlice.filter((it) => it.x >= cols.qtyMaxX && it.x < cols.priceMaxX)
        );
        const totalText = joinItemsText(
          rowSlice.filter((it) => it.x >= cols.priceMaxX)
        );

        const qty = Math.max(1, parseVndNumber(qtyText) || 1);
        let unitPrice = parseVndNumber(priceText);
        const lineTotal = parseVndNumber(totalText);

        if (unitPrice === 0 && lineTotal > 0) {
          unitPrice = Math.round(lineTotal / qty);
        }

        const displayName = skuText
          ? shortName
            ? `[${skuText}] ${shortName}`
            : skuText
          : shortName;

        if (!displayName) continue;

        parsedItems.push({
          sku: skuText,
          product_name: displayName,
          unit: unitText || "Cái",
          quantity: qty,
          unit_price: unitPrice,
          line_total: lineTotal || unitPrice * qty,
          warranty_months: guessWarrantyMonths(skuText, shortName),
        });
      }
    }
  }

  // Fallback nếu bảng không có header chuẩn
  if (parsedItems.length === 0) {
    warnings.push(
      "Không nhận diện được bảng cột chuẩn IOHOME, hệ thống thử quét dự phòng theo dòng."
    );
    const fallbackRegex =
      /^(\d{1,2})\s+([A-Z0-9._-]{3,})\s+(.+?)\s+(Cái|Bộ|Thùng|Cuộn|Mét|Hộp|Chiếc)\s+(\d+)\s+([\d.,]+)\s+([\d.,]+)$/i;
    for (const line of fullText.split("\n")) {
      const m = line.trim().match(fallbackRegex);
      if (!m) continue;
      const sku = m[2].trim();
      const title = m[3].trim();
      const unit = m[4].trim();
      const qty = Math.max(1, Number(m[5]) || 1);
      const unitPrice = parseVndNumber(m[6]);
      const lineTotal = parseVndNumber(m[7]) || unitPrice * qty;
      parsedItems.push({
        sku,
        product_name: `[${sku}] ${title}`,
        unit,
        quantity: qty,
        unit_price: unitPrice,
        line_total: lineTotal,
        warranty_months: guessWarrantyMonths(sku, title),
      });
    }
  }

  // Tuyệt đối không trả dữ liệu rỗng để tránh người dùng vô tình ghi đè trắng đơn hàng cũ
  if (parsedItems.length === 0) {
    throw new Error(
      "File PDF không đúng định dạng Bảng Báo Giá / PO của IOHOME hoặc không đọc được dòng sản phẩm hợp lệ nào (0 sản phẩm). Hệ thống đã dừng lại, không thay đổi dữ liệu trong DB."
    );
  }

  // =========================================================================
  // 3. BÓC PHÍ LẮP ĐẶT, THUẾ VAT & TỔNG CỘNG THANH TOÁN
  // =========================================================================
  let installFee = 0;
  let vatLabel: string | null = null;
  let vatAmount = 0;
  let declaredTotal: number | null = null;

  const mInstall = fullText.match(
    /Phí lắp đặt\s*&?\s*cấu hình\s*[:\-]?\s*([\d.,]+)\s*đ?/i
  );
  if (mInstall) {
    installFee = parseVndNumber(mInstall[1]);
  }

  const mVat = fullText.match(
    /(Thuế\s*GTGT\s*\([^)]+\)|Thuế\s*GTGT|VAT[^:]*)\s*:\s*([^\n]+)/i
  );
  if (mVat) {
    const rawVatVal = mVat[2].trim();
    if (!/không áp dụng/i.test(rawVatVal)) {
      const num = parseVndNumber(rawVatVal);
      if (num > 0) {
        vatLabel = mVat[1].trim();
        vatAmount = num;
      }
    }
  }

  const mTotal = fullText.match(
    /TỔNG CỘNG THANH TOÁN\s*:\s*([\d.,]+)\s*đ?/i
  );
  if (mTotal) {
    declaredTotal = parseVndNumber(mTotal[1]);
  }

  const subtotal = parsedItems.reduce(
    (s, it) => s + it.unit_price * it.quantity,
    0
  );
  const computedTotal = subtotal + installFee + vatAmount;
  const totalMatches =
    declaredTotal === null ? true : Math.abs(declaredTotal - computedTotal) <= 1000;

  if (!totalMatches && declaredTotal !== null) {
    warnings.push(
      `Tổng tính từ các dòng (${formatVnd(computedTotal)}) lệch với Tổng cộng trên PDF (${formatVnd(declaredTotal)}). Vui lòng kiểm tra lại đơn giá/số lượng trước khi lưu.`
    );
  }
  if (!phone) {
    warnings.push(
      "File PDF chưa có Số điện thoại khách hàng — bồ có thể nhập bổ sung trước hoặc sau khi lưu (cần có SĐT để khách tra cứu theo Mã PO)."
    );
  }

  return {
    order_code: orderCode,
    po_date: poDate,
    customer_name: customerName,
    phone,
    address_detail: addressDetail,
    payment_note: paymentNote,
    items: parsedItems,
    subtotal,
    install_fee: installFee,
    vat_label: vatLabel,
    vat_amount: vatAmount,
    declared_total: declaredTotal,
    computed_total: computedTotal,
    total_matches: totalMatches,
    warnings,
    raw_preview: fullText.slice(0, 1200),
  };
}

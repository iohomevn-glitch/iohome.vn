"use client";

import React, { useEffect, useState } from "react";
import { formatNumberInputVN, parseNumberVN } from "@/lib/format";

interface VnNumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: number | string | null | undefined;
  onValueChange: (numericString: string, numericValue: number) => void;
  allowDecimal?: boolean;
  /** Cho phép hiển thị trống khi giá trị là 0 (hữu ích cho ô đơn giá tùy chọn / giảm giá) */
  emptyWhenZero?: boolean;
}

/**
 * Ô nhập số theo chuẩn Việt Nam:
 * - Tự động chèn dấu chấm (.) cho hàng ngàn (VD: 1.000.000, 2.590.000)
 * - Dùng dấu phẩy (,) cho số lẻ khi allowDecimal=true (VD: 1.250,5)
 * - Trả về chuỗi số chuẩn JS ("2590000" hoặc "1250.5") để giữ nguyên tương thích mọi API.
 */
export function VnNumberInput({
  value,
  onValueChange,
  allowDecimal = false,
  emptyWhenZero = false,
  ...rest
}: VnNumberInputProps) {
  const formatExternal = (v: number | string | null | undefined) => {
    if (v === null || v === undefined || v === "") return "";
    if (emptyWhenZero && Number(v) === 0 && String(v).trim() === "0") return "";
    return formatNumberInputVN(v, allowDecimal);
  };

  const [display, setDisplay] = useState<string>(() => formatExternal(value));

  useEffect(() => {
    const nextFormatted = formatExternal(value);
    // Nếu đang gõ dở dấu phẩy cuối (vd "1.250,") mà số vẫn khớp thì giữ nguyên display
    if (
      allowDecimal &&
      display.endsWith(",") &&
      parseNumberVN(display) === parseNumberVN(nextFormatted)
    ) {
      return;
    }
    if (nextFormatted !== display) {
      setDisplay(nextFormatted);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, allowDecimal, emptyWhenZero]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    if (!raw.trim()) {
      setDisplay("");
      onValueChange("", 0);
      return;
    }

    if (!allowDecimal) {
      const digits = raw.replace(/[^\d]/g, "");
      if (!digits) {
        setDisplay("");
        onValueChange("", 0);
        return;
      }
      const cleanInt = digits.replace(/^0+(?=\d)/, "");
      const formatted = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      setDisplay(formatted);
      onValueChange(cleanInt, Number(cleanInt));
      return;
    }

    // Chế độ có số lẻ dùng dấu phẩy (,)
    const cleaned = raw.replace(/[^\d,]/g, "");
    const commaIdx = cleaned.indexOf(",");
    let intPart = cleaned;
    let decPart: string | null = null;
    if (commaIdx !== -1) {
      intPart = cleaned.slice(0, commaIdx);
      decPart = cleaned.slice(commaIdx + 1).replace(/,/g, "");
    }
    const cleanInt = intPart.replace(/^0+(?=\d)/, "") || (decPart !== null ? "0" : "");
    const formattedInt = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const nextDisplay = decPart !== null ? `${formattedInt},${decPart}` : formattedInt;
    setDisplay(nextDisplay);

    const stdStr =
      decPart !== null && decPart.length > 0
        ? `${cleanInt}.${decPart}`
        : cleanInt;
    onValueChange(stdStr, stdStr ? Number(stdStr) : 0);
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? "decimal" : "numeric"}
      value={display}
      onChange={handleChange}
    />
  );
}

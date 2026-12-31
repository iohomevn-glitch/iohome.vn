"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  Hammer,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import type {
  ComponentRole,
  InventoryBatch,
  InventoryStockSku,
  InventoryUidItem,
  SkuBomLine,
  UidSkuCatalogItem,
} from "@/types/database";
import { formatNumberVN, formatVnd } from "@/lib/format";
import { VnNumberInput } from "@/components/shared/VnNumberInput";
import { QrUidScanner } from "@/components/shared/QrUidScanner";

const ROLE_OPTIONS: { value: ComponentRole | ""; label: string }[] = [
  { value: "", label: "— Vai trò —" },
  { value: "mainboard", label: "Mainboard" },
  { value: "lens", label: "Ống kính" },
  { value: "shell", label: "Vỏ camera" },
  { value: "poe", label: "Module PoE" },
  { value: "cable", label: "Cáp / Đuôi mạng" },
  { value: "power", label: "Nguồn" },
  { value: "box", label: "Hộp / Tem" },
  { value: "other", label: "Khác" },
];

export function CameraBomAssemblyTab({
  catalogItems,
  stockSkus,
  onCatalogUpdated,
  onAssemblyCompleted,
}: {
  catalogItems: UidSkuCatalogItem[];
  stockSkus: InventoryStockSku[];
  onCatalogUpdated: (updated: UidSkuCatalogItem[]) => void;
  onAssemblyCompleted: (payload: {
    batch?: InventoryBatch;
    uids?: InventoryUidItem[];
  }) => void;
}) {
  const router = useRouter();
  const [subMode, setSubMode] = useState<"assemble" | "bom">("assemble");
  const [notice, setNotice] = useState<{
    ok: boolean;
    text: string;
    details?: string[];
  } | null>(null);

  const stockByCode = useMemo(
    () => new Map(stockSkus.map((s) => [s.sku_code.toUpperCase(), s])),
    [stockSkus]
  );

  // Ưu tiên hiển thị linh kiện lắp ráp trước, rồi tới phụ kiện khác
  const sortedStockSkus = useMemo(() => {
    return [...stockSkus].sort((a, b) => {
      const aComp = a.item_category === "component" ? 0 : 1;
      const bComp = b.item_category === "component" ? 0 : 1;
      if (aComp !== bComp) return aComp - bComp;
      return a.item_name.localeCompare(b.item_name);
    });
  }, [stockSkus]);

  // === STATE A: CÀI ĐẶT BOM CHUẨN THEO SKU CAMERA ===
  const [bomTargetSku, setBomTargetSku] = useState<string>(
    catalogItems[0]?.serial_sku || ""
  );
  const [bomDraftLines, setBomDraftLines] = useState<SkuBomLine[]>(() => {
    const first = catalogItems[0];
    return Array.isArray(first?.bom_items_json) && first.bom_items_json.length > 0
      ? first.bom_items_json.map((l) => ({ ...l }))
      : [];
  });
  const [savingBom, setSavingBom] = useState(false);
  const [importingBom, setImportingBom] = useState(false);
  const bomExcelRef = useRef<HTMLInputElement>(null);

  // === STATE B: LỆNH LẮP RÁP CAMERA ===
  const [asmSku, setAsmSku] = useState<string>(
    catalogItems[0]?.serial_sku || ""
  );
  const [asmBomLines, setAsmBomLines] = useState<SkuBomLine[]>(() => {
    const first = catalogItems[0];
    return Array.isArray(first?.bom_items_json) && first.bom_items_json.length > 0
      ? first.bom_items_json.map((l) => ({ ...l }))
      : [];
  });
  const [asmUidText, setAsmUidText] = useState("");
  const [asmLaborCost, setAsmLaborCost] = useState("");
  const [asmDate, setAsmDate] = useState("");
  const [asmNote, setAsmNote] = useState("");
  const [asmAllowLegacy, setAsmAllowLegacy] = useState(false);
  const [asmAllowInsufficient, setAsmAllowInsufficient] = useState(false);
  const [asmBusy, setAsmBusy] = useState(false);
  const asmUidExcelRef = useRef<HTMLInputElement>(null);

  function selectBomSku(sku: string) {
    setBomTargetSku(sku);
    const found = catalogItems.find((c) => c.serial_sku === sku);
    setBomDraftLines(
      Array.isArray(found?.bom_items_json)
        ? found.bom_items_json.map((l) => ({ ...l }))
        : []
    );
    setNotice(null);
  }

  function selectAssembleSku(sku: string) {
    setAsmSku(sku);
    const found = catalogItems.find((c) => c.serial_sku === sku);
    setAsmBomLines(
      Array.isArray(found?.bom_items_json)
        ? found.bom_items_json.map((l) => ({ ...l }))
        : []
    );
    setAsmAllowInsufficient(false);
    setNotice(null);
  }

  // Tính dự toán lắp ráp trực tiếp
  const asmUidList = useMemo(
    () =>
      asmUidText
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [asmUidText]
  );

  const asmPreview = useMemo(() => {
    const count = Math.max(0, asmUidList.length);
    let partsCostPerUnit = 0;
    const rows = asmBomLines.map((line) => {
      const st = stockByCode.get(line.sku_code.toUpperCase());
      const onHand = st ? Number(st.quantity_on_hand || 0) : 0;
      const unitCost = st ? Number(st.avg_cost_price || 0) : 0;
      const req = Math.ceil(count * (Number(line.qty_per_unit) || 0));
      const short = count > 0 ? Math.max(0, req - onHand) : 0;
      partsCostPerUnit += (Number(line.qty_per_unit) || 0) * unitCost;
      return {
        line,
        stock: st || null,
        onHand,
        unitCost,
        required: req,
        shortfall: short,
      };
    });
    const labor = Math.max(0, Math.round(Number(asmLaborCost) || 0));
    const unitCostTotal = Math.round(partsCostPerUnit + labor);
    const totalBatchCost = unitCostTotal * count;
    const hasShortage = rows.some((r) => r.shortfall > 0 || (count > 0 && !r.stock));
    return {
      count,
      rows,
      partsCostPerUnit: Math.round(partsCostPerUnit),
      labor,
      unitCostTotal,
      totalBatchCost,
      hasShortage,
    };
  }, [asmUidList, asmBomLines, stockByCode, asmLaborCost]);

  const bomEstimatedCost = useMemo(() => {
    return Math.round(
      bomDraftLines.reduce((sum, l) => {
        const st = stockByCode.get(l.sku_code.toUpperCase());
        return sum + (Number(l.qty_per_unit) || 0) * Number(st?.avg_cost_price || 0);
      }, 0)
    );
  }, [bomDraftLines, stockByCode]);

  async function handleSaveBom(e: React.FormEvent) {
    e.preventDefault();
    if (!bomTargetSku) return;
    setSavingBom(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/inventory/bom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serial_sku: bomTargetSku,
          bom_items: bomDraftLines,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu BOM thất bại.");
      if (data.item) {
        const next = catalogItems.map((c) =>
          c.serial_sku === bomTargetSku ? { ...c, ...data.item } : c
        );
        onCatalogUpdated(next);
        if (asmSku === bomTargetSku) {
          setAsmBomLines(
            Array.isArray(data.item.bom_items_json)
              ? data.item.bom_items_json.map((l: SkuBomLine) => ({ ...l }))
              : []
          );
        }
      }
      setNotice({ ok: true, text: data.message });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi lưu BOM.",
      });
    } finally {
      setSavingBom(false);
    }
  }

  async function handleDownloadBomTemplate() {
    const XLSX = await import("xlsx");
    const sampleRows = [
      {
        serial_sku: bomTargetSku || "020216011112Y01",
        sku_linh_kien: "MB-GK7205V200",
        ten_linh_kien: "Mainboard GK7205V200 + SC3336",
        so_luong: 1,
        vai_tro: "mainboard",
      },
      {
        serial_sku: bomTargetSku || "020216011112Y01",
        sku_linh_kien: "LENS-36MM-F16",
        ten_linh_kien: "Ống kính 3.6mm F1.6",
        so_luong: 1,
        vai_tro: "lens",
      },
      {
        serial_sku: bomTargetSku || "020216011112Y01",
        sku_linh_kien: "SHELL-Y01",
        ten_linh_kien: "Vỏ kim loại Y01 ngoài trời",
        so_luong: 1,
        vai_tro: "shell",
      },
      {
        serial_sku: bomTargetSku || "020216011112Y01",
        sku_linh_kien: "POE-48V",
        ten_linh_kien: "Module nguồn PoE 48V-12V",
        so_luong: 1,
        vai_tro: "poe",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "BOM_Camera");
    XLSX.writeFile(wb, "mau-import-bom-camera.xlsx");
  }

  async function handleImportBomExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingBom(true);
    setNotice(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      const pick = (r: Record<string, unknown>, ...keys: string[]) => {
        for (const k of keys) {
          if (r[k] !== undefined && String(r[k]).trim() !== "") {
            return String(r[k]).trim();
          }
          const found = Object.keys(r).find(
            (rk) => rk.trim().toLowerCase() === k.toLowerCase()
          );
          if (found && String(r[found]).trim() !== "") {
            return String(r[found]).trim();
          }
        }
        return "";
      };

      const payloadRows = rows.map((r) => ({
        serial_sku: pick(r, "serial_sku", "sku_camera", "ma_sku_tem"),
        sku_code: pick(r, "sku_code", "sku_linh_kien", "ma_linh_kien"),
        item_name: pick(r, "item_name", "ten_linh_kien", "ten"),
        qty_per_unit: Number(pick(r, "qty_per_unit", "so_luong", "qty")) || 1,
        component_role: pick(r, "component_role", "vai_tro", "role"),
      }));

      const res = await fetch("/api/admin/inventory/bom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "import_excel", rows: payloadRows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          ok: false,
          text: data.error || "Import BOM thất bại.",
          details: Array.isArray(data.errors) ? data.errors.slice(0, 8) : undefined,
        });
        return;
      }

      if (Array.isArray(data.items)) {
        const updMap = new Map(
          (data.items as UidSkuCatalogItem[]).map((c) => [c.serial_sku, c])
        );
        const next = catalogItems.map((c) =>
          updMap.has(c.serial_sku) ? { ...c, ...updMap.get(c.serial_sku)! } : c
        );
        onCatalogUpdated(next);
        if (updMap.has(bomTargetSku)) {
          const cur = updMap.get(bomTargetSku)!;
          setBomDraftLines(
            Array.isArray(cur.bom_items_json) ? cur.bom_items_json : []
          );
        }
      }
      setNotice({
        ok: true,
        text: data.message,
        details: Array.isArray(data.errors) ? data.errors.slice(0, 6) : undefined,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi đọc file Excel BOM.",
      });
    } finally {
      setImportingBom(false);
      if (bomExcelRef.current) bomExcelRef.current.value = "";
    }
  }

  async function handleReadAsmUidExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      const extracted: string[] = [];
      for (const r of rows) {
        const keys = Object.keys(r);
        const pref = keys.find((k) => /uid|serial|ma_tem|code/i.test(k.trim()));
        const val = String(r[pref || keys[0]] || "").trim();
        if (val) extracted.push(val);
      }
      if (extracted.length > 0) {
        setAsmUidText((prev) =>
          prev.trim()
            ? `${prev.trim()}\n${extracted.join("\n")}`
            : extracted.join("\n")
        );
        setNotice({
          ok: true,
          text: `Đã đọc ${extracted.length} mã UID/Serial thành phẩm từ "${file.name}".`,
        });
      }
    } finally {
      if (asmUidExcelRef.current) asmUidExcelRef.current.value = "";
    }
  }

  async function handleExecuteAssembly(e: React.FormEvent) {
    e.preventDefault();
    if (!asmSku || asmUidList.length === 0) return;
    setAsmBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/inventory/assemble", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serial_sku: asmSku,
          uids: asmUidList,
          bom_lines: asmBomLines,
          labor_cost_per_unit: asmLaborCost ? Number(asmLaborCost) : 0,
          assembled_date: asmDate || undefined,
          note: asmNote,
          allow_legacy: asmAllowLegacy,
          allow_insufficient_stock: asmAllowInsufficient,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          ok: false,
          text: data.error || "Lập lệnh lắp ráp thất bại.",
          details: Array.isArray(data.shortages)
            ? data.shortages
            : Array.isArray(data.errors)
            ? data.errors.slice(0, 8)
            : undefined,
        });
        return;
      }

      setAsmUidText("");
      setAsmNote("");
      setAsmAllowInsufficient(false);
      onAssemblyCompleted({
        batch: data.batch,
        uids: data.items,
      });
      setNotice({
        ok: true,
        text: data.message,
        details:
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors.slice(0, 6)
            : undefined,
      });
      router.refresh();
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi kết nối máy chủ.",
      });
    } finally {
      setAsmBusy(false);
    }
  }

  function renderBomLineEditor(
    lines: SkuBomLine[],
    setLines: React.Dispatch<React.SetStateAction<SkuBomLine[]>>,
    showStockCheck = false
  ) {
    return (
      <div className="space-y-2">
        {lines.map((line, idx) => {
          const st = stockByCode.get(line.sku_code.toUpperCase());
          const needed = showStockCheck
            ? Math.ceil(asmPreview.count * (Number(line.qty_per_unit) || 0))
            : 0;
          const isShort =
            showStockCheck &&
            asmPreview.count > 0 &&
            (!st || Number(st.quantity_on_hand || 0) < needed);

          return (
            <div
              key={`${line.sku_code}-${idx}`}
              className={`p-2.5 rounded-xl border space-y-2 ${
                isShort
                  ? "bg-red-50/70 border-red-200"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <select
                  value={
                    stockByCode.has(line.sku_code.toUpperCase())
                      ? line.sku_code.toUpperCase()
                      : ""
                  }
                  onChange={(e) => {
                    const code = e.target.value;
                    const found = stockByCode.get(code.toUpperCase());
                    if (!found) return;
                    setLines((prev) =>
                      prev.map((l, i) =>
                        i === idx
                          ? {
                              ...l,
                              sku_code: found.sku_code,
                              item_name: found.item_name,
                              component_role:
                                found.component_role || l.component_role || null,
                            }
                          : l
                      )
                    );
                  }}
                  className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="">-- Chọn linh kiện từ Kho --</option>
                  {sortedStockSkus.map((s) => (
                    <option key={s.id} value={s.sku_code}>
                      {s.item_category === "component" ? "[LK] " : "[PK] "}[
                      {s.sku_code}] {s.item_name} (Tồn:{" "}
                      {formatNumberVN(s.quantity_on_hand, 0)} •{" "}
                      {formatVnd(s.avg_cost_price)})
                    </option>
                  ))}
                </select>

                <select
                  value={line.component_role || ""}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l, i) =>
                        i === idx
                          ? {
                              ...l,
                              component_role:
                                (e.target.value as ComponentRole) || null,
                            }
                          : l
                      )
                    )
                  }
                  className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <div className="sm:col-span-2 flex items-center gap-1">
                  <span className="text-[11px] text-slate-500">SL/con:</span>
                  <VnNumberInput
                    allowDecimal
                    value={line.qty_per_unit}
                    onValueChange={(_, num) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx
                            ? { ...l, qty_per_unit: Math.max(0.01, num || 1) }
                            : l
                        )
                      )
                    }
                    className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-center"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                  <span className="text-[11px] font-bold text-slate-700">
                    {st
                      ? formatVnd(
                          (Number(line.qty_per_unit) || 0) *
                            Number(st.avg_cost_price || 0)
                        )
                      : "0₫"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1.5 text-red-500 hover:bg-red-100 rounded-lg"
                    title="Xóa linh kiện này"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showStockCheck && asmPreview.count > 0 && (
                <div className="text-[11px] flex flex-wrap items-center justify-between gap-1">
                  {st ? (
                    <span className={isShort ? "text-red-700 font-bold" : "text-emerald-700 font-semibold"}>
                      {isShort ? "⚠ Thiếu tồn: " : "✓ Đủ tồn: "}
                      Tồn kho {formatNumberVN(st.quantity_on_hand, 0)} {st.unit} • Cần{" "}
                      {formatNumberVN(needed, 0)} {st.unit}
                      {isShort
                        ? ` (thiếu ${formatNumberVN(needed - Number(st.quantity_on_hand), 0)} ${st.unit})`
                        : ""}
                    </span>
                  ) : (
                    <span className="text-red-700 font-bold">
                      ⚠ Mã [{line.sku_code || "chưa chọn"}] chưa có trong Kho linh kiện!
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() =>
            setLines((prev) => [
              ...prev,
              {
                sku_code: "",
                item_name: "",
                qty_per_unit: 1,
                component_role: null,
              },
            ])
          }
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm linh kiện vào BOM
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Thanh chuyển đổi Lắp ráp vs Định mức BOM */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-extrabold text-slate-900 text-base flex items-center gap-1.5">
            <Hammer className="w-4 h-4 text-brand-600" />
            Lắp ráp Camera từ Linh kiện rời (BOM)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Khai báo định mức linh kiện theo SKU Camera → Khi lắp ráp lô UID, hệ thống tự trừ kho linh kiện, tự tính Giá vốn thành phẩm &amp; tự gắn Mainboard/Ống kính/Vỏ lên từng máy!
          </p>
        </div>

        <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSubMode("assemble");
              setNotice(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
              subMode === "assemble"
                ? "bg-white text-brand-700 shadow-xs"
                : "text-slate-600"
            }`}
          >
            1. Lập Lệnh Lắp Ráp
          </button>
          <button
            type="button"
            onClick={() => {
              setSubMode("bom");
              setNotice(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
              subMode === "bom"
                ? "bg-white text-brand-700 shadow-xs"
                : "text-slate-600"
            }`}
          >
            2. Cài đặt BOM theo SKU
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
            notice.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <div className="font-bold">{notice.text}</div>
          {notice.details && notice.details.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              {notice.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {catalogItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Chưa có mã SKU Camera nào trong <b>Danh mục SKU Tem</b>. Hãy vào mục{" "}
          <b>Bảo hành UID → Danh mục SKU Tem</b> để tạo SKU trước.
        </div>
      ) : subMode === "bom" ? (
        /* === PHẦN 2: CÀI ĐẶT BOM CHUẨN THEO SKU === */
        <form
          onSubmit={handleSaveBom}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex-1">
              <label className="text-xs font-bold text-slate-600">
                Chọn mã SKU Camera để khai báo BOM chuẩn
              </label>
              <select
                value={bomTargetSku}
                onChange={(e) => selectBomSku(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
              >
                {catalogItems.map((c) => (
                  <option key={c.serial_sku} value={c.serial_sku}>
                    [{c.serial_sku}] {c.product_name}{" "}
                    {Array.isArray(c.bom_items_json) && c.bom_items_json.length > 0
                      ? `(${c.bom_items_json.length} linh kiện BOM)`
                      : "(Chưa có BOM)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5 sm:pt-5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadBomTemplate}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                Mẫu Excel BOM
              </button>
              <input
                ref={bomExcelRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleImportBomExcel}
              />
              <button
                type="button"
                disabled={importingBom}
                onClick={() => bomExcelRef.current?.click()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {importingBom ? "Đang Import..." : "Import Excel BOM"}
              </button>
            </div>
          </div>

          {stockSkus.length === 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Bạn chưa nhập linh kiện rời nào vào kho. Hãy sang tab{" "}
              <b>+ Nhập kho mới → Nhập Phụ kiện / Linh kiện</b> (chọn loại{" "}
              <b>Linh kiện lắp ráp</b>) để nhập Mainboard, Ống kính, Vỏ trước.
            </div>
          )}

          {renderBomLineEditor(bomDraftLines, setBomDraftLines, false)}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-600">
              Giá vốn linh kiện ước tính / 1 con Camera:{" "}
              <b className="text-sm font-black text-brand-700">
                {formatVnd(bomEstimatedCost)}
              </b>
            </div>
            <button
              type="submit"
              disabled={savingBom}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingBom ? "Đang lưu BOM..." : "Lưu định mức BOM chuẩn"}
            </button>
          </div>
        </form>
      ) : (
        /* === PHẦN 1: LẬP LỆNH LẮP RÁP CAMERA === */
        <form
          onSubmit={handleExecuteAssembly}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-600">
                Chọn dòng Camera cần lắp ráp (SKU Tem) *
              </label>
              <select
                value={asmSku}
                onChange={(e) => selectAssembleSku(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
              >
                {catalogItems.map((c) => (
                  <option key={c.serial_sku} value={c.serial_sku}>
                    [{c.serial_sku}] {c.product_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Ngày lắp ráp (bỏ trống = hôm nay)
              </label>
              <input
                type="date"
                value={asmDate}
                onChange={(e) => setAsmDate(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Linh kiện tiêu hao (có thể đổi nhanh Mainboard/Ống kính cho riêng đợt này) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-brand-600" />
                Linh kiện tiêu hao cho đợt lắp ráp này (đổi nhanh Mainboard/Ống kính nếu đợt này thay linh kiện)
              </span>
            </div>
            {renderBomLineEditor(asmBomLines, setAsmBomLines, true)}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600">
                Chi phí nhân công / phụ liệu chung (₫ / 1 con — tùy chọn)
              </label>
              <VnNumberInput
                value={asmLaborCost}
                emptyWhenZero
                onValueChange={(str) => setAsmLaborCost(str)}
                placeholder="VD: 15.000"
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-right"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Ghi chú lệnh lắp ráp
              </label>
              <input
                value={asmNote}
                onChange={(e) => setAsmNote(e.target.value)}
                placeholder="VD: Đợt ráp T12 dùng main GK7205V200..."
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Danh sách mã UID / Serial thành phẩm */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                Danh sách mã UID (Mask12) hoặc Serial gốc 18/21 ký tự thành phẩm ({asmPreview.count} con) *
              </label>
              <div className="flex flex-wrap gap-1.5">
                <input
                  ref={asmUidExcelRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleReadAsmUidExcel}
                />
                <button
                  type="button"
                  onClick={() => asmUidExcelRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Đọc từ Excel
                </button>
                <QrUidScanner
                  compact
                  buttonLabel="Quét camera"
                  onScan={(code) =>
                    setAsmUidText((prev) =>
                      prev.trim() ? `${prev.trim()}\n${code}` : code
                    )
                  }
                />
              </div>
            </div>
            <textarea
              rows={5}
              value={asmUidText}
              onChange={(e) => setAsmUidText(e.target.value)}
              placeholder={"Dán danh sách mã tem UID hoặc Serial gốc 18/21 ký tự của các con camera vừa ráp (mỗi dòng 1 mã)..."}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono uppercase"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={asmAllowLegacy}
                onChange={(e) => setAsmAllowLegacy(e.target.checked)}
                className="rounded border-slate-300"
              />
              Cho phép mã cũ chưa tạo Mask12
            </label>
          </div>

          {/* Tóm tắt giá vốn tự tính + Cảnh báo thiếu tồn */}
          <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-100 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[11px] text-slate-400">Số lượng thành phẩm</div>
                <div className="text-base font-black text-white">
                  {formatNumberVN(asmPreview.count, 0)} con Camera
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  Giá vốn tự tính / 1 con (LK + Công)
                </div>
                <div className="text-base font-black text-cyan-300">
                  {formatVnd(asmPreview.unitCostTotal)}
                  <span className="text-[10px] font-normal text-slate-400 ml-1">
                    ({formatVnd(asmPreview.partsCostPerUnit)} + {formatVnd(asmPreview.labor)})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Tổng giá trị lệnh lắp ráp</div>
                <div className="text-base font-black text-amber-300">
                  {formatVnd(asmPreview.totalBatchCost)}
                </div>
              </div>
            </div>

            {asmPreview.hasShortage && (
              <div className="p-2.5 rounded-xl bg-red-500/20 border border-red-400/40 text-xs text-red-100 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                  Đang có linh kiện thiếu tồn kho (xem dòng màu đỏ ở trên).
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] text-amber-200 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={asmAllowInsufficient}
                    onChange={(e) => setAsmAllowInsufficient(e.target.checked)}
                    className="rounded border-amber-300"
                  />
                  Admin xác nhận: Cho phép bỏ qua kiểm tra thiếu tồn (chưa kịp nhập phụ liệu nhỏ)
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                asmBusy ||
                asmPreview.count === 0 ||
                asmBomLines.length === 0 ||
                (asmPreview.hasShortage && !asmAllowInsufficient)
              }
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              {asmBusy
                ? "Đang trừ linh kiện & nhập kho thành phẩm..."
                : `Xác nhận lắp ráp ${asmPreview.count} con Camera`}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

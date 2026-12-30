"use client";

import React, { useMemo, useState } from "react";
import { Search, Trash2, X } from "lucide-react";
import type { Product } from "@/types/database";
import { formatVnd } from "@/lib/format";

export interface DraftOrderLine {
  id?: string;
  product_id: string;
  product_name: string;
  variant_name?: string;
  quantity: number;
  unit_price: string; // string để cho phép bỏ trống (= 0)
}

export type OrderPickerProduct = Pick<
  Product,
  "id" | "sku" | "name" | "base_price" | "sale_price"
>;

function stripAccents(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function ProductSearchBox({
  products,
  selectedId,
  onSelect,
}: {
  products: OrderPickerProduct[];
  selectedId: string;
  onSelect: (product: OrderPickerProduct | null) => void;
}) {
  const selected = useMemo(
    () => products.find((p) => p.id === selectedId) || null,
    [products, selectedId]
  );
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const matches = useMemo(() => {
    const q = stripAccents(query.trim());
    if (!q) return products.slice(0, 12);
    const tokens = q.split(/\s+/).filter(Boolean);
    return products
      .filter((p) => {
        const hay = stripAccents(`${p.sku} ${p.name}`);
        return tokens.every((tk) => hay.includes(tk));
      })
      .slice(0, 15);
  }, [products, query]);

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
        <input
          type="text"
          value={open ? query : selected ? `[${selected.sku}] ${selected.name}` : query}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onBlur={() => {
            // Chờ click option xong rồi mới đóng
            setTimeout(() => setOpen(false), 160);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder="Tìm SP trên web (hoặc để trống nhập tay)..."
          className={`w-full pl-8 pr-7 py-1.5 rounded-lg border text-xs bg-white outline-none focus:border-brand-500 ${
            selected
              ? "border-brand-300 text-brand-900 font-semibold"
              : "border-slate-200 text-slate-700"
          }`}
        />
        {(selected || query) && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery("");
              onSelect(null);
            }}
            className="absolute right-1.5 p-0.5 text-slate-400 hover:text-slate-700 rounded"
            title="Chuyển về nhập tay"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl max-h-52 overflow-y-auto divide-y divide-slate-100">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(null);
              setQuery("");
              setOpen(false);
            }}
            className="w-full text-left px-3 py-2 text-xs text-slate-500 hover:bg-slate-50 font-semibold"
          >
            -- Nhập tay (Phụ kiện / Hàng ngoài web) --
          </button>
          {matches.map((p) => {
            const price = Number(p.sale_price ?? p.base_price ?? 0);
            return (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(p);
                  setQuery("");
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-brand-50 flex items-center justify-between gap-2"
              >
                <span className="truncate text-slate-800">
                  <b className="font-mono text-brand-700">[{p.sku}]</b> {p.name}
                </span>
                {price > 0 && (
                  <span className="text-[11px] font-bold text-slate-500 shrink-0">
                    {formatVnd(price)}
                  </span>
                )}
              </button>
            );
          })}
          {matches.length === 0 && (
            <div className="px-3 py-2.5 text-xs text-slate-400 text-center">
              Không khớp SP trên web — gõ trực tiếp tên món ở ô bên cạnh.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function OrderLineRowsEditor({
  lines,
  products,
  onChange,
}: {
  lines: DraftOrderLine[];
  products: OrderPickerProduct[];
  onChange: React.Dispatch<React.SetStateAction<DraftOrderLine[]>>;
}) {
  return (
    <div className="space-y-2 max-h-72 overflow-y-auto pr-1 pb-24">
      {lines.map((line, idx) => (
        <div
          key={line.id || `line-${idx}`}
          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-5">
              <ProductSearchBox
                products={products}
                selectedId={line.product_id}
                onSelect={(prod) => {
                  onChange((prev) =>
                    prev.map((row, i) => {
                      if (i !== idx) return row;
                      if (!prod) return { ...row, product_id: "" };
                      const suggestedPrice = Number(
                        prod.sale_price ?? prod.base_price ?? 0
                      );
                      return {
                        ...row,
                        product_id: prod.id,
                        product_name: prod.name,
                        unit_price:
                          row.unit_price ||
                          (suggestedPrice > 0 ? String(suggestedPrice) : ""),
                      };
                    })
                  );
                }}
              />
            </div>

            <div className="sm:col-span-7 flex flex-wrap sm:flex-nowrap items-center gap-1.5">
              <input
                required
                value={line.product_name}
                onChange={(e) =>
                  onChange((prev) =>
                    prev.map((row, i) =>
                      i === idx ? { ...row, product_name: e.target.value } : row
                    )
                  )
                }
                placeholder="Tên SP / Phụ kiện *"
                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
              />
              <input
                required
                type="number"
                min={1}
                value={line.quantity}
                onChange={(e) =>
                  onChange((prev) =>
                    prev.map((row, i) =>
                      i === idx
                        ? { ...row, quantity: Number(e.target.value) || 1 }
                        : row
                    )
                  )
                }
                title="Số lượng"
                placeholder="SL"
                className="w-16 shrink-0 px-1.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-center font-bold"
              />
              <input
                type="number"
                min={0}
                value={line.unit_price}
                onChange={(e) =>
                  onChange((prev) =>
                    prev.map((row, i) =>
                      i === idx ? { ...row, unit_price: e.target.value } : row
                    )
                  )
                }
                title="Đơn giá (bỏ trống = 0đ)"
                placeholder="Đơn giá (0đ)"
                className="w-28 shrink-0 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              />
              <button
                type="button"
                disabled={lines.length <= 1}
                onClick={() =>
                  onChange((prev) => prev.filter((_, i) => i !== idx))
                }
                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-30 shrink-0"
                title="Xóa dòng này"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

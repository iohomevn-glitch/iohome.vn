import React from "react";
import Link from "next/link";
import { Bluetooth, Cpu, Truck, Wifi } from "lucide-react";
import type { Product } from "@/types/database";
import {
  calcDiscountPercent,
  formatVnd,
  getEffectivePrice,
} from "@/lib/format";
import { getConnectionBadgeInfo } from "@/lib/connection";

export function ProductCard({ product }: { product: Product }) {
  const images = Array.isArray(product.images_json) ? product.images_json : [];
  const thumb = images[0] || "/banner-smarthome-2030.svg";
  const effectivePrice = getEffectivePrice(
    Number(product.base_price),
    product.sale_price ? Number(product.sale_price) : null
  );
  const discountPct = calcDiscountPercent(
    Number(product.base_price),
    product.sale_price ? Number(product.sale_price) : null
  );

  const connBadge = getConnectionBadgeInfo(
    product.connection_type,
    product.requires_hub
  );

  return (
    <Link
      href={`/san-pham/${product.slug}`}
      className="group bg-white rounded-2xl border border-slate-200/80 shadow-card hover:shadow-md hover:border-brand-300 transition overflow-hidden flex flex-col"
    >
      <div className="relative aspect-square bg-slate-100 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumb}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
        />

        {/* Badges top-left */}
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          {discountPct > 0 && (
            <span className="px-2 py-0.5 rounded-lg bg-red-600 text-white text-[11px] font-bold shadow-sm">
              -{discountPct}%
            </span>
          )}
          {product.is_flash_sale && (
            <span className="px-2 py-0.5 rounded-lg bg-accent-500 text-white text-[10px] font-bold shadow-sm">
              FLASH SALE
            </span>
          )}
        </div>

        {/* Freeship badge bottom-left */}
        {product.is_freeship && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600/95 text-white text-[10px] font-semibold shadow-sm">
            <Truck className="w-3 h-3" />
            Freeship
          </span>
        )}
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1.5">
          {/* Hub / Wi-Fi / Bluetooth indicator */}
          <div className="flex items-center justify-between gap-1">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                connBadge.tone === "zigbee"
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : connBadge.tone === "bluetooth"
                  ? "bg-indigo-50 text-indigo-800 border border-indigo-200"
                  : connBadge.tone === "matter"
                  ? "bg-teal-50 text-teal-800 border border-teal-200"
                  : connBadge.tone === "apple"
                  ? "bg-slate-900 text-white border border-slate-800"
                  : connBadge.tone === "xiaomi"
                  ? "bg-orange-50 text-orange-800 border border-orange-200"
                  : connBadge.tone === "wifi"
                  ? "bg-sky-50 text-sky-700 border border-sky-200"
                  : "bg-slate-100 text-slate-700 border border-slate-200"
              }`}
            >
              {connBadge.tone === "zigbee" ? (
                <Cpu className="w-3 h-3 shrink-0" />
              ) : connBadge.tone === "bluetooth" ? (
                <Bluetooth className="w-3 h-3 shrink-0" />
              ) : (
                <Wifi className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">{connBadge.shortLabel}</span>
            </span>
            <span className="text-[10px] font-medium text-slate-400 truncate">
              {product.brand}
            </span>
          </div>

          <h3 className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug group-hover:text-brand-700 transition">
            {product.name}
          </h3>
        </div>

        <div className="pt-1">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-base font-extrabold text-red-600">
              {formatVnd(effectivePrice)}
            </span>
            {discountPct > 0 && (
              <span className="text-xs text-slate-400 line-through">
                {formatVnd(product.base_price)}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            BH điện tử {product.warranty_months} tháng • SKU: {product.sku}
          </div>
        </div>
      </div>
    </Link>
  );
}

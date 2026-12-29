import React from "react";
import type { Metadata } from "next";
import { Flame, Ticket } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import { getActiveVouchers, getPublicSettings } from "@/lib/data";
import type { Product } from "@/types/database";
import { FlashSaleCountdown } from "@/components/storefront/FlashSaleCountdown";
import { ProductCard } from "@/components/storefront/ProductCard";

export const metadata: Metadata = {
  title: "Khuyến mãi - Hot & Flash Sale Smarthome",
  description: "Săn Flash Sale thiết bị Tuya chính hãng và mã giảm giá 1 chạm tại IOHOME.VN.",
};

export const dynamic = "force-dynamic";

export default async function PromoPage() {
  const [settings, vouchers, saleProducts] = await Promise.all([
    getPublicSettings(),
    getActiveVouchers(false),
    (async (): Promise<Product[]> => {
      if (!isSupabaseConfigured()) return [];
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .or("is_flash_sale.eq.true,sale_price.not.is.null")
        .order("is_flash_sale", { ascending: false });
      return (data || []) as Product[];
    })(),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold">
            <Flame className="w-4 h-4 fill-amber-200" />
            CHƯƠNG TRÌNH ƯU ĐÃI ĐỘC QUYỀN
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Khuyến mãi - Hot & Flash Sale Tuya
          </h1>
          <p className="text-sm text-orange-100">
            Áp dụng thêm Voucher 1 chạm trực tiếp khi đặt hàng, không cần tạo tài
            khoản.
          </p>
        </div>
        <FlashSaleCountdown endAt={settings.flash_sale_end_at} />
      </div>

      {vouchers.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Ticket className="w-5 h-5 text-accent-600" />
            Kho Voucher đang áp dụng
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {vouchers.map((v) => (
              <div
                key={v.id}
                className="bg-white rounded-2xl border-2 border-dashed border-orange-300 p-4 flex items-center justify-between gap-3 shadow-card"
              >
                <div>
                  <div className="font-mono font-extrabold text-base text-accent-600">
                    {v.code}
                  </div>
                  <div className="text-sm font-semibold text-slate-800 mt-0.5">
                    {v.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Đơn tối thiểu{" "}
                    {new Intl.NumberFormat("vi-VN").format(v.min_order)}₫
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">
          Sản phẩm đang giảm giá sâu ({saleProducts.length})
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {saleProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bluetooth,
  Box,
  Check,
  CheckCircle2,
  Cpu,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Ticket,
  Truck,
  Wifi,
  X,
  ZoomIn,
} from "lucide-react";
import type {
  Product,
  ProductWithDetails,
  PublicSettings,
  Review,
  Voucher,
} from "@/types/database";
import { useCart } from "@/hooks/useCart";
import {
  calcDiscountPercent,
  extractYoutubeId,
  formatNumberVN,
  formatDateVN,
  formatVnd,
  getEffectivePrice,
} from "@/lib/format";
import { getConnectionBadgeInfo } from "@/lib/connection";
import { R2ImageUploader } from "@/components/shared/R2ImageUploader";
import { ProductCard } from "./ProductCard";

export function ProductDetailClient({
  product,
  reviews,
  vouchers,
  related,
  settings,
}: {
  product: ProductWithDetails;
  reviews: Review[];
  vouchers: Voucher[];
  related: Product[];
  settings: PublicSettings;
}) {
  const router = useRouter();
  const { addItemsBatch, selectedVoucherCode, setSelectedVoucherCode } = useCart();

  const variants = product.variants || [];
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    variants[0]?.id || null
  );
  const selectedVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) || null,
    [variants, selectedVariantId]
  );

  // Danh sách ảnh: ưu tiên ảnh của variant nếu có
  const gallery = useMemo(() => {
    const baseImgs = Array.isArray(product.images_json) ? product.images_json : [];
    const list: string[] = [];
    if (selectedVariant?.image_url) list.push(selectedVariant.image_url);
    baseImgs.forEach((img) => {
      if (img && !list.includes(img)) list.push(img);
    });
    if (list.length === 0) {
      list.push("/banner-smarthome-2030.svg");
    }
    return list;
  }, [product.images_json, selectedVariant]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  // Chọn sản phẩm Mua kèm Deal sốc
  const addons = (product.addons || []).filter((a) => a.addon_product);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>(
    addons.map((a) => a.id)
  );
  const [toast, setToast] = useState<string>("");

  // Review form state
  const [revName, setRevName] = useState("");
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState("");
  const [revImages, setRevImages] = useState<string[]>([]);
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revFeedback, setRevFeedback] = useState("");

  const activePrice = selectedVariant
    ? selectedVariant.price
    : getEffectivePrice(Number(product.base_price), product.sale_price);
  const activeOriginal = selectedVariant
    ? selectedVariant.original_price || selectedVariant.price
    : Number(product.base_price);
  const activeStock = selectedVariant ? selectedVariant.stock : 99;
  const activeWeight = selectedVariant
    ? selectedVariant.weight_gram
    : product.weight_gram;
  const discountPct = calcDiscountPercent(activeOriginal, activePrice);
  const savedAmount = Math.max(0, activeOriginal - activePrice);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 5;
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const youtubeId = extractYoutubeId(product.youtube_url);
  const specs = Array.isArray(product.specs_json) ? product.specs_json : [];

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  function buildMainCartPayload() {
    return {
      product_id: product.id,
      variant_id: selectedVariant?.id || null,
      slug: product.slug,
      product_name: product.name,
      variant_name: selectedVariant?.variant_name || null,
      image_url: gallery[0],
      unit_price: activePrice,
      original_price: activeOriginal,
      weight_gram: activeWeight,
      quantity,
      is_addon: false,
      is_freeship: product.is_freeship,
    };
  }

  function handleAddMainOnly(goCheckout = false) {
    if (activeStock <= 0) {
      showToast("Phân loại này tạm hết hàng, vui lòng chọn phân loại khác.");
      return;
    }
    addItemsBatch([buildMainCartPayload()]);
    if (goCheckout) {
      router.push("/dat-hang");
    } else {
      showToast("Đã thêm vào giỏ hàng!");
    }
  }

  function handleAddBundle() {
    if (activeStock <= 0) {
      showToast("Sản phẩm chính tạm hết hàng.");
      return;
    }
    const batch = [buildMainCartPayload()];
    for (const addon of addons) {
      if (!selectedAddonIds.includes(addon.id) || !addon.addon_product) continue;
      const ap = addon.addon_product;
      const apImgs = Array.isArray(ap.images_json) ? ap.images_json : [];
      batch.push({
        product_id: ap.id,
        variant_id: null,
        slug: ap.slug,
        product_name: ap.name,
        variant_name: "Mua kèm Deal sốc",
        image_url:
          apImgs[0] ||
          "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=600&q=80",
        unit_price: addon.addon_price,
        original_price: Number(ap.base_price),
        weight_gram: ap.weight_gram || 200,
        quantity: 1,
        is_addon: true,
        is_freeship: ap.is_freeship,
      });
    }
    addItemsBatch(batch);
    showToast(`Đã thêm trọn bộ (${batch.length} sản phẩm) vào giỏ hàng!`);
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setRevSubmitting(true);
    setRevFeedback("");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: product.id,
          customer_name: revName,
          rating: revRating,
          comment: revComment,
          images: revImages,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể gửi đánh giá.");
      setRevFeedback(data.message);
      setRevName("");
      setRevComment("");
      setRevImages([]);
      setRevRating(5);
    } catch (err) {
      setRevFeedback(
        err instanceof Error ? err.message : "Gửi đánh giá thất bại."
      );
    } finally {
      setRevSubmitting(false);
    }
  }

  const bundleTotal = useMemo(() => {
    let sum = activePrice * quantity;
    for (const a of addons) {
      if (selectedAddonIds.includes(a.id)) sum += a.addon_price;
    }
    return sum;
  }, [activePrice, quantity, addons, selectedAddonIds]);

  const currentImg = gallery[activeImageIdx] || gallery[0];
  const connInfo = getConnectionBadgeInfo(
    product.connection_type,
    product.requires_hub
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-24 lg:pb-10 space-y-6">
      {/* Toast feedback */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Breadcrumb */}
      <nav className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
        <Link href="/" className="hover:text-brand-600">
          Trang chủ
        </Link>
        <span>/</span>
        <Link href="/san-pham" className="hover:text-brand-600">
          Sản phẩm
        </Link>
        {product.category && (
          <>
            <span>/</span>
            <Link
              href={`/san-pham?danh-muc=${product.category.slug}`}
              className="hover:text-brand-600"
            >
              {product.category.name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-slate-800 font-medium line-clamp-1">
          {product.name}
        </span>
      </nav>

      {/* Main Product Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-card grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Left: Image Gallery with Zoom/Lightbox */}
        <div className="lg:col-span-5 space-y-3">
          <button
            type="button"
            onClick={() => setLightboxUrl(currentImg)}
            className="relative group w-full aspect-square rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 block"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentImg}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/60 text-white text-xs font-medium backdrop-blur">
              <ZoomIn className="w-3.5 h-3.5" />
              Phóng to
            </span>
          </button>

          {gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {gallery.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 shrink-0 transition ${
                    i === activeImageIdx
                      ? "border-brand-600 ring-2 ring-brand-100"
                      : "border-slate-200 opacity-75 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt={`Ảnh ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="lg:col-span-7 space-y-4">
          {/* Badges: Connection Hub / Brand / Freeship */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold ${
                  connInfo.tone === "zigbee"
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : connInfo.tone === "bluetooth"
                    ? "bg-indigo-100 text-indigo-900 border-indigo-300"
                    : connInfo.tone === "matter"
                    ? "bg-teal-100 text-teal-900 border-teal-300"
                    : connInfo.tone === "apple"
                    ? "bg-slate-900 text-white border-slate-800"
                    : connInfo.tone === "xiaomi"
                    ? "bg-orange-100 text-orange-900 border-orange-300"
                    : connInfo.tone === "wifi"
                    ? "bg-sky-100 text-sky-900 border-sky-300"
                    : "bg-slate-100 text-slate-800 border-slate-300"
                }`}
              >
                {connInfo.tone === "zigbee" ? (
                  <Cpu className="w-3.5 h-3.5" />
                ) : connInfo.tone === "bluetooth" ? (
                  <Bluetooth className="w-3.5 h-3.5" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                {connInfo.detailLabel}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                {product.brand}
              </span>
              {product.is_freeship && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                  <Truck className="w-3.5 h-3.5" />
                  Freeship
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{connInfo.detailHint}</p>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
            {product.name}
          </h1>

          {/* Rating + SKU + Stock */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 font-bold text-amber-500">
              <Star className="w-4 h-4 fill-amber-400" />
              {formatNumberVN(avgRating, 1)} ({reviews.length} đánh giá)
            </span>
            <span>•</span>
            <span>
              SKU:{" "}
              <b className="text-slate-800">
                {selectedVariant?.sku || product.sku}
              </b>
            </span>
            <span>•</span>
            <span>
              Tình trạng:{" "}
              {activeStock > 5 ? (
                <b className="text-emerald-600">Còn hàng ({activeStock})</b>
              ) : activeStock > 0 ? (
                <b className="text-amber-600">Sắp hết ({activeStock} SP)</b>
              ) : (
                <b className="text-red-600">Tạm hết hàng</b>
              )}
            </span>
            <span>•</span>
            <span>Cân nặng: {activeWeight}g</span>
          </div>

          {/* Price Box */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2">
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-2xl sm:text-3xl font-extrabold text-red-600">
                {formatVnd(activePrice)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-base text-slate-400 line-through">
                    {formatVnd(activeOriginal)}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-red-100 text-red-700 text-xs font-extrabold">
                    Tiết kiệm {discountPct}% ({formatVnd(savedAmount)})
                  </span>
                </>
              )}
            </div>
            <div className="text-xs text-slate-600 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              Bảo hành điện tử UID <b>{product.warranty_months} tháng</b> — Hỗ trợ
              đổi mới 1-1 chính hãng IOHOME
            </div>
          </div>

          {/* Thẻ Voucher bấm 1 chạm ngay dưới giá */}
          {vouchers.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Ticket className="w-4 h-4 text-accent-600" />
                Voucher ưu đãi (bấm 1 chạm để áp dụng ngay):
              </div>
              <div className="flex flex-wrap gap-2">
                {vouchers.map((v) => {
                  const isPicked = selectedVoucherCode === v.code;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        if (isPicked) {
                          setSelectedVoucherCode("");
                          showToast(`Đã bỏ mã ${v.code}`);
                        } else {
                          setSelectedVoucherCode(v.code);
                          showToast(`Đã lưu mã ${v.code} vào giỏ hàng!`);
                        }
                      }}
                      className={`px-3 py-2 rounded-xl border text-left transition flex items-center gap-2 ${
                        isPicked
                          ? "bg-orange-600 text-white border-orange-600 shadow-sm"
                          : "bg-orange-50/70 text-orange-900 border-dashed border-orange-300 hover:bg-orange-100"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-extrabold tracking-wide">
                          {v.code}
                        </div>
                        <div
                          className={`text-[11px] ${
                            isPicked ? "text-orange-100" : "text-orange-700"
                          }`}
                        >
                          {v.title}
                        </div>
                      </div>
                      {isPicked && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Phân loại sản phẩm */}
          {variants.length > 0 && (
            <div className="space-y-2">
              <div className="text-sm font-bold text-slate-800">
                Chọn phân loại:
              </div>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const selected = v.id === selectedVariant?.id;
                  const outOfStock = v.stock <= 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setActiveImageIdx(0);
                      }}
                      className={`px-3.5 py-2 rounded-xl border text-sm font-semibold transition ${
                        selected
                          ? "border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-100"
                          : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                      } ${outOfStock ? "opacity-50 line-through" : ""}`}
                    >
                      {v.variant_name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Số lượng & Nút mua (Desktop) */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-2.5 text-slate-600 hover:text-slate-900"
                aria-label="Giảm số lượng"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-bold text-sm">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  setQuantity((q) => Math.min(Math.max(1, activeStock), q + 1))
                }
                className="p-2.5 text-slate-600 hover:text-slate-900"
                aria-label="Tăng số lượng"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleAddMainOnly(false)}
              className="hidden lg:inline-flex flex-1 items-center justify-center gap-2 py-3 px-5 rounded-xl border-2 border-brand-600 text-brand-700 font-bold text-sm hover:bg-brand-50 transition"
            >
              <ShoppingCart className="w-4 h-4" />
              Thêm vào giỏ
            </button>

            <button
              type="button"
              onClick={() => handleAddMainOnly(true)}
              className="hidden lg:inline-flex flex-1 items-center justify-center gap-2 py-3 px-5 rounded-xl bg-accent-600 hover:bg-accent-500 text-white font-bold text-sm shadow transition"
            >
              Mua ngay
            </button>
          </div>

          {/* Mua kèm Deal sốc / Combo */}
          {addons.length > 0 && (
            <div className="rounded-2xl border-2 border-orange-200 bg-orange-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold uppercase">
                    Mua kèm Deal sốc
                  </span>
                  <h3 className="font-bold text-sm sm:text-base text-slate-900 mt-1">
                    Gợi ý mua kèm giá ưu đãi hơn
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">Tổng combo</div>
                  <div className="font-extrabold text-red-600 text-base">
                    {formatVnd(bundleTotal)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {addons.map((addon) => {
                  const ap = addon.addon_product!;
                  const checked = selectedAddonIds.includes(addon.id);
                  const apThumb =
                    (Array.isArray(ap.images_json) && ap.images_json[0]) ||
                    "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=400&q=75";
                  return (
                    <label
                      key={addon.id}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-orange-200 cursor-pointer hover:border-orange-400 transition"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedAddonIds((prev) => [...prev, addon.id]);
                          } else {
                            setSelectedAddonIds((prev) =>
                              prev.filter((id) => id !== addon.id)
                            );
                          }
                        }}
                        className="w-4 h-4 accent-orange-600 rounded shrink-0"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={apThumb}
                        alt={ap.name}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-100 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-slate-800 line-clamp-1">
                          {ap.name}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-sm font-extrabold text-red-600">
                            {formatVnd(addon.addon_price)}
                          </span>
                          <span className="text-xs text-slate-400 line-through">
                            {formatVnd(ap.base_price)}
                          </span>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddBundle}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition"
              >
                Thêm cả bộ ({1 + selectedAddonIds.length} sản phẩm) vào giỏ hàng
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Chi tiết: Trong hộp + Lưu ý lắp đặt + Thông số kỹ thuật + Mô tả + YouTube */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Trong hộp & Lưu ý lắp đặt */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {product.box_contents && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-card">
                <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Box className="w-4 h-4 text-brand-600" />
                  Trong hộp gồm có gì
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {product.box_contents}
                </p>
              </div>
            )}

            {product.install_notes && (
              <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 space-y-2">
                <h2 className="font-bold text-amber-900 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Lưu ý lắp đặt
                </h2>
                <p className="text-sm text-amber-900/90 leading-relaxed whitespace-pre-line">
                  {product.install_notes}
                </p>
              </div>
            )}
          </div>

          {/* Mô tả chi tiết */}
          {product.description && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-card">
              <h2 className="text-lg font-extrabold text-slate-900">
                Mô tả chi tiết sản phẩm
              </h2>
              <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {product.description}
              </div>
            </div>
          )}

          {/* Video YouTube hướng dẫn lắp đặt & cài app Smart Life / Tuya */}
          {youtubeId && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-card">
              <h2 className="text-lg font-extrabold text-slate-900">
                Video hướng dẫn lắp đặt & cài app Smart Life / Tuya
              </h2>
              <div className="aspect-video rounded-xl overflow-hidden bg-slate-900">
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId}`}
                  title="Video hướng dẫn lắp đặt"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
            </div>
          )}
        </div>

        {/* Bảng thông số kỹ thuật */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-card sticky top-28">
            <h2 className="text-lg font-extrabold text-slate-900">
              Thông số kỹ thuật
            </h2>
            {specs.length > 0 ? (
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                {specs.map((row, idx) => (
                  <div
                    key={`${row.label}-${idx}`}
                    className={`grid grid-cols-12 text-sm ${
                      idx % 2 === 0 ? "bg-slate-50/70" : "bg-white"
                    }`}
                  >
                    <div className="col-span-5 px-3 py-2.5 font-medium text-slate-600">
                      {row.label}
                    </div>
                    <div className="col-span-7 px-3 py-2.5 font-semibold text-slate-900">
                      {row.value}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Chuẩn kết nối: {product.connection_type} • Bảo hành{" "}
                {product.warranty_months} tháng.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Đánh giá sao kèm ảnh thực tế */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Đánh giá thực tế từ khách hàng
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Trung bình <b>{formatNumberVN(avgRating, 1)}/5 sao</b> ({reviews.length} nhận xét đã xác
              thực)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Chưa có đánh giá nào. Hãy là người đầu tiên chia sẻ trải nghiệm sử
                dụng sản phẩm này!
              </p>
            ) : (
              reviews.map((rev) => {
                const imgs = Array.isArray(rev.images_json) ? rev.images_json : [];
                return (
                  <div
                    key={rev.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-sm text-slate-900">
                        {rev.customer_name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {formatDateVN(rev.created_at)}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating ? "fill-amber-400" : "text-slate-300"
                          }`}
                        />
                      ))}
                    </div>
                    {rev.comment && (
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {rev.comment}
                      </p>
                    )}
                    {imgs.length > 0 && (
                      <div className="flex gap-2 pt-1 flex-wrap">
                        {imgs.map((img, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setLightboxUrl(img)}
                            className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 hover:opacity-90"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img}
                              alt="Ảnh đánh giá"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Form viết đánh giá kèm upload ảnh R2 */}
          <form
            onSubmit={handleSubmitReview}
            className="lg:col-span-5 bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3 h-fit"
          >
            <h3 className="font-bold text-slate-900 text-sm">
              Gửi đánh giá & ảnh thực tế của bạn
            </h3>

            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRevRating(n)}
                  className="p-1"
                  aria-label={`${n} sao`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      n <= revRating
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-300"
                    }`}
                  />
                </button>
              ))}
              <span className="text-xs font-semibold text-slate-600 ml-2">
                {revRating}/5 sao
              </span>
            </div>

            <input
              required
              type="text"
              value={revName}
              onChange={(e) => setRevName(e.target.value)}
              placeholder="Họ tên của bạn *"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-brand-500"
            />

            <textarea
              required
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Chia sẻ cảm nhận về chất lượng, độ nhạy, hướng dẫn lắp đặt..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-brand-500"
            />

            <R2ImageUploader
              folder="reviews"
              images={revImages}
              onChange={setRevImages}
              maxFiles={4}
              compact
              label="Ảnh thực tế sau khi lắp (tùy chọn)"
            />

            <button
              type="submit"
              disabled={revSubmitting}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-50 transition"
            >
              {revSubmitting ? "Đang gửi..." : "Gửi đánh giá"}
            </button>

            {revFeedback && (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {revFeedback}
              </p>
            )}
          </form>
        </div>
      </section>

      {/* Sản phẩm tương tự */}
      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900">
            Thiết bị Smarthome liên quan
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal Zoom Ảnh */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Xem phóng to"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
      )}

      {/* Sticky Bottom Bar trên Mobile: Chat Zalo | Thêm giỏ hàng | Mua ngay */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 shadow-sticky px-3 pt-2.5 pb-safe">
        <div className="grid grid-cols-12 gap-2 max-w-xl mx-auto">
          <a
            href={settings.zalo_url}
            target="_blank"
            rel="noopener noreferrer"
            className="col-span-3 flex flex-col items-center justify-center py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 active:scale-95 transition"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="text-[11px] font-bold mt-0.5">Chat Zalo</span>
          </a>
          <button
            type="button"
            onClick={() => handleAddMainOnly(false)}
            className="col-span-4 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-brand-600 text-brand-700 font-bold text-xs active:scale-95 transition"
          >
            <ShoppingCart className="w-4 h-4" />
            Thêm giỏ
          </button>
          <button
            type="button"
            onClick={() => handleAddMainOnly(true)}
            className="col-span-5 flex items-center justify-center py-2.5 rounded-xl bg-accent-600 text-white font-extrabold text-sm shadow active:scale-95 transition"
          >
            Mua ngay
          </button>
        </div>
      </div>
    </div>
  );
}

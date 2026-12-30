import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Blinds,
  Building2,
  Camera,
  Cctv,
  ChevronRight,
  Cpu,
  ExternalLink,
  Flame,
  Hammer,
  Home,
  KeyRound,
  LayoutGrid,
  Lightbulb,
  Router,
  ShieldAlert,
  Sparkles,
  ToggleRight,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getCategoryTree, getHomeData, getPublicSettings } from "@/lib/data";
import { BannerSlider } from "@/components/storefront/BannerSlider";
import { FlashSaleCountdown } from "@/components/storefront/FlashSaleCountdown";
import { ProductCard } from "@/components/storefront/ProductCard";
import { formatDateVN } from "@/lib/format";

export const revalidate = 60;

const NEED_CARDS = [
  {
    tag: "cai-tao-nha-cu",
    title: "Cải tạo nhà cũ",
    subtitle: "Không đục tường • Thay trực tiếp công tắc cơ",
    icon: Hammer,
    color: "from-blue-600 to-indigo-700",
    badge: "Bán chạy nhất",
  },
  {
    tag: "an-ninh",
    title: "An ninh & Chống trộm",
    subtitle: "Camera AI VISION, khóa vân tay, cảm biến cửa",
    icon: ShieldAlert,
    color: "from-emerald-600 to-teal-700",
    badge: "Bảo vệ 24/7",
  },
  {
    tag: "phong-ngu-khach",
    title: "Tiện nghi Phòng ngủ / Khách",
    subtitle: "Rèm tự động, đèn thông minh, ngữ cảnh giọng nói",
    icon: Home,
    color: "from-violet-600 to-purple-700",
    badge: "Tự động hóa",
  },
  {
    tag: "nha-tro",
    title: "Giải pháp Nhà trọ & CHDV",
    subtitle: "Khóa cấp mã từ xa, CB đo điện kWh online",
    icon: Building2,
    color: "from-orange-500 to-amber-600",
    badge: "rental.iohome.vn",
    externalUrl: "https://rental.iohome.vn",
  },
];

const CATEGORY_VISUALS: Record<
  string,
  { icon: LucideIcon; boxClass: string }
> = {
  "cong-tac-o-cam": {
    icon: ToggleRight,
    boxClass: "bg-blue-50 text-blue-600",
  },
  "khoa-cua-chuong-hinh": {
    icon: KeyRound,
    boxClass: "bg-indigo-50 text-indigo-600",
  },
  "camera-an-ninh": {
    icon: Cctv,
    boxClass: "bg-emerald-50 text-emerald-600",
  },
  "chieu-sang-quat-tran": {
    icon: Lightbulb,
    boxClass: "bg-amber-50 text-amber-600",
  },
  "rem-dong-co": {
    icon: Blinds,
    boxClass: "bg-violet-50 text-violet-600",
  },
  "cb-dieu-khien-trung-tam": {
    icon: Cpu,
    boxClass: "bg-cyan-50 text-cyan-700",
  },
  "thiet-bi-mang-nguon": {
    icon: Router,
    boxClass: "bg-sky-50 text-sky-600",
  },
  "cac-san-pham-khac": {
    icon: LayoutGrid,
    boxClass: "bg-slate-100 text-slate-600",
  },
};

export default async function HomePage() {
  const [{ tree }, homeData, settings] = await Promise.all([
    getCategoryTree(),
    getHomeData(),
    getPublicSettings(),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-8 sm:space-y-10">
      {/* 1. Slider Banner khuyến mãi */}
      <BannerSlider banners={homeData.banners} />

      {/* 2. Khối "Chọn nhanh theo Nhu cầu" (4 thẻ bấm 1 chạm ngay dưới Banner) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Chọn nhanh theo Nhu cầu
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Bấm 1 chạm lọc đúng thiết bị Tuya phù hợp cho ngôi nhà của bạn
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {NEED_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.tag}
                className="relative rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-card hover:shadow-md transition flex flex-col"
              >
                <Link
                  href={`/san-pham?tag=${card.tag}`}
                  className="flex-1 p-3.5 sm:p-4 flex flex-col justify-between gap-3 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${card.color} text-white flex items-center justify-center shrink-0 shadow-sm`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {card.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 group-hover:text-brand-600 transition">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {card.subtitle}
                    </p>
                  </div>
                </Link>
                {card.externalUrl && (
                  <a
                    href={card.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-orange-50 border-t border-orange-100 text-[11px] font-bold text-orange-700 hover:bg-orange-100 flex items-center justify-between transition"
                  >
                    <span>Xem phần mềm rental.iohome.vn</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Danh mục nhanh (8 nhóm Smarthome) */}
      {tree.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Danh mục thiết bị Smarthome
            </h2>
            <Link
              href="/san-pham"
              className="text-xs sm:text-sm font-semibold text-brand-600 hover:underline flex items-center gap-0.5"
            >
              Xem tất cả <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {tree.map((cat) => {
              const visual = CATEGORY_VISUALS[cat.slug] || {
                icon: LayoutGrid,
                boxClass: "bg-brand-50 text-brand-600",
              };
              const CatIcon = visual.icon;
              return (
                <Link
                  key={cat.id}
                  href={`/san-pham?danh-muc=${cat.slug}`}
                  className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col items-center text-center gap-2 hover:border-brand-400 hover:bg-brand-50/40 transition shadow-card"
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center ${visual.boxClass}`}
                  >
                    <CatIcon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 line-clamp-2 leading-snug">
                    {cat.name}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Flash Sale có đồng hồ đếm ngược */}
      {homeData.flashSale.length > 0 && (
        <section className="rounded-3xl bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 p-4 sm:p-6 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center">
                <Flame className="w-5 h-5 fill-amber-200" />
              </div>
              <div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                  FLASH SALE GIÁ SỐC
                </h2>
                <p className="text-xs text-orange-100">
                  Ưu đãi thiết bị Tuya chính hãng số lượng có hạn
                </p>
              </div>
            </div>
            <FlashSaleCountdown endAt={settings.flash_sale_end_at} />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {homeData.flashSale.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 5. Sản phẩm bán chạy */}
      {homeData.bestsellers.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Sản phẩm bán chạy
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Được khách hàng & kỹ thuật viên tin dùng lắp đặt nhiều nhất
              </p>
            </div>
            <Link
              href="/san-pham?sort=discount"
              className="text-xs sm:text-sm font-semibold text-brand-600 hover:underline flex items-center gap-0.5 shrink-0"
            >
              Xem thêm <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {homeData.bestsellers.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 6. Hàng mới về */}
      {homeData.newest.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand-600" />
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Hàng mới về
              </h2>
            </div>
            <Link
              href="/san-pham?sort=newest"
              className="text-xs sm:text-sm font-semibold text-brand-600 hover:underline flex items-center gap-0.5"
            >
              Tất cả sản phẩm <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {homeData.newest.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 7. Khu vực Combo / Giải pháp (Kèm link rental.iohome.vn & Trọn gói lắp đặt) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-brand-900 to-brand-800 text-white p-6 sm:p-8 flex flex-col justify-between gap-5 shadow-md">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
              <Wrench className="w-3.5 h-3.5 text-amber-300" />
              Thi công chuẩn kỹ thuật • Bảo hành UID tận nơi
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold leading-snug">
              Trọn gói Lắp đặt Nhà Thông Minh Tuya cho Chung cư & Nhà phố
            </h2>
            <p className="text-sm text-brand-100 leading-relaxed">
              Khảo sát thực tế, chọn đúng chuẩn Zigbee / Wi-Fi không đục tường,
              cài sẵn ngữ cảnh trên Smart Life và bàn giao phiếu nghiệm thu kèm
              ảnh thực tế trước - sau.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/tron-goi-lap-dat"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-brand-800 font-bold text-sm hover:bg-brand-50 transition"
            >
              Xem gói lắp đặt <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/tra-cuu"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
            >
              Tra cứu bảo hành UID
            </Link>
          </div>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-amber-50 via-orange-50 to-white border border-orange-200 p-6 sm:p-8 flex flex-col justify-between gap-5 shadow-card">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
              <Building2 className="w-3.5 h-3.5" />
              Giải pháp chuyên biệt cho Chủ Nhà Trọ & CHDV
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
              Tự động hóa vận hành Phòng trọ & Căn hộ dịch vụ cùng IOHOME Rental
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Kết hợp Khóa cửa vân tay cấp mã từ xa, Công tơ/CB đo điện thông
              minh tự chốt số kWh và Camera AI VISION an ninh 24/7 — tiết kiệm
              80% thời gian quản lý.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a
              href="https://rental.iohome.vn"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm transition shadow-sm"
            >
              Truy cập rental.iohome.vn <ExternalLink className="w-4 h-4" />
            </a>
            <Link
              href="/san-pham?tag=nha-tro"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-orange-200 text-orange-800 font-semibold text-sm hover:bg-orange-50 transition"
            >
              <Camera className="w-4 h-4" />
              Xem thiết bị nhà trọ
            </Link>
          </div>
        </div>
      </section>

      {/* 8. 3-4 bài Hướng dẫn & Tư vấn mới nhất */}
      {homeData.posts.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Hướng dẫn & Tư vấn Smarthome
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Kinh nghiệm chọn thiết bị Tuya, đấu nối an toàn và cài đặt Smart Life
              </p>
            </div>
            <Link
              href="/blog"
              className="text-xs sm:text-sm font-semibold text-brand-600 hover:underline flex items-center gap-0.5 shrink-0"
            >
              Xem tất cả <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {homeData.posts.slice(0, 4).map((post) => (
              <Link
                key={post.id}
                href={`/blog/${post.slug}`}
                className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-card hover:shadow-md transition flex flex-col"
              >
                <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.thumbnail_url || "/banner-smarthome-2030.svg"}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-slate-400 mb-1">
                      {formatDateVN(post.created_at)}
                    </div>
                    <h3 className="font-bold text-slate-900 group-hover:text-brand-600 line-clamp-2 leading-snug">
                      {post.title}
                    </h3>
                    {post.excerpt && (
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">
                        {post.excerpt}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-bold text-brand-600 inline-flex items-center gap-1 pt-1">
                    Đọc hướng dẫn <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

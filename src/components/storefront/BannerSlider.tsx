"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Blinds,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Lightbulb,
  Lock,
  ShieldCheck,
  Sparkles,
  Wifi,
} from "lucide-react";
import type { Banner } from "@/types/database";

const DEFAULT_HERO_BANNERS: Banner[] = [
  {
    id: "hero-2030-1",
    title: "Nhà Thông Minh Tuya Chính Hãng — Nâng Cấp Không Đục Tường",
    image_url: "/banner-smarthome-2030.svg",
    link_url: "/san-pham",
    sort_order: 1,
    is_active: true,
  },
];

export function BannerSlider({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);

  // Interactive 2030 Smart Home Controls inside Hero
  const [lightsOn, setLightsOn] = useState(true);
  const [doorLocked, setDoorLocked] = useState(true);
  const [curtainOpen, setCurtainOpen] = useState(true);
  const [aiCamActive, setAiCamActive] = useState(true);

  const items: Banner[] = banners.length > 0 ? banners : DEFAULT_HERO_BANNERS;

  useEffect(() => {
    if (items.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [items.length]);

  const current = items[index] || items[0];
  const isFuturisticHero =
    current.image_url === "/banner-smarthome-2030.svg" ||
    current.id.startsWith("hero-2030");

  return (
    <div className="relative rounded-3xl overflow-hidden bg-[#04091a] border border-slate-800/80 shadow-xl">
      {isFuturisticHero ? (
        /* === FUTURISTIC 2030 INTERACTIVE SMARTHOME HERO === */
        <div className="relative min-h-[340px] sm:min-h-[380px] lg:min-h-[410px] grid grid-cols-1 lg:grid-cols-12 items-center overflow-hidden">
          {/* Dynamic Ambient 2030 Lighting Orbs */}
          <div
            className={`pointer-events-none absolute -top-24 right-10 w-[440px] h-[440px] rounded-full blur-3xl transition-all duration-700 ${
              lightsOn ? "bg-brand-600/35 opacity-100" : "bg-brand-900/20 opacity-40"
            }`}
          />
          <div
            className={`pointer-events-none absolute -bottom-24 right-1/4 w-[360px] h-[360px] rounded-full blur-3xl transition-all duration-700 ${
              lightsOn ? "bg-amber-400/20 opacity-100" : "bg-cyan-500/10 opacity-30"
            }`}
          />
          {/* Subtle Architectural Grid Overlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #60a5fa 1px, transparent 1px), linear-gradient(to bottom, #60a5fa 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />

          {/* Left Copy & CTA */}
          <div className="relative z-10 lg:col-span-6 p-6 sm:p-9 lg:p-12 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-[11px] font-bold tracking-wider uppercase text-cyan-200">
                IOHOME.VN • TUYA SMARTHOME 2030
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-[1.18] tracking-tight">
              {current.title}
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 max-w-lg leading-relaxed">
              Điều khiển ánh sáng, khóa vân tay, rèm tự động và camera AI Vision
              chỉ với 1 chạm. Chuẩn Zigbee 3.0 & Wi-Fi trực tiếp — bảo hành điện
              tử UID minh bạch tận nơi.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={current.link_url || "/san-pham"}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-brand-600/30 transition"
              >
                <Sparkles className="w-4 h-4" />
                Khám phá ngay
              </Link>
              <Link
                href="/tron-goi-lap-dat"
                className="inline-flex items-center px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs sm:text-sm font-semibold backdrop-blur transition"
              >
                Báo giá lắp đặt
              </Link>
            </div>

            <div className="hidden sm:flex items-center gap-4 pt-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                Zigbee 3.0 Mesh 0.1s
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-sky-400" />
                Không cần đục tường
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Bảo hành UID 1-1
              </span>
            </div>
          </div>

          {/* Right: Futuristic 2030 Zero-Bezel Titanium Glass Device + Smart Touch Panel */}
          <div className="relative z-10 lg:col-span-6 px-5 pb-6 lg:py-7 lg:pr-10 flex items-center justify-center lg:justify-end gap-4">
            {/* Floating Glassmorphic Wall Touch Switch (Desktop) */}
            <div className="hidden sm:flex flex-col justify-between w-36 h-60 rounded-[26px] bg-slate-900/75 border border-white/15 backdrop-blur-xl p-3.5 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Zigbee CNC
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              </div>

              <div className="space-y-3 my-auto">
                {[
                  {
                    label: "Đèn trần",
                    active: lightsOn,
                    toggle: () => setLightsOn((v) => !v),
                    ring: "border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.55)] bg-cyan-400/15",
                  },
                  {
                    label: "Đèn LED",
                    active: curtainOpen,
                    toggle: () => setCurtainOpen((v) => !v),
                    ring: "border-brand-400 shadow-[0_0_16px_rgba(96,165,250,0.55)] bg-brand-500/20",
                  },
                  {
                    label: "Ngữ cảnh",
                    active: aiCamActive,
                    toggle: () => setAiCamActive((v) => !v),
                    ring: "border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)] bg-amber-400/15",
                  },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={btn.toggle}
                    className="w-full flex items-center gap-2.5 group"
                  >
                    <span
                      className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${
                        btn.active
                          ? btn.ring
                          : "border-slate-700 bg-slate-800/60"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          btn.active ? "bg-white" : "bg-slate-600"
                        }`}
                      />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-300 group-hover:text-white">
                      {btn.label}
                    </span>
                  </button>
                ))}
              </div>

              <div className="text-[10px] text-center text-slate-500 font-medium">
                Bấm thử công tắc
              </div>
            </div>

            {/* 2030 Edge-to-Edge Zero-Bezel Titanium Holographic Smartphone */}
            <div className="relative w-full max-w-[300px] sm:w-[270px] rounded-[34px] p-[2px] bg-gradient-to-br from-cyan-400/70 via-brand-500/50 to-slate-700/80 shadow-[0_20px_60px_rgba(29,78,216,0.45)]">
              <div className="rounded-[32px] bg-[#070d1f]/95 backdrop-blur-2xl p-4 space-y-3.5">
                {/* Invisible ultra-slim pill bar (2030 bezel-less) */}
                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                  <span className="font-bold text-white">20:30</span>
                  <span className="w-12 h-1.5 rounded-full bg-slate-800" />
                  <span className="text-cyan-300 font-semibold">5G • Wi-Fi 7</span>
                </div>

                {/* Live Home Status Header */}
                <div className="rounded-2xl bg-gradient-to-r from-brand-600/30 to-cyan-500/20 border border-brand-400/25 p-3 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-cyan-200 font-bold">
                      IOHOME OS • Smart Life
                    </div>
                    <div className="text-sm font-extrabold text-white mt-0.5">
                      Phòng khách • 24°C
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-brand-600/40 border border-brand-400/40 flex items-center justify-center text-cyan-200 font-black text-xs">
                    AI
                  </div>
                </div>

                {/* 4 Interactive Smart Device Tiles */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setLightsOn((v) => !v)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-95 ${
                      lightsOn
                        ? "bg-amber-400/20 border-amber-300/50 text-white shadow-inner"
                        : "bg-slate-900/80 border-slate-800 text-slate-400"
                    }`}
                  >
                    <Lightbulb
                      className={`w-4 h-4 mb-2 ${
                        lightsOn ? "text-amber-300" : "text-slate-500"
                      }`}
                    />
                    <div className="text-xs font-bold leading-tight">
                      Đèn LED
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">
                      {lightsOn ? "Đang bật • 80%" : "Đã tắt"}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDoorLocked((v) => !v)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-95 ${
                      doorLocked
                        ? "bg-emerald-500/20 border-emerald-400/50 text-white"
                        : "bg-red-500/20 border-red-400/50 text-white"
                    }`}
                  >
                    <Lock
                      className={`w-4 h-4 mb-2 ${
                        doorLocked ? "text-emerald-300" : "text-red-300"
                      }`}
                    />
                    <div className="text-xs font-bold leading-tight">
                      Khóa T800
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">
                      {doorLocked ? "Đã khóa an toàn" : "Đang mở cửa"}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurtainOpen((v) => !v)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-95 ${
                      curtainOpen
                        ? "bg-brand-500/25 border-brand-400/50 text-white"
                        : "bg-slate-900/80 border-slate-800 text-slate-400"
                    }`}
                  >
                    <Blinds
                      className={`w-4 h-4 mb-2 ${
                        curtainOpen ? "text-sky-300" : "text-slate-500"
                      }`}
                    />
                    <div className="text-xs font-bold leading-tight">
                      Rèm động cơ
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">
                      {curtainOpen ? "Đang mở 75%" : "Đã đóng kín"}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAiCamActive((v) => !v)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-95 ${
                      aiCamActive
                        ? "bg-cyan-500/20 border-cyan-400/50 text-white"
                        : "bg-slate-900/80 border-slate-800 text-slate-400"
                    }`}
                  >
                    <Camera
                      className={`w-4 h-4 mb-2 ${
                        aiCamActive ? "text-cyan-300" : "text-slate-500"
                      }`}
                    />
                    <div className="text-xs font-bold leading-tight">
                      AI VISION
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">
                      {aiCamActive ? "Giám sát 24/7" : "Chế độ riêng tư"}
                    </div>
                  </button>
                </div>

                {/* Bottom gesture pill */}
                <div className="pt-1 flex justify-center">
                  <span className="w-24 h-1 rounded-full bg-white/25" />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* === CUSTOM ADMIN BANNER UPLOADED ON R2 === */
        <div className="relative aspect-[16/8] sm:aspect-[16/6] md:aspect-[21/7]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.image_url}
            alt={current.title}
            className="w-full h-full object-cover opacity-85 transition duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-900/45 to-transparent flex items-center">
            <div className="p-5 sm:p-8 md:p-12 max-w-xl space-y-2.5 sm:space-y-4">
              <span className="inline-block px-2.5 py-1 rounded-full bg-accent-500/95 text-white text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                IOHOME.VN • Tuya Smarthome
              </span>
              <h1 className="text-lg sm:text-2xl md:text-3xl font-extrabold text-white leading-tight">
                {current.title}
              </h1>
              <div className="flex items-center gap-2.5 pt-1">
                <Link
                  href={current.link_url || "/san-pham"}
                  className="inline-flex items-center px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs sm:text-sm font-bold shadow transition"
                >
                  Khám phá ngay
                </Link>
                <Link
                  href="/tron-goi-lap-dat"
                  className="inline-flex items-center px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold backdrop-blur transition"
                >
                  Báo giá lắp đặt
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {items.length > 1 && (
        <>
          <button
            type="button"
            onClick={() =>
              setIndex((prev) => (prev - 1 + items.length) % items.length)
            }
            aria-label="Banner trước"
            className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev + 1) % items.length)}
            aria-label="Banner sau"
            className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex gap-1.5">
            {items.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Chọn banner ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? "w-6 bg-white" : "w-1.5 bg-white/50"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

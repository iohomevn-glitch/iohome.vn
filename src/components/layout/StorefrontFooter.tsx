import React from "react";
import Link from "next/link";
import { ExternalLink, MapPin, Phone, ShieldCheck } from "lucide-react";
import type { PublicSettings } from "@/types/database";

export function StorefrontFooter({ settings }: { settings: PublicSettings }) {
  return (
    <footer className="bg-slate-900 text-slate-300 mt-12 w-full overflow-x-clip">
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <div className="flex items-center gap-2.5 mb-3">
            <div className="bg-white rounded-xl p-1.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-iohome.png"
                alt="IOHOME.VN"
                className="h-9 w-auto object-contain"
              />
            </div>
            <div>
              <div className="font-extrabold text-white text-lg">IOHOME.VN</div>
              <div className="text-[11px] text-slate-400">
                Giải pháp Nhà Thông Minh Tuya
              </div>
            </div>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed mb-4">
            Chuyên phân phối thiết bị nhà thông minh Tuya, công tắc Wi-Fi/Zigbee,
            khóa cửa vân tay, camera AI VISION và thi công lắp đặt trọn gói toàn
            quốc với bảo hành điện tử theo mã UID minh bạch.
          </p>
          <div className="space-y-1.5 text-sm">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-brand-400 shrink-0 mt-0.5" />
              <span>{settings.address}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
              <a
                href={`tel:${settings.hotline.replace(/\s+/g, "")}`}
                className="font-semibold text-white hover:text-brand-300"
              >
                {settings.hotline}
              </a>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-bold text-white mb-3 text-sm uppercase tracking-wider">
            Hỗ trợ khách hàng
          </h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/tra-cuu" className="hover:text-white transition">
                Tra cứu đơn hàng & Bảo hành UID
              </Link>
            </li>
            <li>
              <Link href="/tron-goi-lap-dat" className="hover:text-white transition">
                Trọn gói lắp đặt Smarthome
              </Link>
            </li>
            <li>
              <Link
                href="/blog/huong-dan-cai-app-smart-life-tuya"
                className="hover:text-white transition"
              >
                Hướng dẫn cài app Smart Life / Tuya
              </Link>
            </li>
            <li>
              <Link href="/khuyen-mai" className="hover:text-white transition">
                Khuyến mãi - Flash Sale
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-bold text-white mb-3 text-sm uppercase tracking-wider">
            Chính sách IOHOME
          </h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/chinh-sach/bao-hanh" className="hover:text-white transition">
                Chính sách bảo hành điện tử UID
              </Link>
            </li>
            <li>
              <Link href="/chinh-sach/doi-tra" className="hover:text-white transition">
                Chính sách đổi trả & hoàn tiền
              </Link>
            </li>
            <li>
              <Link href="/chinh-sach/giao-nhan" className="hover:text-white transition">
                Chính sách giao nhận & lắp đặt
              </Link>
            </li>
            <li>
              <Link href="/chinh-sach/bao-mat" className="hover:text-white transition">
                Chính sách bảo mật thông tin
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-bold text-white mb-3 text-sm uppercase tracking-wider">
            Hệ sinh thái & Liên hệ
          </h3>
          <div className="space-y-3">
            <a
              href="https://rental.iohome.vn"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 transition"
            >
              <div>
                <div className="text-sm font-bold text-white">
                  IOHOME Rental
                </div>
                <div className="text-xs text-slate-400">
                  Giải pháp Nhà trọ & CHDV thông minh
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-brand-400" />
            </a>

            <a
              href={settings.zalo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold transition"
            >
              Nhắn Zalo Kỹ Thuật IOHOME
            </a>

            <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Hỗ trợ kỹ thuật & đổi mới 1-1 minh bạch theo UID</span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>© {new Date().getFullYear()} IOHOME.VN — Nhà Thông Minh Tuya Việt Nam.</div>
          <Link href="/admin" className="hover:text-slate-300">
            Cổng quản trị & Kỹ thuật
          </Link>
        </div>
      </div>
    </footer>
  );
}

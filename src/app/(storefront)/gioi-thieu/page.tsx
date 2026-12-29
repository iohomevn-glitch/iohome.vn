import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Cpu, ShieldCheck, Wrench } from "lucide-react";
import { getPublicSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "Giới thiệu IOHOME.VN",
  description:
    "IOHOME.VN chuyên thiết bị Nhà Thông Minh Tuya, khóa vân tay, camera AI VISION và thi công lắp đặt, bảo hành điện tử UID minh bạch.",
};

export default async function AboutPage() {
  const settings = await getPublicSettings();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div className="bg-gradient-to-br from-brand-800 to-slate-900 text-white rounded-3xl p-6 sm:p-10 space-y-4">
        <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
          Về chúng tôi
        </span>
        <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">
          IOHOME.VN — Giải pháp Nhà Thông Minh Tuya Thực Dụng & Minh Bạch
        </h1>
        <p className="text-sm sm:text-base text-brand-100 leading-relaxed max-w-3xl">
          Chúng tôi tập trung vào các thiết bị Smarthome hệ sinh thái Tuya / Smart
          Life có độ ổn định cao, dễ nâng cấp cho cả nhà đang ở mà không cần đục
          tường, đi kèm hệ thống quản lý bảo hành điện tử UID và biên bản nghiệm
          thu công khai cho từng khách hàng.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            icon: Cpu,
            title: "Tư vấn đúng chuẩn Wi-Fi / Zigbee",
            desc: "Luôn ghi rõ sản phẩm nào dùng trực tiếp Wi-Fi, sản phẩm nào cần Hub Zigbee và gợi ý mua kèm giá ưu đãi để khách không mua nhầm.",
          },
          {
            icon: Wrench,
            title: "Kỹ thuật thi công chuyên nghiệp",
            desc: "Chụp ảnh hiện trường trước và sau khi lắp đặt, bàn giao biên bản dịch vụ điện tử qua link bảo mật 24h minh bạch.",
          },
          {
            icon: ShieldCheck,
            title: "Bảo hành điện tử theo mã UID",
            desc: "Tra cứu thời hạn bảo hành còn lại, lịch sử xử lý và vết đổi mới 1-1 bất cứ lúc nào ngay trên website bằng SĐT hoặc mã UID.",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 shadow-card"
            >
              <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-slate-900">{item.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {item.desc}
              </p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            Liên hệ Showroom & Kỹ thuật IOHOME.VN
          </div>
          <p className="text-sm text-slate-600">
            Địa chỉ: {settings.address} • Hotline: <b>{settings.hotline}</b>
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/san-pham"
            className="px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold"
          >
            Xem sản phẩm
          </Link>
          <a
            href={settings.zalo_url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-bold"
          >
            Chat Zalo ngay
          </a>
        </div>
      </div>
    </div>
  );
}

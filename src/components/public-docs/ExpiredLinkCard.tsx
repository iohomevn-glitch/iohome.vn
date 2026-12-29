import React from "react";
import Link from "next/link";
import { Lock, MessageCircle, Phone } from "lucide-react";
import type { PublicSettings } from "@/types/database";

export function ExpiredLinkCard({
  settings,
  title = "Liên kết đã hết hạn",
}: {
  settings: PublicSettings;
  title?: string;
}) {
  return (
    <div className="max-w-md mx-auto mt-10 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-card text-center space-y-4">
      <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
        <Lock className="w-7 h-7" />
      </div>
      <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        Liên kết đã hết hạn để bảo mật thông tin. Vui lòng nhắn Zalo IOHOME để
        nhận link mới.
      </p>
      <div className="flex flex-col gap-2.5 pt-2">
        <a
          href={settings.zalo_url}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
        >
          <MessageCircle className="w-4 h-4" />
          Nhắn Zalo IOHOME nhận link mới
        </a>
        <a
          href={`tel:${settings.hotline.replace(/\s+/g, "")}`}
          className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50"
        >
          <Phone className="w-4 h-4" />
          Hotline: {settings.hotline}
        </a>
        <Link
          href="/"
          className="text-xs font-semibold text-brand-600 hover:underline pt-1"
        >
          Về trang chủ IOHOME.VN
        </Link>
      </div>
    </div>
  );
}

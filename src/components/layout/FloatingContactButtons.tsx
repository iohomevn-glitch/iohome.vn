"use client";

import React from "react";
import { MessageCircle, Phone } from "lucide-react";
import type { PublicSettings } from "@/types/database";

export function FloatingContactButtons({
  settings,
}: {
  settings: PublicSettings;
}) {
  return (
    <div className="hidden md:flex fixed right-5 bottom-6 z-40 flex-col gap-2.5 no-print">
      <a
        href={settings.zalo_url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-sky-600 text-white shadow-lg hover:bg-sky-700 hover:scale-105 transition font-semibold text-sm"
      >
        <MessageCircle className="w-5 h-5" />
        Zalo Tư Vấn
      </a>
      <a
        href={`tel:${settings.hotline.replace(/\s+/g, "")}`}
        className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 hover:scale-105 transition font-semibold text-sm"
      >
        <Phone className="w-5 h-5" />
        {settings.hotline}
      </a>
    </div>
  );
}

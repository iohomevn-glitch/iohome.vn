"use client";

import React, { useEffect, useState } from "react";
import { Zap } from "lucide-react";

export function FlashSaleCountdown({ endAt }: { endAt: string | null }) {
  const [timeLeft, setTimeLeft] = useState({ d: 0, h: 0, m: 0, s: 0 });

  useEffect(() => {
    const target = endAt
      ? new Date(endAt).getTime()
      : Date.now() + 24 * 60 * 60 * 1000;

    function tick() {
      const diff = Math.max(0, target - Date.now());
      const d = Math.floor(diff / (1000 * 60 * 60 * 24));
      const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const m = Math.floor((diff / (1000 * 60)) % 60);
      const s = Math.floor((diff / 1000) % 60);
      setTimeLeft({ d, h, m, s });
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endAt]);

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="inline-flex items-center gap-2">
      <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-100">
        <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
        Kết thúc sau:
      </span>
      <div className="flex items-center gap-1 font-mono text-xs sm:text-sm font-extrabold">
        {timeLeft.d > 0 && (
          <>
            <span className="px-2 py-1 rounded-lg bg-slate-900 text-white">
              {pad(timeLeft.d)}N
            </span>
            <span className="text-white">:</span>
          </>
        )}
        <span className="px-2 py-1 rounded-lg bg-slate-900 text-white">
          {pad(timeLeft.h)}
        </span>
        <span className="text-white">:</span>
        <span className="px-2 py-1 rounded-lg bg-slate-900 text-white">
          {pad(timeLeft.m)}
        </span>
        <span className="text-white">:</span>
        <span className="px-2 py-1 rounded-lg bg-slate-900 text-white">
          {pad(timeLeft.s)}
        </span>
      </div>
    </div>
  );
}

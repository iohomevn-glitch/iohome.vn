"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

interface QrUidScannerProps {
  onScan: (decodedText: string) => void;
  buttonLabel?: string;
  compact?: boolean;
}

export function QrUidScanner({
  onScan,
  buttonLabel = "Quét mã QR / Barcode",
  compact = false,
}: QrUidScannerProps) {
  const [open, setOpen] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );
  const reactId = useId().replace(/:/g, "");
  const containerId = `qr-reader-${reactId}`;

  useEffect(() => {
    if (!open) return;
    let active = true;
    setErrMsg("");

    async function startScanner() {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (!active) return;
        const scanner = new Html5Qrcode(containerId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 180 } },
          (decoded) => {
            if (!active) return;
            onScan(decoded.trim().toUpperCase());
            setOpen(false);
          },
          () => {
            // Bỏ qua lỗi frame chưa thấy mã
          }
        );
      } catch (err) {
        if (!active) return;
        setErrMsg(
          err instanceof Error
            ? `Không mở được camera: ${err.message}. Hãy cấp quyền Camera trên Safari/Chrome.`
            : "Không thể truy cập camera điện thoại."
        );
      }
    }

    startScanner();

    return () => {
      active = false;
      const sc = scannerRef.current;
      scannerRef.current = null;
      if (sc) {
        sc.stop()
          .then(() => sc.clear())
          .catch(() => {});
      }
    };
  }, [open, containerId, onScan]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 text-brand-700 font-bold hover:bg-brand-100 active:scale-95 transition ${
          compact ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm"
        }`}
      >
        <Camera className="w-4 h-4" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="font-bold text-sm">
                Đưa camera vào mã QR / Mã vạch tem UID
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div
                id={containerId}
                className="w-full min-h-[260px] rounded-2xl overflow-hidden bg-slate-900"
              />
              {errMsg && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">
                  {errMsg}
                </p>
              )}
              <p className="text-xs text-center text-slate-500">
                Hỗ trợ QR Code & Barcode (Code128, EAN, Code39) trên tem bảo hành
                IOHOME.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

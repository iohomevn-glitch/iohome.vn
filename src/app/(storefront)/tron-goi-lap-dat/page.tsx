"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, ExternalLink, Send, Sparkles } from "lucide-react";

const PACKAGES = [
  {
    name: "Gói Khởi Đầu (Căn hộ 1-2PN)",
    price: "Từ 4.900.000₫",
    badge: "Không đục tường",
    features: [
      "5 Công tắc cảm ứng thông minh Tuya Wi-Fi/Zigbee",
      "1 Bộ điều khiển hồng ngoại điều khiển Máy lạnh & TV",
      "1 Khóa cửa vân tay hoặc Cảm biến cửa chống trộm",
      "Miễn phí công lắp đặt & cài đặt ngữ cảnh Smart Life",
      "Kích hoạt bảo hành điện tử UID 24 tháng tận nơi",
    ],
  },
  {
    name: "Gói Tiện Nghi Toàn Diện (Nhà phố / 3PN)",
    price: "Từ 12.500.000₫",
    badge: "Phổ biến nhất",
    highlight: true,
    features: [
      "12 Công tắc Zigbee 3.0 viền nhôm + 1 Hub Zigbee LAN",
      "1 Khóa cửa vân tay thông minh T800 Wi-Fi",
      "2 Camera AI VISION 3MP quay quét 360°",
      "1 Bộ động cơ rèm cửa tự động mở theo giờ",
      "Cài đặt điều khiển giọng nói tiếng Việt Google Assistant",
      "Bàn giao biên bản điện tử + đổi mới 1-1 theo UID",
    ],
  },
  {
    name: "Gói Nhà Trọ & CHDV Thông Minh",
    price: "Báo giá theo số phòng",
    badge: "rental.iohome.vn",
    features: [
      "Khóa cửa vân tay / thẻ từ quản lý ra vào cổng & từng phòng",
      "CB / Đồng hồ thông minh đo kWh điện từ xa từng phòng",
      "Hệ thống Camera AI giám sát hành lang & bãi xe",
      "Kết nối hệ sinh thái quản lý cho thuê rental.iohome.vn",
    ],
    external: "https://rental.iohome.vn",
  },
];

export default function TurnkeyInstallPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [desc, setDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ code?: string; error?: string }>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult({});
    try {
      const res = await fetch("/api/service-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "install",
          customer_name: name,
          phone,
          address,
          issue_description:
            desc || "Đăng ký khảo sát & báo giá trọn gói lắp đặt Smarthome",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể gửi yêu cầu.");
      setResult({ code: data.ticket?.ticket_code });
      setName("");
      setPhone("");
      setAddress("");
      setDesc("");
    } catch (err) {
      setResult({
        error: err instanceof Error ? err.message : "Lỗi gửi yêu cầu.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6 space-y-8">
      <div className="rounded-3xl bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900 text-white p-6 sm:p-10 space-y-3">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          Thi công gọn đẹp trong 1 ngày — Không cần đục phá tường
        </span>
        <h1 className="text-2xl sm:text-4xl font-extrabold">
          Trọn gói Lắp đặt Nhà Thông Minh Tuya
        </h1>
        <p className="text-sm sm:text-base text-brand-100 max-w-2xl">
          Đội ngũ kỹ thuật IOHOME khảo sát trực tiếp hiện trạng dây điện (có hoặc
          không có dây nguội), lên cấu hình tối ưu chi phí và bảo hành điện tử UID
          từng thiết bị.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {PACKAGES.map((pkg) => (
          <div
            key={pkg.name}
            className={`rounded-3xl p-6 flex flex-col justify-between gap-5 ${
              pkg.highlight
                ? "bg-white border-2 border-brand-600 shadow-lg"
                : "bg-white border border-slate-200 shadow-card"
            }`}
          >
            <div className="space-y-3">
              <span className="inline-block px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-bold">
                {pkg.badge}
              </span>
              <h2 className="text-lg font-extrabold text-slate-900">
                {pkg.name}
              </h2>
              <div className="text-2xl font-extrabold text-red-600">
                {pkg.price}
              </div>
              <ul className="space-y-2 pt-2">
                {pkg.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-slate-700">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <a
                href="#form-tu-van"
                className="block w-full text-center py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold transition"
              >
                Đăng ký khảo sát gói này
              </a>
              {pkg.external && (
                <a
                  href={pkg.external}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-orange-50 text-orange-700 text-xs font-bold hover:bg-orange-100"
                >
                  Xem thêm tại rental.iohome.vn
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Form đăng ký khảo sát & báo giá (tạo phiếu install + bắn Telegram) */}
      <div
        id="form-tu-van"
        className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 max-w-2xl mx-auto shadow-card space-y-4"
      >
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Đăng ký khảo sát & Báo giá miễn phí
          </h2>
          <p className="text-sm text-slate-500">
            Kỹ thuật viên IOHOME sẽ nhận thông báo ngay và gọi lại tư vấn trong 15
            phút.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Họ và tên *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Số điện thoại *"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
            />
          </div>
          <input
            required
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Địa chỉ công trình / Quận - Thành phố *"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
          />
          <textarea
            required
            rows={3}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Nhu cầu lắp đặt (VD: Chung cư 2PN muốn lắp 8 công tắc Zigbee + 1 khóa vân tay...)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-brand-500"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {loading ? "Đang gửi yêu cầu..." : "Gửi yêu cầu khảo sát lắp đặt"}
          </button>
        </form>

        {result.code && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              Đã tiếp nhận yêu cầu lắp đặt mã <b>{result.code}</b>! Kỹ thuật
              IOHOME sẽ sớm liên hệ với anh/chị. Hoặc{" "}
              <Link href="/san-pham" className="underline font-bold">
                xem thêm thiết bị tại đây
              </Link>
              .
            </div>
          </div>
        )}
        {result.error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {result.error}
          </div>
        )}
      </div>
    </div>
  );
}

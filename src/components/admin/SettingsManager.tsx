"use client";

import React, { useState } from "react";
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  QrCode,
  Save,
  Send,
  Truck,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Settings } from "@/types/database";
import { buildVietQrUrl, VIETNAM_BANKS } from "@/lib/vietqr";
import { isValidSecretKeyHex } from "@/lib/uid-cipher";
import { VnNumberInput } from "@/components/shared/VnNumberInput";

export function SettingsManager({
  initialSettings,
}: {
  initialSettings: Settings;
}) {
  const [form, setForm] = useState<Settings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [showUidKey, setShowUidKey] = useState(false);

  const uidKeyTrimmed = (form.uid_secret_key_hex || "").trim();
  const uidKeyValid =
    uidKeyTrimmed.length === 0 || isValidSecretKeyHex(uidKeyTrimmed);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (uidKeyTrimmed && !isValidSecretKeyHex(uidKeyTrimmed)) {
      setMsg("Lỗi: Secret Key UID phải gồm đúng 32 ký tự Hex (0-9, a-f).");
      return;
    }
    setSaving(true);
    setMsg("");
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("settings")
        .upsert({
          id: 1,
          hotline: form.hotline.trim(),
          zalo_url: form.zalo_url.trim(),
          address: form.address.trim(),
          flat_shipping_fee: Number(form.flat_shipping_fee || 0),
          freeship_threshold: Number(form.freeship_threshold || 0),
          bank_bin: form.bank_bin.trim(),
          bank_account: form.bank_account.trim(),
          bank_owner: form.bank_owner.trim().toUpperCase(),
          company_legal_name: (form.company_legal_name || "").trim(),
          company_tax_code: (form.company_tax_code || "").trim(),
          company_bank_bin: (form.company_bank_bin || form.bank_bin || "970422").trim(),
          company_bank_account: (form.company_bank_account || "").trim(),
          company_bank_owner: (form.company_bank_owner || "").trim().toUpperCase(),
          telegram_bot_token: form.telegram_bot_token?.trim() || null,
          telegram_chat_id: form.telegram_chat_id?.trim() || null,
          shipping_carrier_default: form.shipping_carrier_default || "manual",
          shipping_api_token: form.shipping_api_token?.trim() || null,
          shipping_shop_id: form.shipping_shop_id?.trim() || null,
          uid_secret_key_hex: uidKeyTrimmed || null,
          uid_auto_activate_days: Math.max(
            1,
            Math.min(90, Number(form.uid_auto_activate_days) || 7)
          ),
          smtp_host: form.smtp_host?.trim() || null,
          smtp_port: form.smtp_port ? Number(form.smtp_port) : 465,
          smtp_user: form.smtp_user?.trim() || null,
          smtp_pass: form.smtp_pass?.trim() || null,
          smtp_from: form.smtp_from?.trim() || null,
          cors_allowed_origins: form.cors_allowed_origins?.trim() || null,
          updated_at: new Date().toISOString(),
        });
      if (error) throw new Error(error.message);
      setMsg("Đã lưu toàn bộ cài đặt hệ thống thành công!");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Lỗi lưu cài đặt.");
    } finally {
      setSaving(false);
    }
  }

  const previewQr = form.bank_account
    ? buildVietQrUrl({
        bankBin: form.bank_bin,
        accountNo: form.bank_account,
        accountName: form.bank_owner,
        amount: 100000,
        addInfo: "IOHOME TEST",
      })
    : null;

  const previewCompanyQr = form.company_bank_account?.trim()
    ? buildVietQrUrl({
        bankBin: form.company_bank_bin || "970422",
        accountNo: form.company_bank_account.trim(),
        accountName: (form.company_bank_owner || form.company_legal_name || "").toUpperCase(),
        amount: 100000,
        addInfo: "IOHOME VAT TEST",
      })
    : null;

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Cài đặt chung IOHOME.VN
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Thông tin liên hệ, phí vận chuyển, tài khoản VietQR, Telegram Bot & API
          GHN/GHTK
        </p>
      </div>

      {/* Liên hệ */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="font-extrabold text-slate-900 text-sm">
          1. Thông tin Showroom & Liên hệ
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-600">Hotline</label>
            <input
              required
              value={form.hotline}
              onChange={(e) => setForm({ ...form, hotline: e.target.value })}
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Link Zalo OA / Kỹ thuật
            </label>
            <input
              required
              value={form.zalo_url}
              onChange={(e) => setForm({ ...form, zalo_url: e.target.value })}
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-600">
              Địa chỉ cửa hàng / kỹ thuật
            </label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Tài khoản VietQR */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-8 space-y-3">
          <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-brand-600" />
            2A. Tài khoản Cá nhân / Mặc định (VietQR không VAT)
          </h2>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Ngân hàng (Mã BIN)
            </label>
            <select
              value={form.bank_bin}
              onChange={(e) => setForm({ ...form, bank_bin: e.target.value })}
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {VIETNAM_BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name} — {b.bin}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600">
                Số tài khoản
              </label>
              <input
                required
                value={form.bank_account}
                onChange={(e) =>
                  setForm({ ...form, bank_account: e.target.value })
                }
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Tên chủ tài khoản (Không dấu)
              </label>
              <input
                required
                value={form.bank_owner}
                onChange={(e) =>
                  setForm({ ...form, bank_owner: e.target.value.toUpperCase() })
                }
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>
          </div>
        </div>
        <div className="md:col-span-4 text-center">
          {previewQr && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewQr}
                alt="Xem trước VietQR"
                className="w-40 mx-auto rounded-xl border border-slate-200"
              />
              <div className="text-[11px] text-slate-400 mt-1">
                Xem trước QR Cá nhân 100.000₫
              </div>
            </>
          )}
        </div>
      </div>

      {/* Tài khoản Ngân hàng Công ty (VAT / B2B) */}
      <div className="bg-white rounded-2xl border border-indigo-200 p-5 shadow-card grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-8 space-y-3">
          <div>
            <h2 className="font-extrabold text-indigo-900 text-sm flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-indigo-600" />
              2B. Tài khoản Ngân hàng Công ty (Phiếu thu Công ty / Có xuất VAT)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Khi tạo phiếu thu chọn <b>TK Công ty (VAT)</b>, hệ thống tự động
              đổi mã VietQR & thông tin thụ hưởng sang tài khoản này.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-600">
                Tên pháp nhân Công ty (hiển thị trên phiếu thu)
              </label>
              <input
                value={form.company_legal_name || ""}
                onChange={(e) =>
                  setForm({ ...form, company_legal_name: e.target.value })
                }
                placeholder="VD: CÔNG TY TNHH IOHOME VIỆT NAM"
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Mã số thuế (MST)
              </label>
              <input
                value={form.company_tax_code || ""}
                onChange={(e) =>
                  setForm({ ...form, company_tax_code: e.target.value })
                }
                placeholder="03xxxxxxxx"
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Ngân hàng Công ty (Mã BIN)
            </label>
            <select
              value={form.company_bank_bin || "970422"}
              onChange={(e) =>
                setForm({ ...form, company_bank_bin: e.target.value })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {VIETNAM_BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name} — {b.bin}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600">
                Số tài khoản Công ty
              </label>
              <input
                value={form.company_bank_account || ""}
                onChange={(e) =>
                  setForm({ ...form, company_bank_account: e.target.value })
                }
                placeholder="Nhập STK Công ty..."
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">
                Tên Chủ TK Công ty (IN HOA, không dấu)
              </label>
              <input
                value={form.company_bank_owner || ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    company_bank_owner: e.target.value.toUpperCase(),
                  })
                }
                placeholder="CONG TY TNHH IOHOME VIET NAM"
                className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>
          </div>
        </div>
        <div className="md:col-span-4 text-center">
          {previewCompanyQr ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewCompanyQr}
                alt="Xem trước VietQR Công ty"
                className="w-40 mx-auto rounded-xl border border-indigo-200"
              />
              <div className="text-[11px] text-indigo-600 font-semibold mt-1">
                Xem trước QR Công ty 100.000₫
              </div>
            </>
          ) : (
            <div className="p-4 rounded-xl bg-indigo-50/50 border border-dashed border-indigo-200 text-xs text-slate-500">
              Điền Số TK Công ty để xem trước mã VietQR Công ty
            </div>
          )}
        </div>
      </div>

      {/* Vận chuyển & GHN / GHTK */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
          <Truck className="w-4 h-4 text-emerald-600" />
          3. Phí vận chuyển & Kết nối API GHN / GHTK
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-600">
              Phí ship đồng giá (VNĐ)
            </label>
            <VnNumberInput
              value={form.flat_shipping_fee}
              onValueChange={(_, num) =>
                setForm({ ...form, flat_shipping_fee: num })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Ngưỡng Freeship (VNĐ)
            </label>
            <VnNumberInput
              value={form.freeship_threshold}
              onValueChange={(_, num) =>
                setForm({ ...form, freeship_threshold: num })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Đơn vị vận chuyển mặc định
            </label>
            <select
              value={form.shipping_carrier_default}
              onChange={(e) =>
                setForm({ ...form, shipping_carrier_default: e.target.value })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="manual">Tự tính đồng giá / Freeship</option>
              <option value="ghn">Giao Hàng Nhanh (GHN)</option>
              <option value="ghtk">Giao Hàng Tiết Kiệm (GHTK)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-600">
              API Token GHN / GHTK (tùy chọn)
            </label>
            <input
              type="password"
              value={form.shipping_api_token || ""}
              onChange={(e) =>
                setForm({ ...form, shipping_api_token: e.target.value })
              }
              placeholder="Nhập token API để bật đẩy đơn trực tiếp..."
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Shop ID (GHN)
            </label>
            <input
              value={form.shipping_shop_id || ""}
              onChange={(e) =>
                setForm({ ...form, shipping_shop_id: e.target.value })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Telegram Bot API */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
          <Send className="w-4 h-4 text-sky-600" />
          4. Thông báo tức thì qua Telegram Bot API
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-600">
              Telegram Bot Token
            </label>
            <input
              type="password"
              value={form.telegram_bot_token || ""}
              onChange={(e) =>
                setForm({ ...form, telegram_bot_token: e.target.value })
              }
              placeholder="123456:ABC-DEF..."
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Telegram Chat ID (nhóm nhận đơn & bảo hành)
            </label>
            <input
              value={form.telegram_chat_id || ""}
              onChange={(e) =>
                setForm({ ...form, telegram_chat_id: e.target.value })
              }
              placeholder="-100xxxxxxxxxx"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
        </div>
      </div>

      {/* 5. Secret Key mã hóa UID Mask12 / Unmask12 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-brand-600" />
            5. Mã hóa UID bảo hành (Mask12 / Unmask12) & Tự động kích hoạt
          </h2>
          {uidKeyTrimmed && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                uidKeyValid
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {uidKeyValid
                ? "32/32 ký tự Hex hợp lệ"
                : `${uidKeyTrimmed.length}/32 ký tự — Phải đúng 32 ký tự 0-9, a-f`}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Nhập đúng chuỗi 32 ký tự Hex (<code>SECRET_KEY_HEX</code>) giống file
          Excel tạo tem UID của IOHOME. Key được lưu bảo mật chỉ Admin xem được,
          không bao giờ lộ ra phía khách hàng.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-600">
              Secret Key UID (32 ký tự Hex: 0-9, a-f)
            </label>
            <div className="relative mt-1">
              <input
                type={showUidKey ? "text" : "password"}
                value={form.uid_secret_key_hex || ""}
                onChange={(e) =>
                  setForm({ ...form, uid_secret_key_hex: e.target.value })
                }
                placeholder="VD: 9f4c2b8e17a0d634f5e91b2c8a47d0e3"
                maxLength={32}
                className="w-full pl-3 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => setShowUidKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                title={showUidKey ? "Ẩn key" : "Hiện key"}
              >
                {showUidKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">
              Tự kích hoạt sau (ngày)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={form.uid_auto_activate_days ?? 7}
              onChange={(e) =>
                setForm({
                  ...form,
                  uid_auto_activate_days: Number(e.target.value) || 7,
                })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
            <div className="text-[11px] text-slate-400 mt-1">
              Mặc định 7 ngày nếu khách không tự kích hoạt
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-600">
            Tên miền được phép gọi chung API Bảo hành (CORS Whitelist — phân
            tách bằng dấu phẩy)
          </label>
          <textarea
            rows={2}
            value={form.cors_allowed_origins || ""}
            onChange={(e) =>
              setForm({ ...form, cors_allowed_origins: e.target.value })
            }
            placeholder="https://iohome.vn, https://aivision.io.vn, https://sefort.io.vn"
            className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
          />
          <div className="text-[11px] text-slate-400 mt-1">
            Cho phép website <b>aivision.io.vn</b> và <b>sefort.io.vn</b> dùng
            chung hệ thống tra cứu & kích hoạt OTP bảo hành từ IOHOME.
          </div>
        </div>
      </div>

      {/* 6. Email SMTP gửi OTP kích hoạt bảo hành */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
          <Mail className="w-4 h-4 text-emerald-600" />
          6. Cấu hình Email SMTP gửi mã OTP bảo hành (Zoho Mail / Gmail)
        </h2>
        <p className="text-xs text-slate-500">
          Dùng để gửi mã xác nhận OTP 6 chữ số khi khách tự kích hoạt bảo hành
          điện tử. Nếu bỏ trống, hệ thống tự lấy theo biến môi trường{" "}
          <code>SMTP_*</code> trên Vercel.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-600">SMTP Host</label>
            <input
              value={form.smtp_host || ""}
              onChange={(e) => setForm({ ...form, smtp_host: e.target.value })}
              placeholder="smtp.zoho.com hoặc smtp.gmail.com"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">SMTP Port</label>
            <input
              type="number"
              value={form.smtp_port ?? 465}
              onChange={(e) =>
                setForm({ ...form, smtp_port: Number(e.target.value) || 465 })
              }
              placeholder="465"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Email gửi (SMTP User)
            </label>
            <input
              type="email"
              value={form.smtp_user || ""}
              onChange={(e) => setForm({ ...form, smtp_user: e.target.value })}
              placeholder="support@iohome.vn"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Mật khẩu ứng dụng (App Password)
            </label>
            <input
              type="password"
              value={form.smtp_pass || ""}
              onChange={(e) => setForm({ ...form, smtp_pass: e.target.value })}
              placeholder="••••••••••••"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Tên người gửi (From)
            </label>
            <input
              value={form.smtp_from || ""}
              onChange={(e) => setForm({ ...form, smtp_from: e.target.value })}
              placeholder='"IOHOME.VN" <support@iohome.vn>'
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-semibold ${
            msg.startsWith("Lỗi")
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {msg}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm inline-flex items-center gap-2 shadow"
      >
        <Save className="w-4 h-4" />
        {saving ? "Đang lưu cài đặt..." : "Lưu tất cả cài đặt"}
      </button>
    </form>
  );
}

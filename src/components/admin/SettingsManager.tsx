"use client";

import React, { useState } from "react";
import { QrCode, Save, Send, Truck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Settings } from "@/types/database";
import { buildVietQrUrl, VIETNAM_BANKS } from "@/lib/vietqr";

export function SettingsManager({
  initialSettings,
}: {
  initialSettings: Settings;
}) {
  const [form, setForm] = useState<Settings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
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
          bank_owner: form.bank_owner.trim(),
          telegram_bot_token: form.telegram_bot_token?.trim() || null,
          telegram_chat_id: form.telegram_chat_id?.trim() || null,
          shipping_carrier_default: form.shipping_carrier_default || "manual",
          shipping_api_token: form.shipping_api_token?.trim() || null,
          shipping_shop_id: form.shipping_shop_id?.trim() || null,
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
            2. Ngân hàng nhận tiền VietQR động (img.vietqr.io)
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
                  setForm({ ...form, bank_owner: e.target.value })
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
                Xem trước QR 100.000₫
              </div>
            </>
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
            <input
              type="number"
              min={0}
              value={form.flat_shipping_fee}
              onChange={(e) =>
                setForm({ ...form, flat_shipping_fee: Number(e.target.value) })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              Ngưỡng Freeship (VNĐ)
            </label>
            <input
              type="number"
              min={0}
              value={form.freeship_threshold}
              onChange={(e) =>
                setForm({ ...form, freeship_threshold: Number(e.target.value) })
              }
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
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

      {msg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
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

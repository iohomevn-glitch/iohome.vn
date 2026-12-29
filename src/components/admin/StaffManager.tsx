"use client";

import React, { useEffect, useState } from "react";
import { Shield, UserPlus, Wrench } from "lucide-react";

interface StaffMember {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: "admin" | "technician";
  is_active: boolean;
  created_at: string;
}

export function StaffManager() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"technician" | "admin">("technician");
  const [msg, setMsg] = useState("");

  async function loadStaff() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/staff");
      const data = await res.json();
      if (res.ok) setStaff(data.staff || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStaff();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          phone,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tạo nhân sự thất bại.");
      setEmail("");
      setPassword("");
      setFullName("");
      setPhone("");
      setMsg(`Đã tạo tài khoản ${data.email} (${data.role}) thành công!`);
      await loadStaff();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Lỗi tạo nhân sự.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(m: StaffMember) {
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id, is_active: !m.is_active }),
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error);
    setStaff((prev) =>
      prev.map((x) => (x.id === m.id ? { ...x, is_active: !m.is_active } : x))
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Quản lý Nhân sự & Kỹ thuật viên
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Tài khoản Kỹ thuật viên (technician) đăng nhập /admin sẽ tự chuyển
          thẳng về giao diện mobile /admin/tickets và chỉ thấy phiếu của mình
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3"
      >
        <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
          <UserPlus className="w-4 h-4 text-brand-600" />
          Tạo tài khoản Kỹ thuật viên / Admin mới
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Họ và tên *"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            placeholder="Số điện thoại"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "technician" | "admin")
            }
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="technician">Thợ / Kỹ thuật viên (technician)</option>
            <option value="admin">Admin / Chủ shop (admin)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            required
            type="email"
            placeholder="Email đăng nhập *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder="Mật khẩu (tối thiểu 6 ký tự) *"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-50"
        >
          {saving ? "Đang tạo..." : "Tạo tài khoản"}
        </button>

        {msg && (
          <p className="text-xs font-semibold text-brand-700 bg-brand-50 rounded-xl px-3 py-2">
            {msg}
          </p>
        )}
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-card">
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Đang tải danh sách nhân sự...
          </div>
        ) : (
          staff.map((m) => (
            <div
              key={m.id}
              className="p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    m.role === "admin"
                      ? "bg-brand-100 text-brand-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {m.role === "admin" ? (
                    <Shield className="w-5 h-5" />
                  ) : (
                    <Wrench className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="font-bold text-slate-900">
                    {m.full_name}{" "}
                    <span className="text-xs font-mono text-slate-500 uppercase">
                      ({m.role})
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {m.email} {m.phone ? `• ${m.phone}` : ""}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleActive(m)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                  m.is_active
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {m.is_active ? "Đang hoạt động (Bấm để khóa)" : "Đã khóa (Bấm mở lại)"}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

import nodemailer from "nodemailer";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

interface ResolvedSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

async function resolveSmtpConfig(): Promise<ResolvedSmtpConfig | null> {
  let dbCfg: {
    smtp_host?: string | null;
    smtp_port?: number | null;
    smtp_user?: string | null;
    smtp_pass?: string | null;
    smtp_from?: string | null;
  } | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = createSupabaseAdminClient();
      const { data } = await supabase
        .from("settings")
        .select("smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from")
        .eq("id", 1)
        .single();
      dbCfg = data;
    } catch {
      // Fallback sang biến môi trường nếu chưa có cột SMTP
    }
  }

  const host = (dbCfg?.smtp_host || process.env.SMTP_HOST || "").trim();
  const user = (dbCfg?.smtp_user || process.env.SMTP_USER || "").trim();
  const pass = (dbCfg?.smtp_pass || process.env.SMTP_PASS || "").trim();
  const port = Number(dbCfg?.smtp_port || process.env.SMTP_PORT || 465);
  const secure =
    dbCfg?.smtp_port !== undefined && dbCfg?.smtp_port !== null
      ? Number(dbCfg.smtp_port) === 465
      : process.env.SMTP_SECURE !== "false" && port === 465;
  const from = (
    dbCfg?.smtp_from ||
    process.env.SMTP_FROM ||
    (user ? `"IOHOME.VN" <${user}>` : "")
  ).trim();

  if (!host || !user || !pass) return null;
  return { host, port, secure, user, pass, from };
}

export async function sendEmailDirect(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; configured: boolean; error?: string }> {
  const cfg = await resolveSmtpConfig();
  if (!cfg) {
    return {
      ok: false,
      configured: false,
      error:
        "Hệ thống chưa cấu hình tài khoản Email SMTP (Zoho/Gmail). Vui lòng liên hệ Admin cấu hình tại /admin/settings.",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
    });

    await transporter.sendMail({
      from: cfg.from,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });
    return { ok: true, configured: true };
  } catch (err) {
    console.error("[SMTP] Gửi email thất bại:", err);
    return {
      ok: false,
      configured: true,
      error:
        err instanceof Error ? err.message : "Không thể gửi email qua SMTP.",
    };
  }
}

export async function sendOptionalAdminEmail(params: {
  subject: string;
  html: string;
  to?: string;
}): Promise<boolean> {
  const to = params.to || process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) return false;
  const res = await sendEmailDirect({
    to,
    subject: params.subject,
    html: params.html,
  });
  return res.ok;
}

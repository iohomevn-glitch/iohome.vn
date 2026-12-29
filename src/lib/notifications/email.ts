import nodemailer from "nodemailer";

export async function sendOptionalAdminEmail(params: {
  subject: string;
  html: string;
  to?: string;
}): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const to = params.to || process.env.ADMIN_NOTIFY_EMAIL;

  if (!host || !user || !pass || !to) {
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 465),
      secure: process.env.SMTP_SECURE !== "false",
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || `"IOHOME.VN" <${user}>`,
      to,
      subject: params.subject,
      html: params.html,
    });
    return true;
  } catch (err) {
    console.error("[SMTP] Gửi email thất bại:", err);
    return false;
  }
}

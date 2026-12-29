import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface TelegramConfig {
  botToken: string;
  chatId: string;
}

async function resolveTelegramConfig(): Promise<TelegramConfig | null> {
  try {
    const supabase = createSupabaseAdminClient();
    const { data } = await supabase
      .from("settings")
      .select("telegram_bot_token, telegram_chat_id")
      .eq("id", 1)
      .single();

    const botToken = data?.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN;
    const chatId = data?.telegram_chat_id || process.env.TELEGRAM_CHAT_ID;
    if (!botToken || !chatId) return null;
    return { botToken, chatId };
  } catch {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!botToken || !chatId) return null;
    return { botToken, chatId };
  }
}

export async function sendTelegramNotification(messageHtml: string): Promise<boolean> {
  const cfg = await resolveTelegramConfig();
  if (!cfg) return false;

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${cfg.botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: cfg.chatId,
          text: messageHtml,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      }
    );
    return res.ok;
  } catch (err) {
    console.error("[Telegram] Gửi thông báo thất bại:", err);
    return false;
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

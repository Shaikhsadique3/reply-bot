import { logger } from "../lib/logger";

export async function sendTelegramNotification(
  botToken: string,
  chatId: string,
  message: string
): Promise<void> {
  try {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      logger.warn({ status: res.status, body }, "Telegram notification failed");
    } else {
      logger.info("Telegram notification sent");
    }
  } catch (err) {
    logger.warn({ err }, "Could not send Telegram notification");
  }
}

export function buildReplyNotificationMessage(opts: {
  author: string;
  tweetContent: string;
  replyContent: string;
  tweetUrl?: string | null;
  source: "proactive" | "reply_back";
}): string {
  const emoji = opts.source === "reply_back" ? "💬" : "🎯";
  const label = opts.source === "reply_back" ? "Someone replied to your tweet!" : "New reply opportunity!";
  const urlLine = opts.tweetUrl ? `\n🔗 <a href="${opts.tweetUrl}">Open tweet</a>` : "";
  return (
    `${emoji} <b>${label}</b>\n\n` +
    `<b>@${opts.author}</b> wrote:\n` +
    `<i>"${opts.tweetContent.slice(0, 200)}${opts.tweetContent.length > 200 ? "…" : ""}"</i>\n\n` +
    `✍️ <b>Suggested reply:</b>\n` +
    `<i>"${opts.replyContent}"</i>` +
    urlLine +
    `\n\n📱 Open your dashboard to copy &amp; post it.`
  );
}

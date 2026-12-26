/**
 * Production: tells Telegram where to deliver bot messages.
 *
 *   npm run telegram:webhook             set it to NEXT_PUBLIC_APP_URL/api/telegram/webhook
 *   npm run telegram:webhook -- --info   show the current setting
 *   npm run telegram:webhook -- --delete remove it (e.g. to use npm run telegram:dev locally)
 *
 * Telegram only delivers to a public HTTPS address, so run this after the site is live.
 */
try {
  process.loadEnvFile(".env");
} catch {
  console.error("Could not read .env — run this from the project folder.");
  process.exit(1);
}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = process.env.NEXT_PUBLIC_APP_URL;
if (!token || !secret) {
  console.error("TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET must be set in .env.");
  process.exit(1);
}

const api = (method, body) =>
  fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).then((r) => r.json());

const arg = process.argv[2];

if (arg === "--info") {
  const { result } = await api("getWebhookInfo");
  console.log({
    url: result.url || "(none — use npm run telegram:dev locally)",
    pending_updates: result.pending_update_count,
    last_error: result.last_error_message ?? null,
  });
} else if (arg === "--delete") {
  const res = await api("deleteWebhook");
  console.log(res.ok ? "Webhook removed." : `Failed: ${res.description}`);
} else {
  if (!appUrl || !appUrl.startsWith("https://") || /localhost|127\.0\.0\.1/.test(appUrl)) {
    console.error("NEXT_PUBLIC_APP_URL must be your public https:// address (not localhost).");
    console.error("For local development run `npm run telegram:dev` instead.");
    process.exit(1);
  }
  const url = `${new URL(appUrl).origin}/api/telegram/webhook`;
  const res = await api("setWebhook", { url, secret_token: secret, allowed_updates: ["message", "callback_query", "my_chat_member"], drop_pending_updates: false });
  console.log(res.ok ? `Webhook set: ${url}` : `Failed: ${res.description}`);
  await api("setMyCommands", {
    commands: [
      { command: "start", description: "Connect or check your Explore account" },
      { command: "disconnect", description: "Disconnect this Telegram from Explore" },
    ],
  });
}

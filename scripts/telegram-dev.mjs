/**
 * Local development only: makes the Telegram bot work without a public HTTPS address.
 *
 * Telegram cannot reach http://localhost, so instead of a webhook this script asks
 * Telegram for new messages (long polling) and hands each one to the site's own
 * webhook route, exactly as Telegram would in production.
 *
 * You normally DON'T need this any more: `npm run dev` now does the same thing by itself
 * (instrumentation.ts → lib/telegram-dev-poller.ts). Use this only with TELEGRAM_DEV_POLLING=off,
 * or to watch the bot on its own.
 *
 * In production use `npm run telegram:webhook` instead and do not run this.
 */
try {
  process.loadEnvFile(".env");
} catch {
  console.error("Could not read .env — run this from the project folder.");
  process.exit(1);
}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const site = (process.env.TELEGRAM_DEV_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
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

const me = await api("getMe");
if (!me.ok) {
  console.error("Telegram rejected the bot token:", me.description);
  process.exit(1);
}
const hook = await api("getWebhookInfo");
if (hook.result?.url) {
  console.error(`This bot has a webhook set (${new URL(hook.result.url).origin}), so Telegram sends messages there.`);
  console.error("Stop here, or remove it first with: npm run telegram:webhook -- --delete");
  process.exit(1);
}

console.log(`Telegram bot @${me.result.username} → ${site}/api/telegram/webhook`);
console.log("Waiting for messages… (Ctrl+C to stop)");

let offset = 0;
let stopping = false;
// Messages sent while this script wasn't running pile up at Telegram. Answering every one
// (someone pressing Start 7 times) would flood the chat, so the first batch keeps only the
// newest message per chat, and only if it's recent enough to still matter.
let firstBatch = true;
const BACKLOG_MAX_AGE_S = 30 * 60;

function keepFromBacklog(updates) {
  const now = Math.floor(Date.now() / 1000);
  const newestPerChat = new Map();
  for (const update of updates) {
    const message = update.message ?? update.callback_query?.message;
    const date = update.message?.date ?? 0; // old button presses are always stale
    if (!message || now - date > BACKLOG_MAX_AGE_S) continue;
    newestPerChat.set(message.chat.id, update.update_id);
  }
  const keep = new Set(newestPerChat.values());
  const skipped = updates.length - keep.size;
  if (skipped > 0) {
    console.log(`Skipped ${skipped} old message${skipped === 1 ? "" : "s"} sent while this wasn't running (answering only the latest per chat).`);
  }
  return updates.filter((u) => keep.has(u.update_id));
}
process.on("SIGINT", () => {
  stopping = true;
  console.log("\nStopped.");
  process.exit(0);
});

while (!stopping) {
  let updates;
  try {
    updates = await api("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query", "my_chat_member"] });
  } catch (error) {
    console.error("Could not reach Telegram, retrying in 5 s:", error.message);
    await new Promise((r) => setTimeout(r, 5000));
    continue;
  }
  if (!updates.ok) {
    if (updates.error_code === 409) {
      console.error("Another program is already reading the bot's messages — npm run dev does this by itself now, so this terminal isn't needed. Closing.");
      process.exit(0);
    }
    console.error("Telegram error:", updates.description);
    await new Promise((r) => setTimeout(r, 5000));
    continue;
  }

  const batch = firstBatch ? keepFromBacklog(updates.result) : updates.result;
  if (updates.result.length) offset = updates.result[updates.result.length - 1].update_id + 1;
  firstBatch = false;

  for (const update of batch) {
    const text = update.message?.text ?? (update.callback_query ? `button: ${update.callback_query.data?.split(":").slice(0, 2).join(":") ?? "?"}` : "(no text)");
    const label = text.startsWith("/start ") ? "/start <link code>" : text.slice(0, 60);
    try {
      const res = await fetch(`${site}/api/telegram/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
        body: JSON.stringify(update),
      });
      console.log(`${new Date().toLocaleTimeString()}  ${label}  → ${res.status}`);
    } catch (error) {
      console.error(`${new Date().toLocaleTimeString()}  ${label}  → site not reachable (${error.message}). Is npm run dev running?`);
    }
  }
}

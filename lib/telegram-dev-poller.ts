/**
 * Local development only: runs inside `npm run dev` so the Telegram bot works on localhost
 * without a second terminal.
 *
 * Telegram can't reach http://localhost, so instead of a webhook this asks Telegram for new
 * messages (long polling) and hands each one to the site's own /api/telegram/webhook route,
 * exactly as Telegram does in production. Production uses `npm run telegram:webhook` instead.
 *
 * Turn it off with TELEGRAM_DEV_POLLING=off in .env (e.g. to run `npm run telegram:dev` by hand).
 */

type Update = {
  update_id: number;
  message?: { date: number; text?: string; chat: { id: number } };
  callback_query?: { data?: string; message?: { chat: { id: number } } };
};

const BACKLOG_MAX_AGE_S = 30 * 60;
const LOG = "[telegram]";

const BOT_COMMANDS = [
  { command: "start", description: "Connect or check your Explore account" },
  { command: "disconnect", description: "Disconnect this Telegram from Explore" },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

declare global {
  // eslint-disable-next-line no-var
  var __telegramDevPoller: boolean | undefined;
}

export function startTelegramDevPoller() {
  if (globalThis.__telegramDevPoller) return; // once per dev server, even if this module reloads
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) return; // Telegram isn't set up: nothing to do, and nothing to complain about
  if (/^(off|false|0|no)$/i.test(process.env.TELEGRAM_DEV_POLLING ?? "")) {
    console.log(`${LOG} Automatic bot polling is off (TELEGRAM_DEV_POLLING). Run npm run telegram:dev if you need the bot.`);
    return;
  }
  globalThis.__telegramDevPoller = true;
  void run(token, secret).catch((error) => {
    globalThis.__telegramDevPoller = false;
    console.error(`${LOG} Stopped:`, error instanceof Error ? error.message : error);
  });
}

async function run(token: string, secret: string) {
  const site = (process.env.TELEGRAM_DEV_SITE_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, "");
  const webhookUrl = `${site}/api/telegram/webhook`;

  const api = async (method: string, body: object, timeoutMs = 15_000) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return (await res.json()) as { ok: boolean; result?: unknown; description?: string; error_code?: number };
  };

  // Check the bot once; retry quietly if the internet isn't up yet.
  let username: string | null = null;
  for (let attempt = 0; !username; attempt++) {
    try {
      const me = await api("getMe", {});
      if (!me.ok) {
        console.error(`${LOG} Telegram rejected TELEGRAM_BOT_TOKEN (${me.description}). The bot won't answer until it's fixed in .env.`);
        globalThis.__telegramDevPoller = false;
        return;
      }
      username = (me.result as { username: string }).username;
    } catch {
      if (attempt === 0) console.warn(`${LOG} Can't reach Telegram yet, retrying…`);
      await sleep(Math.min(30_000, 5_000 * (attempt + 1)));
    }
  }

  // The "Menu" button in the chat: Start and Disconnect.
  await api("setMyCommands", { commands: BOT_COMMANDS }).catch(() => null);

  const hook = await api("getWebhookInfo", {}).catch(() => null);
  const hookUrl = (hook?.result as { url?: string } | undefined)?.url;
  if (hookUrl) {
    console.warn(
      `${LOG} @${username} has a webhook set (${new URL(hookUrl).origin}), so Telegram sends messages there, not here. ` +
        "To use the bot locally, remove it with: npm run telegram:webhook -- --delete"
    );
    globalThis.__telegramDevPoller = false;
    return;
  }

  console.log(`${LOG} Bot @${username} is live → ${webhookUrl} (no second terminal needed)`);

  let offset = 0;
  let firstBatch = true;
  let skip = new Set<number>();
  let conflictNoted = false;

  while (true) {
    let response: Awaited<ReturnType<typeof api>>;
    try {
      response = await api("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query", "my_chat_member"] }, 40_000);
    } catch {
      await sleep(5_000); // offline for a moment; try again
      continue;
    }
    if (!response.ok) {
      if (response.error_code === 409) {
        // Something else is reading the bot's messages, usually `npm run telegram:dev` left open.
        if (!conflictNoted) {
          console.warn(`${LOG} Another program is reading @${username}'s messages (is npm run telegram:dev still open? You can close it). Waiting…`);
          conflictNoted = true;
        }
        await sleep(15_000);
      } else {
        console.error(`${LOG} Telegram error: ${response.description}`);
        await sleep(5_000);
      }
      continue;
    }
    if (conflictNoted) {
      console.log(`${LOG} Bot @${username} is live again.`);
      conflictNoted = false;
    }

    const updates = (response.result as Update[]) ?? [];
    if (firstBatch) {
      skip = backlogToSkip(updates);
      firstBatch = false;
    }

    for (const update of updates) {
      if (skip.delete(update.update_id)) {
        offset = update.update_id + 1;
        continue;
      }
      const label = describe(update);
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
          body: JSON.stringify(update),
          cache: "no-store",
          signal: AbortSignal.timeout(60_000), // the first request compiles the route, which can take a while
        });
        console.log(`${LOG} ${label} → ${res.status}`);
        offset = update.update_id + 1;
      } catch {
        // The site isn't answering yet (still starting): keep this message and try again shortly.
        await sleep(3_000);
        break;
      }
    }
  }
}

/**
 * Messages sent while the site wasn't running pile up at Telegram. Answering every one
 * (someone pressing Start 7 times) would flood the chat, so keep only the newest message
 * per chat, and only if it is recent enough to still matter.
 */
function backlogToSkip(updates: Update[]) {
  const now = Math.floor(Date.now() / 1000);
  const newestPerChat = new Map<number, number>();
  for (const update of updates) {
    const date = update.message?.date ?? 0; // old button presses are always stale
    const chatId = update.message?.chat.id;
    if (chatId === undefined || now - date > BACKLOG_MAX_AGE_S) continue;
    newestPerChat.set(chatId, update.update_id);
  }
  const keep = new Set(newestPerChat.values());
  const skip = new Set(updates.map((u) => u.update_id).filter((id) => !keep.has(id)));
  if (skip.size > 0) {
    console.log(`${LOG} Skipped ${skip.size} old message${skip.size === 1 ? "" : "s"} sent while the site was off (answering only the latest per chat).`);
  }
  return skip;
}

function describe(update: Update) {
  if (update.callback_query) return `button ${update.callback_query.data?.split(":").slice(0, 2).join(":") ?? "?"}`;
  const text = update.message?.text;
  if (!text) return "(photo / contact / other)";
  return text.startsWith("/start ") ? "/start <link code>" : text.slice(0, 60);
}

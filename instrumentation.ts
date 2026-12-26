/** Runs once when the Next.js server starts. */
export async function register() {
  // Local development: start the Telegram bot inside `npm run dev` (see lib/telegram-dev-poller.ts).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "development") {
    const { startTelegramDevPoller } = await import("./lib/telegram-dev-poller");
    startTelegramDevPoller();
  }
}

import { createHash } from "node:crypto";
import { format } from "date-fns";

import { prisma } from "@/lib/db";
import { getAppUrl } from "@/lib/payments";

export function hashTelegramLinkCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export function getTelegramBotUsername() {
  return process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "") ?? null;
}

export function hasTelegramBotConfig() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_WEBHOOK_SECRET);
}

export interface TelegramMessageOptions {
  /** Text uses Telegram HTML (<b>, <i>, <code>); escape user data with escapeTelegramHtml. */
  html?: boolean;
  /** A link button under the message. Telegram only accepts public http(s) URLs (not localhost). */
  button?: { text: string; url: string };
  /** Raw Telegram reply_markup (custom keyboards, remove_keyboard). Takes precedence over button. */
  replyMarkup?: Record<string, unknown>;
}

export function escapeTelegramHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Telegram rejects buttons that point at localhost or private addresses. */
function isButtonUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return (protocol === "https:" || protocol === "http:") &&
      !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[::1\])/.test(hostname);
  } catch {
    return false;
  }
}

/**
 * Disconnects whichever account this chat belongs to, exactly like Disconnect on the website.
 * Used when someone blocks / stops the bot, sends /disconnect, or Telegram refuses delivery
 * because they blocked it (or deleted their account): the website then shows "Connect
 * Telegram" again instead of a "Connected" badge that silently receives nothing.
 * Staff who disconnect get their login approvals through the Boss, as on the website.
 */
const UNREACHABLE = /bot was blocked by the user|user is deactivated|bot can't initiate conversation/i;

export async function forgetTelegramChat(chatId: string) {
  const user = await prisma.user.findUnique({ where: { telegramChatId: chatId }, select: { id: true } });
  if (!user) return false;
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { telegramChatId: null, telegramDisplayName: null },
    }),
    prisma.telegramLinkCode.deleteMany({ where: { userId: user.id } }),
  ]);
  return true;
}

async function failedSend(chatId: string, response: Response, description: string | undefined, what: string): Promise<never> {
  if (response.status === 403 && description && UNREACHABLE.test(description)) {
    await forgetTelegramChat(chatId).catch((error) => console.error("Could not disconnect a blocked Telegram chat:", error));
  }
  throw new Error(`Telegram could not send the ${what}: ${description ?? response.statusText}`);
}

export async function sendTelegramMessage(chatId: string, text: string, options: TelegramMessageOptions = {}) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Telegram bot token is not configured.");
  const numericChatId = Number(chatId);
  if (!Number.isSafeInteger(numericChatId)) throw new Error("Telegram chat ID is invalid.");

  const body: Record<string, unknown> = { chat_id: numericChatId, text, disable_web_page_preview: true };
  if (options.html) body.parse_mode = "HTML";
  if (options.replyMarkup) {
    body.reply_markup = options.replyMarkup;
  } else if (options.button && isButtonUrl(options.button.url)) {
    body.reply_markup = { inline_keyboard: [[{ text: options.button.text, url: options.button.url }]] };
  }

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json() as { ok?: boolean; description?: string };
  if (!response.ok || !result.ok) return failedSend(chatId, response, result.description, "message");
}

/** Calls any Bot API method with a JSON body; throws with Telegram's reason on failure. */
export async function callTelegramApi<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Telegram bot token is not configured.");
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const result = (await response.json()) as { ok?: boolean; description?: string; result?: T };
  if (!response.ok || !result.ok) throw new Error(`Telegram ${method} failed: ${result.description ?? response.statusText}`);
  return result.result as T;
}

/** Sends a JPEG with an HTML caption (max 1024 characters) and optional inline buttons. */
export async function sendTelegramPhoto(
  chatId: string,
  photo: Blob,
  caption: string,
  replyMarkup?: Record<string, unknown>
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Telegram bot token is not configured.");
  const numericChatId = Number(chatId);
  if (!Number.isSafeInteger(numericChatId)) throw new Error("Telegram chat ID is invalid.");

  const form = new FormData();
  form.set("chat_id", String(numericChatId));
  form.set("photo", photo, "login.jpg");
  form.set("caption", caption);
  form.set("parse_mode", "HTML");
  if (replyMarkup) form.set("reply_markup", JSON.stringify(replyMarkup));

  const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: "POST",
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const result = (await response.json()) as { ok?: boolean; description?: string };
  if (!response.ok || !result.ok) throw new Error(`Telegram could not send the photo: ${result.description ?? response.statusText}`);
}

type TelegramPhotoSize = { file_id: string; width: number; height: number; file_size?: number };
type TelegramSentMessage = {
  message_id: number;
  photo?: TelegramPhotoSize[];
  voice?: { file_id: string; duration: number; mime_type?: string };
};

/** What we keep about a photo or voice note: Telegram stores the file itself. */
export type TelegramMedia = {
  fileId: string;
  mime: string;
  duration: number | null;
  width: number | null;
  height: number | null;
};

/** The largest size Telegram made of a photo (it keeps several). */
export function largestPhoto(sizes: TelegramPhotoSize[]) {
  return sizes.reduce((best, size) => (size.width * size.height > best.width * best.height ? size : best), sizes[0]);
}

/**
 * Uploads a photo or a voice note to a chat (plain-text caption) and returns Telegram's file
 * reference, so the admin inbox can show it later without storing the file ourselves.
 * Voice notes must be OGG/Opus, MP3 or M4A for Telegram to show them as playable voice.
 */
export async function sendTelegramFile(
  chatId: string,
  kind: "photo" | "voice",
  file: Blob,
  options: { filename: string; caption?: string; duration?: number }
): Promise<{ messageId: number; media: TelegramMedia }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Telegram bot token is not configured.");
  const numericChatId = Number(chatId);
  if (!Number.isSafeInteger(numericChatId)) throw new Error("Telegram chat ID is invalid.");

  const form = new FormData();
  form.set("chat_id", String(numericChatId));
  form.set(kind, file, options.filename);
  if (options.caption) form.set("caption", options.caption.slice(0, 1024));
  if (kind === "voice" && options.duration) form.set("duration", String(Math.round(options.duration)));

  const response = await fetch(`https://api.telegram.org/bot${token}/${kind === "photo" ? "sendPhoto" : "sendVoice"}`, {
    method: "POST",
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  const result = (await response.json()) as { ok?: boolean; description?: string; result?: TelegramSentMessage };
  if (!response.ok || !result.ok || !result.result) return failedSend(chatId, response, result.description, kind);
  const sent = result.result;
  if (kind === "photo" && sent.photo?.length) {
    const photo = largestPhoto(sent.photo);
    return { messageId: sent.message_id, media: { fileId: photo.file_id, mime: "image/jpeg", duration: null, width: photo.width, height: photo.height } };
  }
  if (kind === "voice" && sent.voice) {
    return {
      messageId: sent.message_id,
      media: { fileId: sent.voice.file_id, mime: sent.voice.mime_type ?? "audio/ogg", duration: sent.voice.duration, width: null, height: null },
    };
  }
  throw new Error(`Telegram accepted the ${kind} but returned no file.`);
}

/** Downloads a file Telegram holds for the bot (up to 20 MB, Telegram's limit for bots). */
export async function downloadTelegramFile(fileId: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Telegram bot token is not configured.");
  const file = await callTelegramApi<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!file.file_path) throw new Error("Telegram has no download for this file.");
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Telegram file download failed (${response.status}).`);
  return { bytes: new Uint8Array(await response.arrayBuffer()), path: file.file_path };
}

/** The site's public address for links in messages; never throws. */
function siteUrl(path: string) {
  try {
    return new URL(path, getAppUrl()).toString();
  } catch {
    const fallback = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000";
    return new URL(path, fallback).toString();
  }
}

const money = (cents: number, currency = "USD") =>
  `${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

/** The paid booking as a Telegram ticket message (HTML), or null if it is not paid. */
export async function buildTelegramInvoice(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      tour: { select: { title: true, durationDays: true, destination: { select: { name: true } }, country: { select: { name: true } } } },
      tourDate: { select: { startDate: true, endDate: true } },
      travelerDetails: { select: { fullName: true }, orderBy: { fullName: "asc" } },
      paymentAttempts: {
        where: { status: "APPROVED" },
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: { amount: true, currency: true, provider: true },
      },
    },
  });
  if (!booking || booking.paymentStatus !== "PAID") return null;

  const e = escapeTelegramHtml;
  const ticketUrl = siteUrl(`/account/bookings/${booking.id}`);
  const invoiceUrl = siteUrl(`/account/bookings/${booking.id}/invoice`);
  const payment = booking.paymentAttempts[0];
  const travelers = booking.travelerDetails.map((t) => t.fullName).filter(Boolean);
  const dates = `${format(booking.tourDate.startDate, "EEE, MMM d, yyyy")} – ${format(booking.tourDate.endDate, "EEE, MMM d, yyyy")}`;

  const message = [
    "🎫 <b>YOUR TOUR TICKET — EXPLORE TRAVEL</b>",
    "✅ Payment confirmed",
    "",
    `<b>Booking ref:</b> <code>${e(booking.reference)}</code>`,
    `<b>Tour:</b> ${e(booking.tour.title)}`,
    `📍 ${e(booking.tour.destination.name)}, ${e(booking.tour.country.name)}`,
    `📅 ${dates} (${booking.tour.durationDays} ${booking.tour.durationDays === 1 ? "day" : "days"})`,
    `👥 ${booking.travelers} ${booking.travelers === 1 ? "traveler" : "travelers"}${travelers.length ? `: ${e(travelers.join(", "))}` : ""}`,
    `💵 Paid: <b>${money(payment?.amount ?? booking.totalPrice, payment?.currency ?? "USD")}</b>`,
    "",
    "Show this ticket or your booking reference to your guide on the first day.",
    `Ticket: ${e(ticketUrl)}`,
    `Invoice: ${e(invoiceUrl)}`,
    "",
    "<i>Questions? Reply here and our team will answer.</i>",
  ].join("\n");

  return { booking, message, html: true as const, button: { text: "🎫 View my ticket", url: ticketUrl } };
}

export type TicketDelivery = "sent" | "already-sent" | "not-connected" | "unpaid" | "not-configured" | "failed";

/**
 * Sends a paid booking's ticket to the customer's connected Telegram, once.
 * Safe to call many times and from many places: only the first call sends.
 */
export async function deliverTicketToTelegram(bookingId: string): Promise<TicketDelivery> {
  if (!hasTelegramBotConfig()) return "not-configured";

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, paymentStatus: true, telegramInvoiceSentAt: true, user: { select: { telegramChatId: true } } },
  });
  if (!booking || booking.paymentStatus !== "PAID") return "unpaid";
  const chatId = booking.user.telegramChatId;
  if (!chatId) return "not-connected";
  if (booking.telegramInvoiceSentAt) return "already-sent";

  // Claim the send first, so two payment callbacks at once cannot both send it.
  const claimedAt = new Date();
  const claim = await prisma.booking.updateMany({
    where: { id: booking.id, telegramInvoiceSentAt: null },
    data: { telegramInvoiceSentAt: claimedAt },
  });
  if (claim.count !== 1) return "already-sent";

  try {
    const ticket = await buildTelegramInvoice(booking.id);
    if (!ticket) throw new Error("Booking is no longer paid.");
    await sendTelegramMessage(chatId, ticket.message, ticket);
    return "sent";
  } catch (error) {
    await prisma.booking.updateMany({
      where: { id: booking.id, telegramInvoiceSentAt: claimedAt },
      data: { telegramInvoiceSentAt: null },
    });
    console.error(`Could not send Telegram ticket for booking ${booking.id}:`, error);
    return "failed";
  }
}

/**
 * Ticket delivery after a payment; never throws, so it can't break the payment flow.
 * Awaited by callers on purpose: on serverless hosting (Vercel) work left running after
 * the response may be frozen and never finish, so the ticket would silently not arrive.
 * Telegram answers in well under a second; sends time out after 10 s.
 */
export async function notifyBookingPaid(bookingId: string) {
  try {
    await deliverTicketToTelegram(bookingId);
  } catch (error) {
    console.error(`Telegram ticket delivery crashed for booking ${bookingId}:`, error);
  }
}

/** Sends tickets for a customer's paid, upcoming trips that have not reached Telegram yet. */
export async function deliverPendingTickets(userId: string) {
  const bookings = await prisma.booking.findMany({
    where: {
      userId,
      paymentStatus: "PAID",
      telegramInvoiceSentAt: null,
      tourDate: { endDate: { gte: new Date() } },
    },
    orderBy: { tourDate: { startDate: "asc" } },
    take: 5,
    select: { id: true },
  });
  let sent = 0;
  for (const booking of bookings) {
    if ((await deliverTicketToTelegram(booking.id)) === "sent") sent++;
  }
  return sent;
}

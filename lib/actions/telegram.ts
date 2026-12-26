"use server";

import { denyUnless } from "@/lib/permissions";

import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import {
  TELEGRAM_CONNECT_MINUTES,
  formatPhone,
  normalizePhone,
  normalizeTelegramUsername,
} from "@/lib/telegram-connect";
import {
  buildTelegramInvoice,
  getTelegramBotUsername,
  hasTelegramBotConfig,
  hashTelegramLinkCode,
  sendTelegramFile,
  sendTelegramMessage,
} from "@/lib/telegram";

/** Phone/username links are usually forwarded to someone else, so they last a day. */
const SHARED_LINK_MINUTES = 24 * 60;

/** A one-time t.me link that connects this account as soon as the customer presses Start. */
async function issueTelegramLink(userId: string, minutes = 10) {
  const username = getTelegramBotUsername();
  if (!hasTelegramBotConfig()) return { error: "Telegram bot is not configured." } as const;
  if (!username || !/^[A-Za-z0-9_]{5,32}$/.test(username)) {
    return { error: "A valid Telegram bot username is not configured." } as const;
  }

  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + minutes * 60 * 1000);
  // A shared (24-hour) link replaces every older link. A one-tap link only replaces older
  // one-tap links, so a link already sent to a parent keeps working.
  const shortLived = new Date(Date.now() + (TELEGRAM_CONNECT_MINUTES + 5) * 60 * 1000);
  await prisma.$transaction([
    prisma.telegramLinkCode.deleteMany({
      where: minutes >= SHARED_LINK_MINUTES ? { userId } : { userId, OR: [{ expiresAt: { lte: shortLived } }, { consumedAt: { not: null } }] },
    }),
    prisma.telegramLinkCode.create({
      data: { userId, codeHash: hashTelegramLinkCode(code), expiresAt },
    }),
  ]);
  return { link: `https://t.me/${username}?start=${encodeURIComponent(code)}`, botUsername: username, expiresAt } as const;
}

/**
 * One-tap connect: a personal t.me link (and QR code) that connects this account the
 * moment the customer presses Start in the bot. Nothing to type.
 */
export async function createTelegramLink() {
  const user = await requireUser();
  if (!rateLimit(`telegram-link:${user.id}`, 8, 60_000).success) {
    return { success: false as const, error: "Too many attempts. Please wait a minute and try again." };
  }
  const issued = await issueTelegramLink(user.id, TELEGRAM_CONNECT_MINUTES);
  if ("error" in issued) return { success: false as const, error: issued.error };
  return {
    success: true as const,
    link: issued.link,
    botUsername: issued.botUsername,
    expiresAt: issued.expiresAt.toISOString(),
    qr: await QRCode.toDataURL(issued.link, { margin: 1, width: 320, color: { dark: "#0f3a3a", light: "#ffffff" } }),
  };
}

/**
 * Starts connecting Telegram by @username or phone number. The customer then presses
 * Start in the bot; the bot recognises them by that username (and asks them to confirm)
 * or by the phone number they share with one tap (verified by Telegram).
 */
export async function startTelegramConnection(input: { method: "username" | "phone"; value: string; countryCode?: string }) {
  const user = await requireUser();
  if (!rateLimit(`telegram-connect:${user.id}`, 6, 60_000).success) {
    return { success: false as const, error: "Too many attempts. Please wait a minute and try again." };
  }

  let pendingUsername: string | null = null;
  let pendingPhone: string | null = null;
  if (input?.method === "username") {
    pendingUsername = normalizeTelegramUsername(String(input.value ?? ""));
    if (!pendingUsername) {
      return { success: false as const, error: "Enter your Telegram username, e.g. @sophanna (5–32 letters, numbers or _)." };
    }
  } else if (input?.method === "phone") {
    const countryCode = /^\d{1,4}$/.test(input.countryCode ?? "") ? input.countryCode! : "855";
    pendingPhone = normalizePhone(String(input.value ?? ""), countryCode);
    if (!pendingPhone) return { success: false as const, error: "Enter a valid phone number." };
  } else {
    return { success: false as const, error: "Choose username or phone number." };
  }

  // Often sent to someone else (a parent, a friend), so it stays valid for a day.
  const issued = await issueTelegramLink(user.id, SHARED_LINK_MINUTES);
  if ("error" in issued) return { success: false as const, error: issued.error };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      telegramPendingUsername: pendingUsername,
      telegramPendingPhone: pendingPhone,
      telegramPendingExpiresAt: issued.expiresAt,
    },
  });

  return {
    success: true as const,
    link: issued.link,
    botUsername: issued.botUsername,
    method: input.method,
    display: pendingUsername ? `@${pendingUsername}` : formatPhone(pendingPhone!),
    expiresAt: issued.expiresAt.toISOString(),
    qr: await QRCode.toDataURL(issued.link, { margin: 1, width: 320, color: { dark: "#0f3a3a", light: "#ffffff" } }),
  };
}

export async function cancelTelegramConnection() {
  const user = await requireUser();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { telegramPendingUsername: null, telegramPendingPhone: null, telegramPendingExpiresAt: null },
    }),
    prisma.telegramLinkCode.deleteMany({ where: { userId: user.id, consumedAt: null } }),
  ]);
  return { success: true };
}

export async function createTelegramInvoiceLink(bookingId: string) {
  const user = await requireUser();
  const username = getTelegramBotUsername();
  if (!hasTelegramBotConfig()) return { success: false, error: "Telegram bot is not configured." };
  if (!username || !/^[A-Za-z0-9_]{5,32}$/.test(username)) {
    return { success: false, error: "A valid Telegram bot username is not configured." };
  }
  if (!bookingId || bookingId.length > 100) {
    return { success: false, error: "Invalid booking." };
  }

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, userId: user.id, paymentStatus: "PAID" },
    select: { id: true },
  });
  if (!booking) return { success: false, error: "Paid booking not found." };

  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.$transaction([
    prisma.telegramInvoiceCode.deleteMany({ where: { bookingId: booking.id } }),
    prisma.telegramInvoiceCode.create({
      data: {
        bookingId: booking.id,
        codeHash: hashTelegramLinkCode(code),
        expiresAt,
      },
    }),
  ]);

  return {
    success: true,
    link: `https://t.me/${username}?start=${encodeURIComponent(code)}`,
  };
}

/** Lets a page waiting for the customer to press Start in Telegram notice when it happens. */
export async function getTelegramConnectionStatus() {
  const user = await requireUser();
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { telegramChatId: true, telegramDisplayName: true },
  });
  return { connected: Boolean(account?.telegramChatId), displayName: account?.telegramDisplayName ?? null };
}

/** Sends (or re-sends) a paid booking's ticket to the customer's connected Telegram. */
export async function resendTicketToTelegram(bookingId: string) {
  const user = await requireUser();
  if (!hasTelegramBotConfig()) return { success: false, error: "Telegram is not available right now." };
  if (!bookingId || bookingId.length > 100) return { success: false, error: "Invalid booking." };
  if (!rateLimit(`telegram-ticket:${user.id}`, 3, 60_000).success) {
    return { success: false, error: "Please wait a minute before sending the ticket again." };
  }

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, userId: user.id, paymentStatus: "PAID" },
    select: { id: true, user: { select: { telegramChatId: true } } },
  });
  if (!booking) return { success: false, error: "Paid booking not found." };
  const chatId = booking.user.telegramChatId;
  if (!chatId) return { success: false, error: "Connect Telegram first." };

  const ticket = await buildTelegramInvoice(booking.id);
  if (!ticket) return { success: false, error: "Paid booking not found." };
  try {
    await sendTelegramMessage(chatId, ticket.message, ticket);
  } catch (error) {
    console.error(`Could not resend Telegram ticket for booking ${booking.id}:`, error);
    return { success: false, error: "Telegram could not deliver the ticket. If you blocked the bot, unblock it and try again." };
  }
  const sentAt = new Date();
  await prisma.booking.update({ where: { id: booking.id }, data: { telegramInvoiceSentAt: sentAt } });
  revalidatePath(`/account/bookings/${booking.id}`);
  return { success: true, sentAt: sentAt.toISOString() };
}

export async function disconnectTelegram() {
  const user = await requireUser();
  const before = await prisma.user.findUnique({ where: { id: user.id }, select: { telegramChatId: true } });
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        telegramChatId: null,
        telegramDisplayName: null,
        telegramPendingUsername: null,
        telegramPendingPhone: null,
        telegramPendingExpiresAt: null,
      },
    }),
    prisma.telegramLinkCode.deleteMany({ where: { userId: user.id } }),
  ]);
  // Let the chat know, so a later silence there isn't a mystery. Best effort: they may have blocked the bot.
  if (before?.telegramChatId) {
    await sendTelegramMessage(
      before.telegramChatId,
      "🔌 This Telegram was disconnected from your Explore account on the website. You won't get tickets or alerts here any more. Connect again any time from Account → Settings."
    ).catch(() => undefined);
  }
  revalidatePath("/account/settings");
  return { success: true };
}

export async function replyToTelegramThread(threadId: string, rawMessage: string) {
  const denied = await denyUnless("telegram", "edit");
  if (denied) return denied;
  const content = rawMessage.trim();
  if (!threadId || content.length < 1 || content.length > 4000) {
    return { success: false, error: "Enter a reply of 1–4,000 characters." };
  }

  const thread = await prisma.telegramSupportThread.findUnique({
    where: { id: threadId },
    include: { user: { select: { telegramChatId: true } } },
  });
  if (!thread) return { success: false, error: "Support conversation not found." };
  if (!thread.user.telegramChatId) return { success: false, error: "This customer has disconnected Telegram." };

  const message = await prisma.telegramSupportMessage.create({
    data: { threadId, sender: "ADMIN", content, telegramDelivered: false },
  });
  // Replying to a resolved conversation reopens it, so the customer's answer lands in the same thread.
  await prisma.telegramSupportThread.update({ where: { id: threadId }, data: { updatedAt: new Date(), status: "OPEN" } });

  try {
    await sendTelegramMessage(thread.user.telegramChatId, `Explore Travel support:\n\n${content}`);
    await prisma.telegramSupportMessage.update({
      where: { id: message.id },
      data: { telegramDelivered: true },
    });
    revalidatePath("/admin/telegram");
    return { success: true, telegramDelivered: true, messageId: message.id };
  } catch (error) {
    console.error(`Could not deliver Telegram support reply ${message.id}:`, error);
    revalidatePath("/admin/telegram");
    return { success: true, telegramDelivered: false, messageId: message.id };
  }
}

/** Under the 5 MB server-action limit; the inbox shrinks photos before sending, so this is rarely reached. */
const MAX_SUPPORT_UPLOAD_BYTES = 4.5 * 1024 * 1024;
const MAX_VOICE_SECONDS = 15 * 60;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** Checks the file's real contents (not its name or the browser's claim) and picks the name Telegram sees. */
function supportFileName(kind: "PHOTO" | "VOICE", head: Uint8Array) {
  if (kind === "PHOTO") {
    if (startsWith(head, [0xff, 0xd8, 0xff])) return "photo.jpg";
    if (startsWith(head, [0x89, 0x50, 0x4e, 0x47])) return "photo.png";
    if (startsWith(head, ascii("RIFF")) && startsWith(head, ascii("WEBP"), 8)) return "photo.webp";
    return null;
  }
  if (startsWith(head, ascii("OggS"))) return "voice.ogg"; // Opus in Ogg: Telegram's own voice format
  if (startsWith(head, ascii("ftyp"), 4)) return "voice.m4a"; // Safari records AAC in MP4
  if (startsWith(head, ascii("ID3")) || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return "voice.mp3";
  return null;
}

/** Sends a photo (with optional caption) or a voice message from the support inbox to the customer's Telegram. */
export async function sendTelegramSupportMedia(formData: FormData) {
  const denied = await denyUnless("telegram", "edit");
  if (denied) return denied;

  const threadId = String(formData.get("threadId") ?? "");
  const kind = formData.get("kind");
  const file = formData.get("file");
  const caption = String(formData.get("caption") ?? "").trim();
  const duration = Number(formData.get("duration") ?? 0);
  if (!threadId || (kind !== "PHOTO" && kind !== "VOICE") || !(file instanceof Blob) || file.size === 0) {
    return { success: false as const, error: "Choose a photo or record a voice message." };
  }
  if (file.size > MAX_SUPPORT_UPLOAD_BYTES) {
    return { success: false as const, error: kind === "PHOTO" ? "That photo is too large (4.5 MB max)." : "That voice message is too long." };
  }
  if (caption.length > 1000) return { success: false as const, error: "Keep the caption under 1,000 characters." };
  if (kind === "VOICE" && (!Number.isFinite(duration) || duration < 0.5 || duration > MAX_VOICE_SECONDS)) {
    return { success: false as const, error: "Voice messages can be up to 15 minutes." };
  }
  const filename = supportFileName(kind, new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!filename) {
    return {
      success: false as const,
      error: kind === "PHOTO" ? "Send a JPG, PNG or WebP photo." : "This browser recorded audio Telegram can't play. Try Chrome, Edge, Firefox or Safari.",
    };
  }

  const thread = await prisma.telegramSupportThread.findUnique({
    where: { id: threadId },
    include: { user: { select: { telegramChatId: true } } },
  });
  if (!thread) return { success: false as const, error: "Support conversation not found." };
  const chatId = thread.user.telegramChatId;
  if (!chatId) return { success: false as const, error: "This customer has disconnected Telegram." };

  // Sent first, saved after: Telegram keeps the file, so a failed send leaves nothing half-done.
  let sent: Awaited<ReturnType<typeof sendTelegramFile>>;
  try {
    sent = await sendTelegramFile(chatId, kind === "PHOTO" ? "photo" : "voice", file, {
      filename,
      caption: kind === "PHOTO" && caption ? `Explore Travel support:\n\n${caption}` : "Explore Travel support",
      duration: kind === "VOICE" ? duration : undefined,
    });
  } catch (error) {
    console.error(`Could not send a support ${kind.toLowerCase()} to Telegram:`, error);
    return {
      success: false as const,
      error: "Telegram couldn't deliver it. If the customer blocked the bot, they need to unblock it first.",
    };
  }

  const message = await prisma.telegramSupportMessage.create({
    data: {
      threadId,
      sender: "ADMIN",
      kind,
      content: kind === "PHOTO" ? caption : "",
      telegramFileId: sent.media.fileId,
      mediaMime: sent.media.mime,
      mediaDuration: sent.media.duration,
      mediaWidth: sent.media.width,
      mediaHeight: sent.media.height,
      telegramMessageId: `${chatId}:${sent.messageId}`,
      telegramDelivered: true,
    },
  });
  await prisma.telegramSupportThread.update({ where: { id: threadId }, data: { updatedAt: new Date(), status: "OPEN" } });
  revalidatePath("/admin/telegram");
  return { success: true as const, messageId: message.id };
}

export async function retryTelegramReply(messageId: string) {
  const denied = await denyUnless("telegram", "edit");
  if (denied) return denied;
  const message = await prisma.telegramSupportMessage.findUnique({
    where: { id: messageId },
    include: { thread: { include: { user: { select: { telegramChatId: true } } } } },
  });
  if (!message || message.sender !== "ADMIN" || message.kind !== "TEXT" || message.telegramDelivered) {
    return { success: false, error: "This reply is not awaiting delivery." };
  }
  if (!message.thread.user.telegramChatId) {
    return { success: false, error: "This customer has disconnected Telegram." };
  }

  try {
    await sendTelegramMessage(message.thread.user.telegramChatId, `Explore Travel support:\n\n${message.content}`);
    await prisma.telegramSupportMessage.update({
      where: { id: message.id },
      data: { telegramDelivered: true },
    });
    revalidatePath("/admin/telegram");
    return { success: true };
  } catch (error) {
    console.error(`Could not retry Telegram support reply ${message.id}:`, error);
    return { success: false, error: "Could not deliver the reply to Telegram. Please try again." };
  }
}

export async function setTelegramThreadStatus(threadId: string, status: "OPEN" | "RESOLVED") {
  const denied = await denyUnless("telegram", "edit");
  if (denied) return denied;
  if (!threadId || !["OPEN", "RESOLVED"].includes(status)) {
    return { success: false, error: "Invalid support conversation status." };
  }
  await prisma.telegramSupportThread.update({ where: { id: threadId }, data: { status } });
  revalidatePath("/admin/telegram");
  return { success: true };
}

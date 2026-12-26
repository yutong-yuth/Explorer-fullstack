import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import {
  hashTelegramLinkCode,
  hasTelegramBotConfig,
  buildTelegramInvoice,
  deliverPendingTickets,
  forgetTelegramChat,
  escapeTelegramHtml,
  largestPhoto,
  sendTelegramMessage,
  type TelegramMedia,
} from "@/lib/telegram";
import { getAppUrl } from "@/lib/payments";
import { closeStaffLoginAlert, decideStaffLogin } from "@/lib/staff-login";
import { formatPhone, maskEmail, normalizePhone, normalizeTelegramUsername } from "@/lib/telegram-connect";

type TelegramFrom = { id: number; is_bot?: boolean; username?: string; first_name?: string; last_name?: string };

type TelegramPhotoSize = { file_id: string; width: number; height: number; file_size?: number };

type TelegramMessage = {
  message_id: number;
  text?: string;
  caption?: string;
  chat: { id: number; type: string };
  from?: TelegramFrom;
  contact?: { phone_number: string; user_id?: number };
  photo?: TelegramPhotoSize[];
  voice?: { file_id: string; duration: number; mime_type?: string };
  audio?: { file_id: string; duration: number; mime_type?: string };
  document?: { file_id: string; mime_type?: string; file_size?: number };
  sticker?: { emoji?: string };
  [other: string]: unknown;
};

type TelegramUpdate = {
  message?: TelegramMessage;
  /** A tap on an inline button (staff login Approve / Reject). */
  callback_query?: {
    id: string;
    from: TelegramFrom;
    data?: string;
    message?: { message_id: number; chat: { id: number; type: string } };
  };
  /** The bot was blocked ("kicked") or unblocked ("member") in a chat. */
  my_chat_member?: {
    chat: { id: number; type: string };
    new_chat_member: { status: string };
  };
};

/** A photo or voice note for the support inbox (the file itself stays on Telegram). */
type SupportMedia = { kind: "PHOTO" | "VOICE"; media: TelegramMedia; caption: string };

function supportMediaFrom(message: TelegramMessage): SupportMedia | null {
  const caption = message.caption?.trim().slice(0, 1024) ?? "";
  if (message.photo?.length) {
    const photo = largestPhoto(message.photo);
    return { kind: "PHOTO", caption, media: { fileId: photo.file_id, mime: "image/jpeg", duration: null, width: photo.width, height: photo.height } };
  }
  if (message.voice || message.audio) {
    const voice = (message.voice ?? message.audio)!;
    return { kind: "VOICE", caption, media: { fileId: voice.file_id, mime: voice.mime_type ?? "audio/ogg", duration: voice.duration ?? null, width: null, height: null } };
  }
  // A photo sent "as a file" keeps full quality but arrives as a document.
  if (message.document?.mime_type?.startsWith("image/")) {
    return { kind: "PHOTO", caption, media: { fileId: message.document.file_id, mime: message.document.mime_type, duration: null, width: null, height: null } };
  }
  return null;
}

/** Only say "your message is in our inbox" once per conversation, not after every photo or line. */
const ACK_AFTER_QUIET_MS = 30 * 60_000;

const STAFF_LOGIN_CALLBACK = /^sl:([ar]):([0-9a-f-]{36})$/;

/** Approve / Reject on a staff login alert. */
async function handleStaffLoginTap(callback: NonNullable<TelegramUpdate["callback_query"]>) {
  const match = callback.data?.match(STAFF_LOGIN_CALLBACK);
  const message = callback.message;
  if (!match || !message || message.chat.type !== "private" || message.chat.id !== callback.from.id) return false;

  const chatId = String(message.chat.id);
  const approve = match[1] === "a";
  const outcome = await decideStaffLogin(match[2], chatId, approve, displayNameFrom(callback.from));
  const now = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  if (outcome.result === "not-allowed") {
    await closeStaffLoginAlert(chatId, message.message_id, callback.id, "You can't decide this login.", "This login request isn't yours to approve.");
  } else if (outcome.result === "approved") {
    await closeStaffLoginAlert(chatId, message.message_id, callback.id, "Login approved", `✅ Approved at ${now}. ${outcome.who} can now use the dashboard.`);
  } else if (outcome.result === "rejected") {
    await closeStaffLoginAlert(
      chatId,
      message.message_id,
      callback.id,
      "Login rejected",
      `❌ Rejected at ${now}. That session has been logged out.\n\nIf this wasn't ${outcome.who}, change the account password now.`
    );
  } else if (outcome.result === "expired") {
    await closeStaffLoginAlert(chatId, message.message_id, callback.id, "Too late: this login already expired", "⌛ This login wasn't approved within 1.5 minutes, so it was logged out.");
  } else {
    const verb = outcome.state === "APPROVED" ? "approved" : "rejected";
    await closeStaffLoginAlert(chatId, message.message_id, callback.id, `Already ${verb}`, `This login was already ${verb}.`);
  }
  return true;
}

const YES_CONNECT = "✅ Yes, connect";
const NOT_ME = "❌ No, that's not me";
const YES_DISCONNECT = "🔌 Yes, disconnect";
const KEEP_CONNECTED = "Keep it connected";
const REMOVE_KEYBOARD = { remove_keyboard: true };
const SHARE_PHONE_KEYBOARD = {
  keyboard: [[{ text: "📱 Share my phone number", request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};

function displayNameFrom(from?: TelegramFrom) {
  if (!from) return null;
  if (from.username) return `@${from.username}`;
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
  return name ? name.slice(0, 64) : null;
}

function siteLink(path: string) {
  try {
    return new URL(path, getAppUrl()).toString();
  } catch {
    return new URL(path, process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").toString();
  }
}

const CLEAR_PENDING = { telegramPendingUsername: null, telegramPendingPhone: null, telegramPendingExpiresAt: null };

/** The one account waiting to connect with this username/phone (null if none or ambiguous). */
async function findPendingAccount(where: { telegramPendingUsername: string } | { telegramPendingPhone: string }) {
  const matches = await prisma.user.findMany({
    where: { ...where, telegramPendingExpiresAt: { gt: new Date() } },
    select: { id: true, email: true },
    take: 2,
  });
  return matches.length === 1 ? matches[0] : null;
}

/** Connects the chat to the account; "taken" if this Telegram already belongs to another account. */
async function connectChat(userId: string, chatId: string, displayName: string | null) {
  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { telegramChatId: chatId, telegramDisplayName: displayName, ...CLEAR_PENDING },
      }),
      prisma.telegramLinkCode.deleteMany({ where: { userId, consumedAt: null } }),
    ]);
    return "connected" as const;
  } catch (error) {
    if (isUniqueConstraintViolation(error)) return "taken" as const;
    throw error;
  }
}

/**
 * The "you're connected" message, with a button straight back to the website.
 * `keyboardShown`: the phone/username paths showed a reply keyboard, which is cleared first
 * (Telegram allows one kind of button per message).
 */
async function sendConnected(chatId: string, userId: string, keyboardShown = false) {
  if (keyboardShown) {
    await sendTelegramMessage(chatId, "✅ Connected!", { replyMarkup: REMOVE_KEYBOARD });
  }
  await sendTelegramMessage(
    chatId,
    "✅ <b>Connected to Explore Travel!</b>\n\nFrom now on your ticket and invoice arrive here automatically as soon as a booking is confirmed.\n\n↩️ You can go back to the Explore website now. It has already updated.\n\nNeed help? Just send us a message here.",
    { html: true, button: { text: "↩️ Back to Explore", url: siteLink("/telegram/connected") } }
  );
  // Tickets for trips paid before Telegram was connected.
  await deliverPendingTickets(userId);
}

async function sendAlreadyTaken(chatId: string) {
  await sendTelegramMessage(
    chatId,
    "This Telegram is already connected to another Explore account. Disconnect it there first (Account → Settings), then try again.",
    { replyMarkup: REMOVE_KEYBOARD }
  );
}

/** /start without a code, from a chat that isn't connected yet. */
async function greetAndIdentify(chatId: string, from?: TelegramFrom) {
  const username = from?.username ? normalizeTelegramUsername(from.username) : null;
  const pending = username ? await findPendingAccount({ telegramPendingUsername: username }) : null;
  const hi = from?.first_name ? `Hi ${escapeTelegramHtml(from.first_name.slice(0, 64))}! 👋` : "Hi! 👋";

  if (pending) {
    await sendTelegramMessage(
      chatId,
      `${hi}\n\nConnect this Telegram to the Explore account <b>${escapeTelegramHtml(maskEmail(pending.email))}</b>?\nYour tickets and invoices will arrive here after each booking.`,
      { html: true, replyMarkup: { keyboard: [[{ text: YES_CONNECT }], [{ text: NOT_ME }]], resize_keyboard: true, one_time_keyboard: true } }
    );
    return;
  }

  await sendTelegramMessage(
    chatId,
    `${hi} Welcome to Explore Travel.\n\nTo get your tickets and invoices here, open your Explore account and tap <b>Connect Telegram</b>, then press <b>Start</b>. That's all.\n\nOr tap <b>📱 Share my phone number</b> below if you entered your number on the website.\n\n${escapeTelegramHtml(siteLink("/account/settings"))}`,
    { html: true, replyMarkup: SHARE_PHONE_KEYBOARD }
  );
}

function isUniqueConstraintViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function linkTelegramAccount(code: string, chatId: string, displayName: string | null) {
  const codeHash = hashTelegramLinkCode(code);
  return prisma.$transaction(async (tx) => {
    const linkCode = await tx.telegramLinkCode.findUnique({
      where: { codeHash },
      include: { user: { select: { id: true, telegramChatId: true } } },
    });
    if (!linkCode || linkCode.expiresAt <= new Date()) return null;
    if (linkCode.consumedAt) return linkCode.user.telegramChatId === chatId ? linkCode.userId : null;

    const claimed = await tx.telegramLinkCode.updateMany({
      where: { id: linkCode.id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date() },
    });
    if (claimed.count !== 1) return null;

    await tx.user.update({
      where: { id: linkCode.userId },
      data: { telegramChatId: chatId, telegramDisplayName: displayName, ...CLEAR_PENDING },
    });
    return linkCode.userId;
  });
}

async function sendInvoiceFromLink(code: string, chatId: string, displayName: string | null) {
  const codeHash = hashTelegramLinkCode(code);
  const link = await prisma.telegramInvoiceCode.findUnique({
    where: { codeHash },
    include: { booking: { select: { id: true, userId: true, user: { select: { telegramChatId: true } } } } },
  });
  if (!link) return null;
  if (link.expiresAt <= new Date()) return "expired" as const;
  if (link.consumedAt) return "used" as const;
  if (link.booking.user.telegramChatId && link.booking.user.telegramChatId !== chatId) return "different-account" as const;

  const invoice = await buildTelegramInvoice(link.booking.id);
  if (!invoice) return "unpaid" as const;

  let delivered: boolean;
  try {
    delivered = await prisma.$transaction(async (tx) => {
      const claimed = await tx.telegramInvoiceCode.updateMany({
        where: { id: link.id, consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) return false;
      await tx.user.update({ where: { id: link.booking.userId }, data: { telegramChatId: chatId, telegramDisplayName: displayName } });
      return true;
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error)) return "different-account" as const;
    throw error;
  }
  if (!delivered) return "used" as const;

  try {
    await sendTelegramMessage(chatId, invoice.message, invoice);
  } catch (error) {
    await prisma.telegramInvoiceCode.updateMany({
      where: { id: link.id, consumedAt: { not: null } },
      data: { consumedAt: null },
    });
    throw error;
  }
  await prisma.booking.update({
    where: { id: link.booking.id },
    data: { telegramInvoiceSentAt: new Date() },
  });
  return "sent" as const;
}

/** Constant-time comparison, so the secret can't be worked out from response times. */
function sameSecret(given: string | null, expected: string) {
  if (!given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!hasTelegramBotConfig() || !configuredSecret) {
    return NextResponse.json({ error: "Telegram bot is not configured." }, { status: 503 });
  }
  if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token"), configuredSecret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = await request.json() as TelegramUpdate;
  } catch {
    return NextResponse.json({ error: "Invalid Telegram update." }, { status: 400 });
  }

  // Blocked the bot: disconnect right away, so the website stops showing "Connected".
  // (Unblocking sends /start, which is handled below like any other.)
  if (update.my_chat_member) {
    const { chat, new_chat_member } = update.my_chat_member;
    if (chat.type === "private" && new_chat_member.status === "kicked") {
      await forgetTelegramChat(String(chat.id)).catch((error) => console.error("Could not disconnect a blocked Telegram chat:", error));
    }
    return NextResponse.json({ ok: true });
  }

  if (update.callback_query) {
    try {
      await handleStaffLoginTap(update.callback_query);
    } catch (error) {
      console.error("Staff login tap failed:", error);
    }
    return NextResponse.json({ ok: true });
  }

  const message = update.message;
  if (!message || message.chat.type !== "private") {
    return NextResponse.json({ ok: true });
  }

  const chatId = String(message.chat.id);
  const media = supportMediaFrom(message);
  // Stickers become their emoji, so the conversation still reads naturally in the inbox.
  const text = message.text?.trim() || (message.sticker ? `${message.sticker.emoji ?? ""} Sticker`.trim() : "");
  if (!text && !message.contact && !media) {
    // Video, files, locations…: say what we can take instead of silently ignoring it.
    if (message.from && !message.from.is_bot) {
      await sendTelegramMessage(chatId, "We can receive text, photos and voice messages here. Please send it as one of those.").catch(() => undefined);
    }
    return NextResponse.json({ ok: true });
  }
  const startCommand = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]+))?/);
  const displayName = displayNameFrom(message.from);

  try {
    // Shared phone number (verified by Telegram) -> connect the account waiting for that number.
    if (message.contact) {
      if (message.contact.user_id && message.from && message.contact.user_id !== message.from.id) {
        await sendTelegramMessage(chatId, "Please share your own number with the 📱 button below.", { replyMarkup: SHARE_PHONE_KEYBOARD });
        return NextResponse.json({ ok: true });
      }
      const phone = normalizePhone(`+${message.contact.phone_number.replace(/^\+/, "")}`);
      const pending = phone ? await findPendingAccount({ telegramPendingPhone: phone }) : null;
      if (!pending) {
        await sendTelegramMessage(
          chatId,
          `We couldn't find a connection request for ${phone ? formatPhone(phone) : "this number"}.\n\nOn the Explore website choose Connect Telegram, enter this phone number, then tap 📱 Share my phone number again.\n\n${siteLink("/account/settings")}`,
          { replyMarkup: SHARE_PHONE_KEYBOARD }
        );
        return NextResponse.json({ ok: true });
      }
      const result = await connectChat(pending.id, chatId, displayName);
      if (result === "taken") await sendAlreadyTaken(chatId);
      else await sendConnected(chatId, pending.id, true);
      return NextResponse.json({ ok: true });
    }

    // Confirmation after being recognised by @username.
    if (text === YES_CONNECT || text === NOT_ME) {
      if (text === NOT_ME) {
        await sendTelegramMessage(chatId, "OK — nothing was connected.", { replyMarkup: REMOVE_KEYBOARD });
        return NextResponse.json({ ok: true });
      }
      const username = message.from?.username ? normalizeTelegramUsername(message.from.username) : null;
      const pending = username ? await findPendingAccount({ telegramPendingUsername: username }) : null;
      if (!pending) {
        await sendTelegramMessage(chatId, "That connection request has expired. Start again from Connect Telegram on the Explore website.", { replyMarkup: REMOVE_KEYBOARD });
        return NextResponse.json({ ok: true });
      }
      const result = await connectChat(pending.id, chatId, displayName);
      if (result === "taken") await sendAlreadyTaken(chatId);
      else await sendConnected(chatId, pending.id, true);
      return NextResponse.json({ ok: true });
    }

    // Disconnect from inside Telegram (same effect as Disconnect on the website).
    if (/^\/(?:disconnect|stop)(?:@\w+)?$/i.test(text)) {
      const connected = await prisma.user.findUnique({ where: { telegramChatId: chatId }, select: { email: true } });
      if (!connected) {
        await sendTelegramMessage(chatId, "This Telegram isn't connected to an Explore account.", { replyMarkup: REMOVE_KEYBOARD });
      } else {
        await sendTelegramMessage(
          chatId,
          `Disconnect this Telegram from <b>${escapeTelegramHtml(maskEmail(connected.email))}</b>?\nYou'll stop getting tickets, invoices and alerts here. You can connect again any time from the website.`,
          { html: true, replyMarkup: { keyboard: [[{ text: YES_DISCONNECT }], [{ text: KEEP_CONNECTED }]], resize_keyboard: true, one_time_keyboard: true } }
        );
      }
      return NextResponse.json({ ok: true });
    }
    if (text === YES_DISCONNECT || text === KEEP_CONNECTED) {
      if (text === KEEP_CONNECTED) {
        await sendTelegramMessage(chatId, "👍 OK, you're still connected.", { replyMarkup: REMOVE_KEYBOARD });
        return NextResponse.json({ ok: true });
      }
      const removed = await forgetTelegramChat(chatId);
      await sendTelegramMessage(
        chatId,
        removed
          ? `🔌 Disconnected. You won't get tickets or alerts here any more.\n\nTo connect again: Explore website → Account → Settings → Connect Telegram.\n${siteLink("/account/settings")}`
          : "This Telegram isn't connected to an Explore account.",
        { replyMarkup: REMOVE_KEYBOARD }
      );
      return NextResponse.json({ ok: true });
    }

    if (startCommand) {
      const code = startCommand[1];
      if (!code) {
        const connected = await prisma.user.findUnique({ where: { telegramChatId: chatId }, select: { id: true, email: true } });
        if (connected) {
          await sendTelegramMessage(
            chatId,
            `You're connected to Explore as <b>${escapeTelegramHtml(maskEmail(connected.email))}</b>. Your tickets and invoices arrive here automatically. Need help? Send us a message.`,
            { html: true, replyMarkup: REMOVE_KEYBOARD }
          );
          // E.g. pressed Restart after blocking the bot: send the tickets it missed meanwhile.
          await deliverPendingTickets(connected.id);
        } else {
          await greetAndIdentify(chatId, message.from);
        }
        return NextResponse.json({ ok: true });
      }

      const invoiceResult = await sendInvoiceFromLink(code, chatId, displayName);
      if (invoiceResult === "sent") {
        await sendTelegramMessage(chatId, "You can message us here if you need help with your booking.");
        return NextResponse.json({ ok: true });
      }
      if (invoiceResult === "used" || invoiceResult === "expired") {
        await sendTelegramMessage(chatId, "This invoice link has expired or was already used. Go back to your paid booking and click the Telegram button to create a new link.");
        return NextResponse.json({ ok: true });
      }
      if (invoiceResult === "different-account") {
        await sendTelegramMessage(chatId, "This invoice link belongs to an Explore account connected to a different Telegram chat.");
        return NextResponse.json({ ok: true });
      }
      if (invoiceResult === "unpaid") {
        await sendTelegramMessage(chatId, "This booking is not confirmed as paid yet. Please check your booking page and try again after payment is confirmed.");
        return NextResponse.json({ ok: true });
      }

      let linked: string | null;
      try {
        linked = await linkTelegramAccount(code, chatId, displayName);
      } catch (error) {
        if (!isUniqueConstraintViolation(error)) throw error;
        await sendTelegramMessage(chatId, "This Telegram account is already connected to another Explore account. Disconnect it there first, then try again.");
        return NextResponse.json({ ok: true });
      }
      if (!linked) {
        await sendTelegramMessage(chatId, `That connect link has expired. Go back to the Explore website and tap Connect Telegram again for a fresh one.\n\n${siteLink("/account/settings")}`);
        return NextResponse.json({ ok: true });
      }

      await sendConnected(chatId, linked);
      return NextResponse.json({ ok: true });
    }

    if (text.startsWith("/")) {
      await sendTelegramMessage(chatId, "To contact support, send a message here. Use /start with a fresh account link from Explore Account settings to connect your account.");
      return NextResponse.json({ ok: true });
    }

    if (text.length > 4000) {
      await sendTelegramMessage(chatId, "Please keep your support message under 4,000 characters.");
      return NextResponse.json({ ok: true });
    }

    const user = await prisma.user.findUnique({ where: { telegramChatId: chatId }, select: { id: true } });
    if (!user) {
      // Not connected yet: help them connect instead of a dead end.
      await greetAndIdentify(chatId, message.from);
      return NextResponse.json({ ok: true });
    }

    let acknowledge = false;
    try {
      await prisma.$transaction(async (tx) => {
        let thread = await tx.telegramSupportThread.findFirst({
          where: { userId: user.id, status: "OPEN" },
          orderBy: { updatedAt: "desc" },
          include: { messages: { where: { sender: "CUSTOMER" }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
        });
        if (!thread) {
          thread = { ...(await tx.telegramSupportThread.create({ data: { userId: user.id } })), messages: [] };
        }
        const previous = thread.messages[0]?.createdAt;
        acknowledge = !previous || Date.now() - previous.getTime() > ACK_AFTER_QUIET_MS;
        await tx.telegramSupportMessage.create({
          data: {
            threadId: thread.id,
            sender: "CUSTOMER",
            kind: media?.kind ?? "TEXT",
            content: media ? media.caption : text,
            telegramFileId: media?.media.fileId,
            mediaMime: media?.media.mime,
            mediaDuration: media?.media.duration,
            mediaWidth: media?.media.width,
            mediaHeight: media?.media.height,
            telegramMessageId: `${chatId}:${message.message_id}`,
            telegramDelivered: true,
          },
        });
        await tx.telegramSupportThread.update({ where: { id: thread.id }, data: { updatedAt: new Date() } });
      });
    } catch (error) {
      if (!isUniqueConstraintViolation(error)) throw error;
    }

    if (acknowledge) {
      await sendTelegramMessage(chatId, "Thanks — your message is in our support inbox. Our team will reply here.");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not process Telegram update:", error);
    return NextResponse.json({ error: "Could not process this Telegram message." }, { status: 500 });
  }
}

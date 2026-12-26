import type { Role, StaffLoginStatus } from "@prisma/client";
import { format } from "date-fns";

import { prisma } from "@/lib/db";
import { callTelegramApi, escapeTelegramHtml, hasTelegramBotConfig, sendTelegramMessage, sendTelegramPhoto } from "@/lib/telegram";

/**
 * Staff login check: every non-customer login waits on a "Confirm it's you"
 * screen until someone approves it on Telegram. The browser sends a security
 * photo and location; both go straight to Telegram (the photo is never stored).
 * No answer within STAFF_LOGIN_WINDOW_MS, or a Reject, ends the session.
 *
 * Enforced on the server: the JWT callback re-reads the status on every request
 * and getCurrentUser() treats an unapproved staff session as signed out.
 */

/** How long a login waits for approval: 1.5 minutes. */
export const STAFF_LOGIN_WINDOW_MS = 90_000;

/** "MISSING": a staff session from before this check existed (or a role change); must log in again. */
export type StaffLoginState = StaffLoginStatus | "MISSING";

export function requiresStaffLoginCheck(role: Role | string | null | undefined) {
  return Boolean(role) && role !== "USER";
}

/** Who approves: the staff member's own Telegram, or every Boss's when they haven't connected one. */
async function findApprovers(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { telegramChatId: true } });
  if (user?.telegramChatId) return { chatIds: [user.telegramChatId], viaBoss: false };
  const bosses = await prisma.user.findMany({
    where: { role: "BOSS", telegramChatId: { not: null }, id: { not: userId } },
    select: { telegramChatId: true },
  });
  return { chatIds: bosses.map((boss) => boss.telegramChatId!).filter(Boolean), viaBoss: true };
}

/**
 * Whether this staff member's logins are actually checked, and by whom. Used to
 * warn in the admin area while nobody could approve (logins then pass automatically).
 */
export async function getStaffLoginCoverage(userId: string) {
  if (!hasTelegramBotConfig()) return { active: false as const, reason: "bot" as const };
  const approvers = await findApprovers(userId);
  if (approvers.chatIds.length === 0) return { active: false as const, reason: "no-telegram" as const };
  return { active: true as const, viaBoss: approvers.viaBoss };
}

/**
 * Called once at sign-in. Returns the new check's id. When nobody could approve
 * (bot not configured, or no one has Telegram connected), the login is approved
 * straight away so the company can never be locked out of its own admin area.
 */
export async function startStaffLoginCheck(userId: string) {
  const approvers = hasTelegramBotConfig() ? await findApprovers(userId) : { chatIds: [], viaBoss: false };
  const skip = approvers.chatIds.length === 0;
  const check = await prisma.staffLoginVerification.create({
    data: {
      userId,
      expiresAt: new Date(Date.now() + STAFF_LOGIN_WINDOW_MS),
      approverChatIds: approvers.chatIds.join(","),
      ...(skip
        ? { status: "APPROVED", decidedAt: new Date(), decidedBy: hasTelegramBotConfig() ? "Auto: no Telegram connected" : "Auto: Telegram bot not set up" }
        : {}),
    },
    select: { id: true },
  });
  return check.id;
}

/** Current state of a check; a pending check past its deadline becomes EXPIRED. */
export async function getStaffLoginState(checkId: string | undefined | null): Promise<StaffLoginState> {
  if (!checkId) return "MISSING";
  const check = await prisma.staffLoginVerification.findUnique({ where: { id: checkId }, select: { status: true, expiresAt: true } });
  if (!check) return "MISSING";
  if (check.status === "PENDING" && check.expiresAt <= new Date()) {
    await prisma.staffLoginVerification.updateMany({ where: { id: checkId, status: "PENDING" }, data: { status: "EXPIRED" } });
    return "EXPIRED";
  }
  return check.status;
}

export async function getStaffLoginDetails(checkId: string, userId: string) {
  const check = await prisma.staffLoginVerification.findFirst({
    where: { id: checkId, userId },
    select: { id: true, expiresAt: true, submittedAt: true },
  });
  if (!check) return null;
  const state = await getStaffLoginState(checkId);
  const approvers = await findApprovers(userId);
  return { state, expiresAt: check.expiresAt, submitted: Boolean(check.submittedAt), approver: approvers.viaBoss ? "boss" : "self" } as const;
}

function describeDevice(userAgent: string | null) {
  if (!userAgent) return "Unknown device";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Browser";
  const os = /Windows/.test(userAgent)
    ? "Windows"
    : /Android/.test(userAgent)
      ? "Android"
      : /iPhone|iPad/.test(userAgent)
        ? "iOS"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "unknown system";
  return `${browser} on ${os}`;
}

export type StaffLoginEvidence = {
  photo: Blob | null;
  cameraProblem: "denied" | "unavailable" | null;
  location: { latitude: number; longitude: number; accuracy: number | null } | null;
  locationProblem: "denied" | "unavailable" | null;
  ipAddress: string | null;
  userAgent: string | null;
};

/**
 * Records what the browser sent and alerts the approvers on Telegram. Runs once
 * per check: a second call for the same check is refused.
 */
export async function submitStaffLoginEvidence(checkId: string, userId: string, evidence: StaffLoginEvidence) {
  const claimed = await prisma.staffLoginVerification.updateMany({
    where: { id: checkId, userId, status: "PENDING", submittedAt: null, expiresAt: { gt: new Date() } },
    data: {
      submittedAt: new Date(),
      ipAddress: evidence.ipAddress?.slice(0, 64) ?? null,
      userAgent: evidence.userAgent?.slice(0, 500) ?? null,
      latitude: evidence.location?.latitude ?? null,
      longitude: evidence.location?.longitude ?? null,
      accuracyMeters: evidence.location?.accuracy ?? null,
      cameraBlocked: !evidence.photo,
      locationBlocked: !evidence.location,
    },
  });
  if (claimed.count === 0) return { ok: false as const, reason: "This login check is no longer waiting." };

  const check = await prisma.staffLoginVerification.findUniqueOrThrow({
    where: { id: checkId },
    select: { approverChatIds: true, expiresAt: true, user: { select: { name: true, email: true, role: true, telegramChatId: true } } },
  });
  const chatIds = check.approverChatIds.split(",").filter(Boolean);
  const viaBoss = !check.user.telegramChatId;
  const name = escapeTelegramHtml(check.user.name ?? check.user.email ?? "A staff member");
  const role = check.user.role.charAt(0) + check.user.role.slice(1).toLowerCase();

  const lines = [
    "🔐 <b>Staff login: is this you?</b>",
    "",
    `👤 <b>${name}</b> (${role})`,
    `🕒 ${format(new Date(), "MMM d, yyyy, HH:mm")}`,
  ];
  if (evidence.location) {
    const { latitude, longitude, accuracy } = evidence.location;
    const accuracyText = accuracy ? ` (±${Math.round(accuracy)} m)` : "";
    lines.push(
      `📍 ${latitude.toFixed(5)}, ${longitude.toFixed(5)}${accuracyText} · <a href="https://www.google.com/maps?q=${latitude},${longitude}">Open map</a>`
    );
  } else {
    lines.push(`📍 Location ${evidence.locationProblem === "denied" ? "<b>blocked by the person logging in</b>" : "not available"}`);
  }
  lines.push(`🌐 IP ${escapeTelegramHtml(evidence.ipAddress ?? "unknown")}`);
  lines.push(`💻 ${escapeTelegramHtml(describeDevice(evidence.userAgent))}`);
  if (!evidence.photo) lines.push(`📷 Camera ${evidence.cameraProblem === "denied" ? "<b>blocked by the person logging in</b>" : "not available"}`);
  if (viaBoss) lines.push("", `ℹ️ Sent to you because ${name} hasn't connected Telegram.`);
  lines.push("", `Approve within ${format(check.expiresAt, "HH:mm:ss")} or the login is closed automatically.`);

  const caption = lines.join("\n");
  const buttons = {
    inline_keyboard: [
      [
        { text: "✅ Approve", callback_data: `sl:a:${checkId}` },
        { text: "❌ Reject", callback_data: `sl:r:${checkId}` },
      ],
    ],
  };

  const results = await Promise.allSettled(
    chatIds.map((chatId) =>
      evidence.photo
        ? sendTelegramPhoto(chatId, evidence.photo, caption, buttons)
        : sendTelegramMessage(chatId, caption, { html: true, replyMarkup: buttons })
    )
  );
  const failures = results.filter((result) => result.status === "rejected");
  for (const failure of failures) console.error("Staff login alert could not be sent:", (failure as PromiseRejectedResult).reason);
  return { ok: true as const, delivered: results.length - failures.length };
}

/**
 * Handles an Approve/Reject tap from Telegram. Only chats the alert was sent to
 * may decide, and only while the check is still waiting.
 */
export async function decideStaffLogin(checkId: string, chatId: string, approve: boolean, decidedBy: string | null) {
  const check = await prisma.staffLoginVerification.findUnique({
    where: { id: checkId },
    select: { approverChatIds: true, status: true, expiresAt: true, user: { select: { name: true, email: true } } },
  });
  if (!check || !check.approverChatIds.split(",").includes(chatId)) return { result: "not-allowed" as const };

  const decided = await prisma.staffLoginVerification.updateMany({
    where: { id: checkId, status: "PENDING", expiresAt: { gt: new Date() } },
    data: { status: approve ? "APPROVED" : "REJECTED", decidedAt: new Date(), decidedBy: decidedBy?.slice(0, 80) ?? "Telegram" },
  });
  const who = check.user.name ?? check.user.email ?? "The staff member";
  if (decided.count === 1) return { result: approve ? ("approved" as const) : ("rejected" as const), who };
  const state = await getStaffLoginState(checkId);
  return { result: state === "EXPIRED" ? ("expired" as const) : ("already" as const), state, who };
}

/** Removes the Approve/Reject buttons from an alert and replies with the outcome. */
export async function closeStaffLoginAlert(chatId: string, messageId: number, callbackId: string, notice: string, reply: string) {
  await Promise.allSettled([
    callTelegramApi("answerCallbackQuery", { callback_query_id: callbackId, text: notice }),
    callTelegramApi("editMessageReplyMarkup", { chat_id: Number(chatId), message_id: messageId, reply_markup: { inline_keyboard: [] } }),
  ]);
  await sendTelegramMessage(chatId, reply).catch((error) => console.error("Staff login reply failed:", error));
}

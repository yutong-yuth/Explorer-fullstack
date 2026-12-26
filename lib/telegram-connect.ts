/** Shared (client + server) helpers for connecting a customer's Telegram by username or phone. */

export const TELEGRAM_CONNECT_MINUTES = 30;

export const PHONE_COUNTRIES = [
  { code: "855", label: "Cambodia", flag: "🇰🇭" },
  { code: "66", label: "Thailand", flag: "🇹🇭" },
  { code: "84", label: "Vietnam", flag: "🇻🇳" },
  { code: "856", label: "Laos", flag: "🇱🇦" },
  { code: "65", label: "Singapore", flag: "🇸🇬" },
  { code: "60", label: "Malaysia", flag: "🇲🇾" },
  { code: "62", label: "Indonesia", flag: "🇮🇩" },
  { code: "63", label: "Philippines", flag: "🇵🇭" },
  { code: "86", label: "China", flag: "🇨🇳" },
  { code: "81", label: "Japan", flag: "🇯🇵" },
  { code: "82", label: "South Korea", flag: "🇰🇷" },
  { code: "91", label: "India", flag: "🇮🇳" },
  { code: "61", label: "Australia", flag: "🇦🇺" },
  { code: "1", label: "USA / Canada", flag: "🇺🇸" },
  { code: "44", label: "United Kingdom", flag: "🇬🇧" },
  { code: "33", label: "France", flag: "🇫🇷" },
  { code: "49", label: "Germany", flag: "🇩🇪" },
] as const;

/** "@Name", "t.me/Name", "https://t.me/Name" -> "name"; null if it isn't a valid Telegram username. */
export function normalizeTelegramUsername(input: string) {
  const value = input.trim().replace(/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i, "").replace(/^@/, "");
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value) || value.endsWith("_")) return null;
  return value.toLowerCase();
}

/**
 * Phone number -> digits with country code (e.g. "85512345678"); null if implausible.
 * Accepts local numbers with a leading 0 ("012 345 678") and full numbers ("+855 12 345 678").
 */
export function normalizePhone(input: string, countryCode = "855") {
  const trimmed = input.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = countryCode + digits.slice(1);
  } else if (!(digits.startsWith(countryCode) && digits.length >= countryCode.length + 8)) {
    digits = countryCode + digits;
  }
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** "85512345678" -> "+855 12 345 678" (readable, not a strict national format). */
export function formatPhone(digits: string) {
  const country = [...PHONE_COUNTRIES].sort((a, b) => b.code.length - a.code.length).find((c) => digits.startsWith(c.code));
  if (!country) return `+${digits}`;
  const rest = digits.slice(country.code.length);
  const groups = rest.length > 6 ? [rest.slice(0, 2), rest.slice(2, 5), rest.slice(5)] : [rest];
  return `+${country.code} ${groups.join(" ")}`;
}

/** "sophanna@gmail.com" -> "so•••@gmail.com", so the bot can confirm the account without revealing it. */
export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!domain) return "•••";
  return `${name.slice(0, Math.min(2, name.length))}•••@${domain}`;
}

/** A phone/username connect request that is still waiting for the other person to press Start. */
export type TelegramPending = { to: string; expiresAt: string };

/** Fields to select on User for {@link pendingTelegramRequest}. */
export const TELEGRAM_STATUS_SELECT = {
  telegramChatId: true,
  telegramDisplayName: true,
  telegramPendingPhone: true,
  telegramPendingUsername: true,
  telegramPendingExpiresAt: true,
} as const;

export function pendingTelegramRequest(user: {
  telegramChatId?: string | null;
  telegramPendingPhone: string | null;
  telegramPendingUsername: string | null;
  telegramPendingExpiresAt: Date | null;
} | null | undefined): TelegramPending | null {
  if (!user || user.telegramChatId || !user.telegramPendingExpiresAt) return null;
  if (user.telegramPendingExpiresAt.getTime() <= Date.now()) return null;
  const to = user.telegramPendingUsername
    ? `@${user.telegramPendingUsername}`
    : user.telegramPendingPhone
      ? formatPhone(user.telegramPendingPhone)
      : null;
  return to ? { to, expiresAt: user.telegramPendingExpiresAt.toISOString() } : null;
}

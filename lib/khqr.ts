import { createHash } from "node:crypto";

/**
 * Dynamic KHQR (Bakong) support.
 *
 * A KHQR is an EMVCo merchant-presented QR string. A *dynamic* KHQR has the
 * amount, a bill number and an expiry baked in, so the payer cannot change the
 * amount. The MD5 of the full string is the key Bakong uses to look the
 * transfer up afterwards (check_transaction_by_md5).
 */

const DEFAULT_API_URL = "https://api-bakong.nbc.gov.kh";
export const KHQR_LIFETIME_MS = 5 * 60 * 1000;

export interface BakongConfig {
  accountId: string;
  merchantName: string;
  merchantCity: string;
  apiToken: string | null;
  apiUrl: string;
}

/** Returns null when no Bakong account is configured (static QR fallback). */
export function getBakongConfig(): BakongConfig | null {
  const accountId = process.env.BAKONG_ACCOUNT_ID?.trim();
  if (!accountId || !/^[^\s@]+@[^\s@]+$/.test(accountId)) return null;
  return {
    accountId,
    merchantName: ascii(process.env.BAKONG_MERCHANT_NAME || "Explorer Travel").slice(0, 25),
    merchantCity: ascii(process.env.BAKONG_MERCHANT_CITY || "Phnom Penh").slice(0, 15),
    apiToken: process.env.BAKONG_API_TOKEN?.trim() || null,
    apiUrl: (process.env.BAKONG_API_URL || DEFAULT_API_URL).replace(/\/+$/, ""),
  };
}

function ascii(value: string) {
  return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "").trim();
}

function tag(id: string, value: string) {
  if (value.length > 99) throw new Error(`KHQR field ${id} is too long.`);
  return `${id}${value.length.toString().padStart(2, "0")}${value}`;
}

/** CRC-16/CCITT-FALSE, as required by EMVCo tag 63. */
export function crc16(input: string) {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function createDynamicKhqr({
  config,
  amountCents,
  billNumber,
  now = Date.now(),
}: {
  config: BakongConfig;
  amountCents: number;
  billNumber: string;
  now?: number;
}) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error("Invalid KHQR amount.");
  const expiresAt = now + KHQR_LIFETIME_MS;
  const amount = String(amountCents / 100);

  const payload =
    tag("00", "01") +
    tag("01", "12") +
    tag("29", tag("00", config.accountId)) +
    tag("52", "5999") +
    tag("53", "840") +
    tag("54", amount) +
    tag("58", "KH") +
    tag("59", config.merchantName) +
    tag("60", config.merchantCity) +
    tag("62", tag("01", ascii(billNumber).slice(0, 25)) + tag("07", "Explorer")) +
    tag("99", tag("00", String(now)) + tag("01", String(expiresAt))) +
    "6304";

  const qr = payload + crc16(payload);
  return { qr, md5: createHash("md5").update(qr).digest("hex"), expiresAt: new Date(expiresAt) };
}

export type BakongCheckResult =
  | { state: "paid"; amount: number; currency: string; toAccountId: string; hash?: string }
  | { state: "not_found" }
  | { state: "error"; message: string };

/** Asks the Bakong Open API whether the transfer for this QR arrived. */
export async function checkBakongTransaction(config: BakongConfig, md5: string): Promise<BakongCheckResult> {
  if (!config.apiToken) return { state: "error", message: "Bakong API token is not configured." };
  try {
    const response = await fetch(`${config.apiUrl}/v1/check_transaction_by_md5`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ md5 }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401) return { state: "error", message: "Bakong API token is invalid or expired." };
    if (!response.ok) return { state: "error", message: `Bakong API returned ${response.status}.` };

    const result = (await response.json()) as {
      responseCode?: number;
      data?: { amount?: number; currency?: string; toAccountId?: string; hash?: string } | null;
    };
    if (result.responseCode === 0 && result.data) {
      return {
        state: "paid",
        amount: Number(result.data.amount),
        currency: String(result.data.currency ?? ""),
        toAccountId: String(result.data.toAccountId ?? ""),
        hash: result.data.hash,
      };
    }
    return { state: "not_found" };
  } catch (error) {
    return { state: "error", message: error instanceof Error ? error.message : "Bakong API request failed." };
  }
}

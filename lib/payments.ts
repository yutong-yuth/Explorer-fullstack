import { createHmac, randomInt } from "node:crypto";

import type { PaymentAttempt } from "@prisma/client";

const PAYWAY_SANDBOX_URL = "https://checkout-sandbox.payway.com.kh";
const PAYWAY_PRODUCTION_URL = "https://checkout.payway.com.kh";
const PAYPAL_SANDBOX_URL = "https://api-m.sandbox.paypal.com";
const PAYPAL_PRODUCTION_URL = "https://api-m.paypal.com";

/** BAKONG_TEST_MODE="true": for demos and assignments, KHQR asks for a small amount instead of the full price. */
export function isBakongTestMode() {
  return process.env.BAKONG_TEST_MODE === "true";
}

/** The amount a test-mode KHQR asks for (BAKONG_TEST_AMOUNT in USD, default $1.00), never more than the booking. */
export function bakongTestAmountCents(totalPrice: number) {
  const usd = Number(process.env.BAKONG_TEST_AMOUNT ?? "1");
  const cents = Number.isFinite(usd) && usd > 0 ? Math.round(usd * 100) : 100;
  return Math.min(cents, totalPrice);
}

export function getAppUrl() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXTAUTH_URL;
  if (!appUrl) throw new Error("NEXT_PUBLIC_APP_URL or NEXTAUTH_URL must be configured.");
  const parsedUrl = new URL(appUrl);
  if (process.env.NODE_ENV === "production" && parsedUrl.protocol !== "https:") {
    throw new Error("Payment return URLs must use HTTPS in production.");
  }
  return parsedUrl.origin;
}

export function getPayWayConfig() {
  const merchantId = process.env.PAYWAY_MERCHANT_ID;
  const apiKey = process.env.PAYWAY_API_KEY;
  if (!merchantId || !apiKey) throw new Error("ABA PayWay credentials are not configured.");

  const baseUrl = process.env.PAYWAY_ENV === "production" ? PAYWAY_PRODUCTION_URL : PAYWAY_SANDBOX_URL;
  return { merchantId, apiKey, baseUrl };
}

export function createPayWayTransactionId() {
  return `${Date.now()}${randomInt(1_000_000, 10_000_000)}`;
}

export function createPayWayCheckoutFields({
  amount,
  bookingId,
  bookingReference,
  email,
  fullName,
  phone,
  tourTitle,
  transactionId,
}: {
  amount: number;
  bookingId: string;
  bookingReference: string;
  email: string;
  fullName: string;
  phone: string;
  tourTitle: string;
  transactionId: string;
}) {
  const { merchantId, apiKey, baseUrl } = getPayWayConfig();
  const nameParts = fullName.trim().split(/\s+/);
  const fields: Record<string, string> = {
    req_time: new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14),
    merchant_id: merchantId,
    tran_id: transactionId,
    amount: (amount / 100).toFixed(2),
    items: Buffer.from(JSON.stringify([{ name: tourTitle, quantity: 1, price: (amount / 100).toFixed(2) }])).toString("base64"),
    shipping: "0.00",
    firstname: nameParts[0] ?? "",
    lastname: nameParts.slice(1).join(" "),
    email,
    phone,
    type: "purchase",
    payment_option: "",
    return_url: Buffer.from(`${getAppUrl()}/api/payments/aba/callback`).toString("base64"),
    cancel_url: `${getAppUrl()}/api/payments/aba/cancel?bookingId=${encodeURIComponent(bookingId)}`,
    continue_success_url: `${getAppUrl()}/account/bookings/${bookingId}?payment=success`,
    return_deeplink: "",
    currency: "USD",
    custom_fields: "",
    return_params: Buffer.from(JSON.stringify({ booking_id: bookingId, reference: bookingReference })).toString("base64"),
    payout: "",
    lifetime: "",
    additional_params: "",
    google_pay_token: "",
    skip_success_page: "0",
  };
  const signatureInput = [
    fields.req_time,
    fields.merchant_id,
    fields.tran_id,
    fields.amount,
    fields.items,
    fields.shipping,
    fields.firstname,
    fields.lastname,
    fields.email,
    fields.phone,
    fields.type,
    fields.payment_option,
    fields.return_url,
    fields.cancel_url,
    fields.continue_success_url,
    fields.return_deeplink,
    fields.currency,
    fields.custom_fields,
    fields.return_params,
    fields.payout,
    fields.lifetime,
    fields.additional_params,
    fields.google_pay_token,
    fields.skip_success_page,
  ].join("");

  fields.hash = createHmac("sha512", apiKey).update(signatureInput).digest("base64");
  return {
    action: `${baseUrl}/api/payment-gateway/v1/payments/purchase`,
    fields,
  };
}

export async function verifyPayWayPayment(attempt: PaymentAttempt) {
  const { merchantId, apiKey, baseUrl } = getPayWayConfig();
  const reqTime = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const hash = createHmac("sha512", apiKey)
    .update(`${reqTime}${merchantId}${attempt.providerTransactionId}`)
    .digest("base64");
  const response = await fetch(`${baseUrl}/api/payment-gateway/v1/payments/check-transaction-2`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ req_time: reqTime, merchant_id: merchantId, tran_id: attempt.providerTransactionId, hash }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`ABA PayWay status check failed (${response.status}).`);

  const result = (await response.json()) as {
    data?: { payment_status_code?: number; payment_status?: string; total_amount?: number };
    status?: { code?: string };
  };
  const payment = result.data;
  return Boolean(
    result.status?.code === "00" &&
    payment &&
      payment.payment_status_code === 0 &&
      payment.payment_status === "APPROVED" &&
      Number(payment.total_amount) === attempt.amount / 100
  );
}

export async function closePayWayTransaction(transactionId: string) {
  const { merchantId, apiKey, baseUrl } = getPayWayConfig();
  const reqTime = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const hash = createHmac("sha512", apiKey)
    .update(`${reqTime}${merchantId}${transactionId}`)
    .digest("base64");
  const response = await fetch(`${baseUrl}/api/payment-gateway/v1/payments/close-transaction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ req_time: reqTime, merchant_id: merchantId, tran_id: transactionId, hash }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`ABA PayWay could not close this transaction (${response.status}).`);
  const result = (await response.json()) as { status?: { code?: string } };
  return result.status?.code === "00";
}

function getPayPalConfig() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("PayPal credentials are not configured.");
  return {
    clientId,
    clientSecret,
    baseUrl: process.env.PAYPAL_ENV === "production" ? PAYPAL_PRODUCTION_URL : PAYPAL_SANDBOX_URL,
  };
}

async function getPayPalAccessToken() {
  const { clientId, clientSecret, baseUrl } = getPayPalConfig();
  const response = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`PayPal authentication failed (${response.status}).`);
  const result = (await response.json()) as { access_token?: string };
  if (!result.access_token) throw new Error("PayPal did not return an access token.");
  return { accessToken: result.access_token, baseUrl };
}

export async function createPayPalOrder({
  amount,
  bookingId,
  bookingReference,
}: {
  amount: number;
  bookingId: string;
  bookingReference: string;
}) {
  const { accessToken, baseUrl } = await getPayPalAccessToken();
  const appUrl = getAppUrl();
  const response = await fetch(`${baseUrl}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `booking-${bookingId.slice(0, 20)}-${randomInt(1_000_000, 10_000_000)}`,
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: bookingReference,
          custom_id: bookingId,
          amount: { currency_code: "USD", value: (amount / 100).toFixed(2) },
        },
      ],
      application_context: {
        brand_name: "Explore Travel",
        user_action: "PAY_NOW",
        return_url: `${appUrl}/api/payments/paypal/capture`,
        cancel_url: `${appUrl}/api/payments/paypal/cancel?bookingId=${encodeURIComponent(bookingId)}`,
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`PayPal could not create an order (${response.status}).`);
  const order = (await response.json()) as { id?: string; links?: { rel?: string; href?: string }[] };
  const approvalUrl = order.links?.find((link) => link.rel === "approve")?.href;
  if (!order.id || !approvalUrl) throw new Error("PayPal returned an incomplete order.");
  return { id: order.id, approvalUrl };
}

export async function capturePayPalOrder(orderId: string) {
  const { accessToken, baseUrl } = await getPayPalAccessToken();
  const response = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `capture-${orderId}`,
    },
    body: "{}",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`PayPal could not capture this payment (${response.status}).`);
  return (await response.json()) as {
    id?: string;
    status?: string;
    purchase_units?: {
      custom_id?: string;
      payments?: {
        captures?: { id?: string; status?: string; amount?: { value?: string; currency_code?: string } }[];
      };
    }[];
  };
}

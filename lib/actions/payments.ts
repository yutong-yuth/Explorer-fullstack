"use server";

import { denyUnless } from "@/lib/permissions";

import { PaymentProvider } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";

import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { checkBakongTransaction, createDynamicKhqr, getBakongConfig } from "@/lib/khqr";
import { finishPendingPayment, markPaymentApproved } from "@/lib/payment-records";
import {
  bakongTestAmountCents,
  createPayPalOrder,
  createPayWayCheckoutFields,
  createPayWayTransactionId,
  isBakongTestMode,
} from "@/lib/payments";

export interface StartPaymentResult {
  success: boolean;
  bookingId?: string;
  approvalUrl?: string;
  payWayAction?: string;
  payWayFields?: Record<string, string>;
  error?: string;
}

async function getPayableBooking(bookingId: string) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please sign in before paying for a booking.");
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { tour: true, travelerDetails: { take: 1 } },
  });

  if (!booking || booking.userId !== user.id) throw new Error("Booking not found.");
  if (booking.status !== "PENDING" || booking.paymentStatus !== "UNPAID") {
    throw new Error("This booking is not awaiting payment.");
  }
  const activeAttempt = await prisma.paymentAttempt.findUnique({
    where: { activeBookingId: booking.id },
  });
  if (activeAttempt && activeAttempt.provider === "BAKONG_KHQR") {
    // An open KHQR never blocks switching methods, but check it was not paid first.
    if (await settleKhqrAttempt(activeAttempt.id) === "paid") {
      throw new Error("This booking has already been paid.");
    }
    await finishPendingPayment(activeAttempt.id, "CANCELLED");
  } else if (activeAttempt) {
    throw new Error("A payment is already in progress for this booking.");
  }
  return booking;
}

function khqrAmountCents(totalPrice: number) {
  return isBakongTestMode() ? bakongTestAmountCents(totalPrice) : totalPrice;
}

function revalidateBooking(bookingId: string) {
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/reports");
  revalidatePath("/account/bookings");
  revalidatePath(`/account/bookings/${bookingId}`);
  revalidatePath(`/checkout/${bookingId}`);
}

/** Checks one KHQR attempt with Bakong and records the payment when it arrived. */
async function settleKhqrAttempt(attemptId: string): Promise<"paid" | "waiting" | "expired" | "closed" | "error"> {
  const attempt = await prisma.paymentAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.provider !== "BAKONG_KHQR") return "closed";
  if (attempt.status === "APPROVED") return "paid";
  if (attempt.status !== "PENDING") return "closed";

  const config = getBakongConfig();
  if (!config?.apiToken) return "error";
  const result = await checkBakongTransaction(config, attempt.providerTransactionId);

  if (result.state === "paid") {
    const matches =
      result.currency.toUpperCase() === "USD" &&
      result.toAccountId.toLowerCase() === config.accountId.toLowerCase() &&
      Math.round(result.amount * 100) === attempt.amount;
    if (!matches) {
      console.error("Bakong transfer did not match the KHQR attempt", attempt.id, result);
      await finishPendingPayment(attempt.id, "FAILED");
      return "error";
    }
    await markPaymentApproved(attempt.id);
    revalidateBooking(attempt.bookingId);
    return "paid";
  }
  if (result.state === "error") {
    console.error("Bakong check failed:", result.message);
    return "error";
  }
  // Small grace period: a transfer sent in the last seconds may still be settling.
  if (attempt.expiresAt && attempt.expiresAt.getTime() + 30_000 < Date.now()) {
    await finishPendingPayment(attempt.id, "CANCELLED");
    return "expired";
  }
  return "waiting";
}

export interface StartKhqrResult {
  success: boolean;
  error?: string;
  /** dynamic: amount in the QR and confirmed automatically; manual: amount in the QR, admin confirms; static: fixed image. */
  mode?: "dynamic" | "manual" | "static";
  attemptId?: string;
  qrImage?: string;
  amountCents?: number;
  merchantName?: string;
  expiresAt?: string;
}

export async function startKhqrPayment(bookingId: string): Promise<StartKhqrResult> {
  try {
    const booking = await getPayableBooking(bookingId);
    const config = getBakongConfig();
    const amountCents = khqrAmountCents(booking.totalPrice);
    if (!config) return { success: true, mode: "static", amountCents };

    const khqr = createDynamicKhqr({ config, amountCents, billNumber: booking.reference });
    const qrImage = await QRCode.toDataURL(khqr.qr, { errorCorrectionLevel: "M", margin: 1, width: 640 });

    if (!config.apiToken) {
      return {
        success: true,
        mode: "manual",
        qrImage,
        amountCents,
        merchantName: config.merchantName,
        expiresAt: khqr.expiresAt.toISOString(),
      };
    }

    const attempt = await prisma.paymentAttempt.create({
      data: {
        bookingId: booking.id,
        activeBookingId: booking.id,
        provider: "BAKONG_KHQR",
        providerTransactionId: khqr.md5,
        qrPayload: khqr.qr,
        expiresAt: khqr.expiresAt,
        amount: amountCents,
        currency: "USD",
      },
    });

    return {
      success: true,
      mode: "dynamic",
      attemptId: attempt.id,
      qrImage,
      amountCents,
      merchantName: config.merchantName,
      expiresAt: khqr.expiresAt.toISOString(),
    };
  } catch (error) {
    console.error("Could not start KHQR payment:", error);
    return { success: false, error: error instanceof Error ? error.message : "Could not create the KHQR code." };
  }
}

export async function checkKhqrPayment(attemptId: string) {
  const user = await getCurrentUser();
  if (!user) return { status: "closed" as const };
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { id: attemptId },
    select: { booking: { select: { userId: true } } },
  });
  if (!attempt || attempt.booking.userId !== user.id) return { status: "closed" as const };
  return { status: await settleKhqrAttempt(attemptId) };
}

export async function startPayWayPayment(bookingId: string): Promise<StartPaymentResult> {
  try {
    const booking = await getPayableBooking(bookingId);
    const transactionId = createPayWayTransactionId();
    const checkout = createPayWayCheckoutFields({
      amount: booking.totalPrice,
      bookingId: booking.id,
      bookingReference: booking.reference,
      email: booking.contactEmail,
      fullName: booking.travelerDetails[0]?.fullName ?? "",
      phone: booking.contactPhone ?? "",
      tourTitle: booking.tour.title,
      transactionId,
    });

    await prisma.paymentAttempt.create({
      data: {
        bookingId: booking.id,
        activeBookingId: booking.id,
        provider: PaymentProvider.ABA_PAYWAY,
        providerTransactionId: transactionId,
        amount: booking.totalPrice,
        currency: "USD",
      },
    });

    return {
      success: true,
      bookingId: booking.id,
      payWayAction: checkout.action,
      payWayFields: checkout.fields,
    };
  } catch (error) {
    console.error("Could not start ABA PayWay checkout:", error);
    return { success: false, error: error instanceof Error ? error.message : "Could not start this payment." };
  }
}

export async function startPayPalPayment(bookingId: string): Promise<StartPaymentResult> {
  try {
    const booking = await getPayableBooking(bookingId);
    const order = await createPayPalOrder({
      amount: booking.totalPrice,
      bookingId: booking.id,
      bookingReference: booking.reference,
    });

    await prisma.paymentAttempt.create({
      data: {
        bookingId: booking.id,
        activeBookingId: booking.id,
        provider: PaymentProvider.PAYPAL,
        providerTransactionId: order.id,
        amount: booking.totalPrice,
        currency: "USD",
      },
    });

    return { success: true, bookingId: booking.id, approvalUrl: order.approvalUrl };
  } catch (error) {
    console.error("Could not start PayPal checkout:", error);
    return { success: false, error: error instanceof Error ? error.message : "Could not start this payment." };
  }
}

export async function submitBakongPayment({
  bookingId,
  amount,
}: {
  bookingId: string;
  amount: string;
}) {
  try {
    const booking = await getPayableBooking(bookingId);
    const amountValue = Number(amount);
    const amountInCents = Math.round(amountValue * 100);
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || !Number.isFinite(amountValue) ||
      amountInCents < 1 || amountInCents > booking.totalPrice) {
      return { success: false, error: "Enter a valid amount paid." };
    }
    if (!isBakongTestMode() && amountInCents !== booking.totalPrice) {
      return { success: false, error: "Please pay the full booking amount before submitting payment." };
    }
    // Test mode: anything from the test amount ($1.00) up to the full price is accepted.
    if (isBakongTestMode() && amountInCents < bakongTestAmountCents(booking.totalPrice)) {
      return { success: false, error: `Enter at least $${(bakongTestAmountCents(booking.totalPrice) / 100).toFixed(2)}.` };
    }

    await prisma.paymentAttempt.create({
      data: {
        bookingId: booking.id,
        activeBookingId: booking.id,
        provider: PaymentProvider.BAKONG_MANUAL,
        providerTransactionId: `BAKONG-${randomUUID()}`,
        amount: amountInCents,
        currency: "USD",
      },
    });

    revalidatePath(`/account/bookings/${booking.id}`);
    revalidatePath("/admin/bookings");
    return { success: true };
  } catch (error) {
    console.error("Could not submit Bakong payment for review:", error);
    return { success: false, error: error instanceof Error ? error.message : "Could not submit this payment." };
  }
}

export async function confirmBakongPayment(attemptId: string) {
  const denied = await denyUnless("bookings", "edit");
  if (denied) return denied;
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { id: attemptId },
    include: { booking: true },
  });

  if (!attempt || attempt.provider !== PaymentProvider.BAKONG_MANUAL || attempt.status !== "PENDING") {
    return { success: false, error: "This Bakong payment is no longer awaiting review." };
  }
  if (attempt.booking.paymentStatus !== "UNPAID") {
    return { success: false, error: "This booking is not awaiting payment." };
  }
  if (process.env.BAKONG_TEST_MODE !== "true" && attempt.amount !== attempt.booking.totalPrice) {
    return { success: false, error: "The submitted amount does not match the booking total." };
  }

  await markPaymentApproved(attempt.id);
  revalidatePath("/admin/bookings");
  revalidatePath("/account/bookings");
  revalidatePath(`/account/bookings/${attempt.bookingId}`);
  revalidatePath(`/account/bookings/${attempt.bookingId}/invoice`);
  return { success: true };
}

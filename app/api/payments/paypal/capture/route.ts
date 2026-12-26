import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { finishPendingPayment, markPaymentApproved } from "@/lib/payment-records";
import { capturePayPalOrder, getAppUrl } from "@/lib/payments";

function bookingUrl(bookingId: string, result: string) {
  return new URL(`/account/bookings/${bookingId}?payment=${result}`, getAppUrl());
}

export async function GET(request: Request) {
  const orderId = new URL(request.url).searchParams.get("token");
  if (!orderId) return NextResponse.redirect(new URL("/", getAppUrl()));

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { providerTransactionId: orderId },
    include: { booking: true },
  });
  if (!attempt || attempt.provider !== "PAYPAL") {
    return NextResponse.redirect(new URL("/", getAppUrl()));
  }

  const user = await getCurrentUser();
  if (!user || attempt.booking.userId !== user.id) {
    const loginUrl = new URL("/login", getAppUrl());
    loginUrl.searchParams.set("callbackUrl", `/api/payments/paypal/capture?token=${encodeURIComponent(orderId)}`);
    return NextResponse.redirect(loginUrl);
  }

  if (attempt.status === "APPROVED" && attempt.booking.paymentStatus === "PAID") {
    return NextResponse.redirect(bookingUrl(attempt.bookingId, "success"));
  }
  if (attempt.status === "CANCELLED" || attempt.status === "FAILED") {
    return NextResponse.redirect(bookingUrl(attempt.bookingId, attempt.status === "CANCELLED" ? "cancelled" : "failed"));
  }

  try {
    const capture = await capturePayPalOrder(orderId);
    const purchaseUnit = capture.purchase_units?.[0];
    const paymentCapture = purchaseUnit?.payments?.captures?.[0];
    const isValid =
      capture.id === orderId &&
      capture.status === "COMPLETED" &&
      purchaseUnit?.custom_id === attempt.bookingId &&
      paymentCapture?.status === "COMPLETED" &&
      paymentCapture.amount?.currency_code === attempt.currency &&
      Number(paymentCapture.amount.value) === attempt.amount / 100;

    if (!isValid) {
      await finishPendingPayment(attempt.id, "FAILED");
      return NextResponse.redirect(bookingUrl(attempt.bookingId, "failed"));
    }

    await markPaymentApproved(attempt.id);

    const updatedAttempt = await prisma.paymentAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    return NextResponse.redirect(
      bookingUrl(attempt.bookingId, updatedAttempt.status === "APPROVED" ? "success" : "pending")
    );
  } catch (error) {
    console.error("Could not capture PayPal order:", error);
    return NextResponse.redirect(bookingUrl(attempt.bookingId, "verify-error"));
  }
}

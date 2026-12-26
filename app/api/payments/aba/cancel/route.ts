import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { finishPendingPayment, markPaymentApproved } from "@/lib/payment-records";
import { closePayWayTransaction, getAppUrl, verifyPayWayPayment } from "@/lib/payments";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const bookingId = url.searchParams.get("bookingId");
  if (!bookingId) return NextResponse.redirect(new URL("/", getAppUrl()));

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, userId: true, paymentStatus: true },
  });
  if (!booking) return NextResponse.redirect(new URL("/", getAppUrl()));

  const user = await getCurrentUser();
  if (!user || booking.userId !== user.id) {
    const loginUrl = new URL("/login", getAppUrl());
    loginUrl.searchParams.set("callbackUrl", `/api/payments/aba/cancel?bookingId=${encodeURIComponent(bookingId)}`);
    return NextResponse.redirect(loginUrl);
  }
  if (booking.paymentStatus === "PAID") {
    return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=success`, getAppUrl()));
  }

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { activeBookingId: booking.id },
  });
  if (!attempt || attempt.provider !== "ABA_PAYWAY") {
    return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=cancelled`, getAppUrl()));
  }

  try {
    if (await verifyPayWayPayment(attempt)) {
      await markPaymentApproved(attempt.id);
      return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=success`, getAppUrl()));
    }

    if (await closePayWayTransaction(attempt.providerTransactionId)) {
      await finishPendingPayment(attempt.id, "CANCELLED");
      const currentAttempt = await prisma.paymentAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
      if (currentAttempt.status === "APPROVED") {
        return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=success`, getAppUrl()));
      }
      return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=cancelled`, getAppUrl()));
    }

    if (await verifyPayWayPayment(attempt)) {
      await markPaymentApproved(attempt.id);
      return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=success`, getAppUrl()));
    }

    return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=pending`, getAppUrl()));
  } catch (error) {
    console.error("Could not close ABA PayWay checkout:", error);
    return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=verify-error`, getAppUrl()));
  }
}

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { finishPendingPayment } from "@/lib/payment-records";
import { getAppUrl } from "@/lib/payments";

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
    loginUrl.searchParams.set("callbackUrl", `/api/payments/paypal/cancel?bookingId=${encodeURIComponent(bookingId)}`);
    return NextResponse.redirect(loginUrl);
  }
  if (booking.paymentStatus === "PAID") {
    return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=success`, getAppUrl()));
  }

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { activeBookingId: booking.id },
    select: { id: true, provider: true },
  });
  if (attempt?.provider === "PAYPAL") await finishPendingPayment(attempt.id, "CANCELLED");

  return NextResponse.redirect(new URL(`/account/bookings/${booking.id}?payment=cancelled`, getAppUrl()));
}

import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { finishPendingPayment, markPaymentApproved } from "@/lib/payment-records";
import { getAppUrl, verifyPayWayPayment } from "@/lib/payments";

export async function POST(request: Request) {
  let payload: { tran_id?: unknown };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payment callback." }, { status: 400 });
  }

  if (typeof payload.tran_id !== "string" || payload.tran_id.length > 20) {
    return NextResponse.json({ error: "Invalid payment transaction ID." }, { status: 400 });
  }

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { providerTransactionId: payload.tran_id },
    include: { booking: true },
  });
  if (!attempt || attempt.provider !== "ABA_PAYWAY") {
    return NextResponse.json({ error: "Payment transaction not found." }, { status: 404 });
  }

  try {
    const approved = await verifyPayWayPayment(attempt);
    if (approved) {
      await markPaymentApproved(attempt.id);
    } else {
      await finishPendingPayment(attempt.id, "FAILED");
    }

    const currentAttempt = await prisma.paymentAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    const result =
      currentAttempt.status === "APPROVED"
        ? "success"
        : currentAttempt.status === "CANCELLED"
          ? "cancelled"
          : approved
            ? "pending"
            : "failed";
    return NextResponse.redirect(
      new URL(`/account/bookings/${attempt.bookingId}?payment=${result}`, getAppUrl()),
      303
    );
  } catch (error) {
    console.error("Could not verify ABA PayWay callback:", error);
    return NextResponse.redirect(
      new URL(`/account/bookings/${attempt.bookingId}?payment=verify-error`, getAppUrl()),
      303
    );
  }
}

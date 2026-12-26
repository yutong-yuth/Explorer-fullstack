import { prisma } from "@/lib/db";
import { notifyBookingPaid } from "@/lib/telegram";

export async function markPaymentApproved(attemptId: string) {
  const bookingId = await prisma.$transaction(async (tx) => {
    const attempt = await tx.paymentAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new Error("Payment attempt not found.");
    if (attempt.status !== "APPROVED") {
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: "APPROVED", activeBookingId: null },
      });
    }

    await tx.booking.updateMany({
      where: { id: attempt.bookingId, paymentStatus: "UNPAID" },
      data: { paymentStatus: "PAID" },
    });
    await tx.booking.updateMany({
      where: { id: attempt.bookingId, status: "PENDING" },
      data: { status: "CONFIRMED" },
    });
    return attempt.bookingId;
  });

  // Send the ticket to the customer's Telegram (once; does nothing if not connected).
  await notifyBookingPaid(bookingId);
  return true;
}

export async function finishPendingPayment(attemptId: string, status: "FAILED" | "CANCELLED") {
  await prisma.paymentAttempt.updateMany({
    where: { id: attemptId, status: "PENDING" },
    data: { status, activeBookingId: null },
  });
}

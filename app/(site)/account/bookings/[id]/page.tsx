import { format } from "date-fns";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { markPaymentApproved } from "@/lib/payment-records";
import { verifyPayWayPayment } from "@/lib/payments";
import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { LocalizedText } from "@/lib/language";
import { TelegramTicketCard } from "@/components/telegram/telegram-ticket-card";
import { hasTelegramBotConfig } from "@/lib/telegram";
import { TELEGRAM_STATUS_SELECT, pendingTelegramRequest } from "@/lib/telegram-connect";
import { telegramTicketState } from "@/lib/telegram-ticket-state";

export const metadata = { title: "Booking details" };

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { payment?: string };
}) {
  const user = await requireUser();

  const include = { tour: true, tourDate: true, travelerDetails: true, paymentAttempts: true } as const;
  const foundBooking = await prisma.booking.findUnique({
    where: { id: params.id },
    include,
  });

  if (!foundBooking || foundBooking.userId !== user.id) notFound();
  let booking = foundBooking;

  if (searchParams?.payment === "success" && booking.paymentStatus === "UNPAID") {
    try {
      const attempt = await prisma.paymentAttempt.findFirst({
        where: { bookingId: booking.id, provider: "ABA_PAYWAY", status: "PENDING" },
        orderBy: { createdAt: "desc" },
      });
      if (attempt && await verifyPayWayPayment(attempt)) {
        await markPaymentApproved(attempt.id);
        const refreshedBooking = await prisma.booking.findUnique({ where: { id: booking.id }, include });
        if (!refreshedBooking) throw new Error("Booking disappeared while verifying payment.");
        booking = refreshedBooking;
      }
    } catch (error) {
      console.error("Could not verify ABA PayWay return:", error);
    }
  }

  const pendingBakongAttempt = booking.paymentAttempts.some(
    (attempt) => attempt.provider === "BAKONG_MANUAL" && attempt.status === "PENDING"
  );
  const pendingOtherAttempt = booking.paymentAttempts.some(
    (attempt) =>
      attempt.provider !== "BAKONG_MANUAL" && attempt.provider !== "BAKONG_KHQR" && attempt.status === "PENDING"
  );
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: TELEGRAM_STATUS_SELECT });
  const showTelegram = hasTelegramBotConfig() && booking.status !== "CANCELLED";
  const telegramState = telegramTicketState({
    paid: booking.paymentStatus === "PAID",
    connected: Boolean(account?.telegramChatId),
    sentAt: booking.telegramInvoiceSentAt,
  });

  return (
    <div>
      <Link href="/account/bookings" className="text-sm text-muted-foreground hover:text-foreground">
        <LocalizedText text="← Back to bookings" />
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl">{booking.tour.title}</h1>
        <div className="flex gap-2">
          <Badge variant={booking.status === "CONFIRMED" ? "success" : booking.status === "CANCELLED" ? "destructive" : "warning"}>
            <LocalizedText text={booking.status} />
          </Badge>
          <Badge variant={booking.paymentStatus === "PAID" ? "success" : "outline"}><LocalizedText text={booking.paymentStatus} /></Badge>
        </div>
      </div>
      <p className="mt-1 font-mono text-sm text-muted-foreground">{booking.reference}</p>
      {searchParams?.payment === "success" && booking.paymentStatus !== "PAID" && (
        <p role="status" className="mt-4 rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          <LocalizedText text="Payment is still processing. Refresh this page shortly." />
        </p>
      )}
      {searchParams?.payment === "cancelled" && (
        <p role="status" className="mt-4 rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          <LocalizedText text="Payment was cancelled. This booking is still unpaid." />
        </p>
      )}
      {searchParams?.payment === "failed" && (
        <p role="status" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          <LocalizedText text="Payment could not be completed. Your booking is still unpaid." />
        </p>
      )}
      {searchParams?.payment === "pending" && (
        <p role="status" className="mt-4 rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          <LocalizedText text="Payment is still processing. Refresh this page shortly." />
        </p>
      )}
      {searchParams?.payment === "verify-error" && (
        <p role="status" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          <LocalizedText text="We could not verify your payment yet. Contact support if you were charged." />
        </p>
      )}
      {booking.paymentStatus === "PAID" && (
        <p role="status" className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700">
          <LocalizedText text="Payment received and confirmed." />
        </p>
      )}
      {booking.paymentStatus === "PAID" && (
        <Link
          href={`/account/bookings/${booking.id}/invoice`}
          className="mt-4 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          View invoice
        </Link>
      )}
      {showTelegram && (
        <TelegramTicketCard
          className="mt-4 max-w-lg"
          bookingId={booking.id}
          state={telegramState}
          sentAt={booking.telegramInvoiceSentAt?.toISOString() ?? null}
          paid={booking.paymentStatus === "PAID"}
          connectedAs={account?.telegramDisplayName}
          pending={pendingTelegramRequest(account)}
        />
      )}
      {pendingBakongAttempt && (
        <p role="status" className="mt-4 rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          Your Bakong transfer was submitted. We will confirm payment after an admin verifies it.
        </p>
      )}
      {pendingOtherAttempt && (
        <p role="status" className="mt-4 rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          Your payment is processing. Refresh this page shortly for an update.
        </p>
      )}
      {booking.status === "PENDING" && booking.paymentStatus === "UNPAID" &&
        !pendingBakongAttempt && !pendingOtherAttempt && (
        <section className="mt-6 flex max-w-lg flex-wrap items-center justify-between gap-4 rounded-2xl border border-sunset/30 bg-sunset/5 p-5">
          <div>
            <h2 className="font-display text-lg"><LocalizedText text="Complete your payment" /></h2>
            <p className="text-sm text-muted-foreground">
              {formatCurrency(booking.totalPrice)} · <LocalizedText text="KHQR, card or PayPal" />
            </p>
          </div>
          <Link
            href={`/checkout/${booking.id}`}
            className="inline-flex h-11 items-center rounded-full bg-sunset px-6 text-sm font-medium text-sunset-foreground shadow-sm shadow-sunset/30 hover:brightness-105"
          >
            <LocalizedText text="Pay now" />
          </Link>
        </section>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg"><LocalizedText text="Booking information" /></h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Departure" value={`${format(booking.tourDate.startDate, "MMM d, yyyy")} — ${format(booking.tourDate.endDate, "MMM d, yyyy")}`} />
            <Row label="Travelers" value={String(booking.travelers)} />
            <Row label="Price per person" value={formatCurrency(booking.pricePerPerson)} />
            <Row label="Total price" value={formatCurrency(booking.totalPrice)} />
            <Row label="Contact email" value={booking.contactEmail} />
            <Row label="Contact phone" value={booking.contactPhone ?? "—"} />
          </dl>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg"><LocalizedText text="Traveler information" /></h2>
          <div className="mt-4 space-y-4">
            {booking.travelerDetails.map((t) => (
              <div key={t.id} className="border-b border-border pb-3 text-sm last:border-0 last:pb-0">
                <p className="font-medium">{t.fullName}</p>
                <p className="text-muted-foreground">{t.nationality}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-border pb-3 last:border-0">
      <dt className="text-muted-foreground"><LocalizedText text={label} /></dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

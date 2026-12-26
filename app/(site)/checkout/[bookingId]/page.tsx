import { CheckCircle2, FileText, Mail } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { CheckoutPayment } from "@/components/checkout/checkout-payment";
import { CheckoutLayout, OrderSummary } from "@/components/checkout/checkout-shell";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { getBakongConfig } from "@/lib/khqr";
import { bakongTestAmountCents, isBakongTestMode } from "@/lib/payments";
import { LocalizedText } from "@/lib/language";
import { TelegramTicketCard } from "@/components/telegram/telegram-ticket-card";
import { hasTelegramBotConfig } from "@/lib/telegram";
import { TELEGRAM_STATUS_SELECT, pendingTelegramRequest } from "@/lib/telegram-connect";
import { telegramTicketState } from "@/lib/telegram-ticket-state";

export const metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

export default async function CheckoutPaymentPage({ params }: { params: { bookingId: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(`/checkout/${params.bookingId}`)}`);

  const booking = await prisma.booking.findUnique({
    where: { id: params.bookingId },
    include: {
      tour: {
        include: {
          images: { orderBy: { position: "asc" }, take: 1 },
          destination: { select: { name: true } },
          country: { select: { name: true } },
        },
      },
      tourDate: true,
      paymentAttempts: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!booking || booking.userId !== user.id) notFound();
  if (booking.status === "CANCELLED") redirect(`/account/bookings/${booking.id}`);

  const paid = booking.paymentStatus === "PAID";
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: TELEGRAM_STATUS_SELECT });
  const telegram = hasTelegramBotConfig() ? (
    <TelegramTicketCard
      bookingId={booking.id}
      paid={paid}
      sentAt={booking.telegramInvoiceSentAt?.toISOString() ?? null}
      state={telegramTicketState({ paid, connected: Boolean(account?.telegramChatId), sentAt: booking.telegramInvoiceSentAt })}
      connectedAs={account?.telegramDisplayName}
      pending={pendingTelegramRequest(account)}
      className={paid ? "mx-auto mt-8 max-w-md" : "mt-5"}
    />
  ) : null;
  const summary = (
    <OrderSummary
      tourTitle={booking.tour.title}
      tourSlug={booking.tour.slug}
      image={booking.tour.images[0]?.url}
      place={`${booking.tour.destination.name}, ${booking.tour.country.name}`}
      durationDays={booking.tour.durationDays}
      startDate={booking.tourDate.startDate}
      endDate={booking.tourDate.endDate}
      travelers={booking.travelers}
      basePrice={booking.tour.price}
      pricePerPerson={booking.pricePerPerson}
      reference={booking.reference}
    />
  );

  if (paid) {
    return (
      <CheckoutLayout current={3} summary={summary}>
        <section className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm sm:p-12">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </span>
          <h1 className="mt-5 font-display text-3xl"><LocalizedText text="You're going! Booking confirmed." /></h1>
          <p className="mx-auto mt-3 max-w-md text-muted-foreground">
            <LocalizedText text="We've received your payment. Your booking reference is" />{" "}
            <span className="whitespace-nowrap font-mono font-semibold text-foreground">{booking.reference}</span>.
          </p>
          <p className="mx-auto mt-2 flex max-w-md items-center justify-center gap-1.5 text-sm text-muted-foreground">
            <Mail className="h-4 w-4" /> {booking.contactEmail}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="sunset">
              <Link href={`/account/bookings/${booking.id}`}><LocalizedText text="View my booking" /></Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/account/bookings/${booking.id}/invoice`}>
                <FileText className="h-4 w-4" /> <LocalizedText text="View invoice" />
              </Link>
            </Button>
          </div>
          {telegram}
        </section>
      </CheckoutLayout>
    );
  }

  const pendingManual = booking.paymentAttempts.some((attempt) => attempt.provider === "BAKONG_MANUAL");
  const pendingRedirect = booking.paymentAttempts.find(
    (attempt): attempt is typeof attempt & { provider: "PAYPAL" | "ABA_PAYWAY" } =>
      attempt.provider === "PAYPAL" || attempt.provider === "ABA_PAYWAY"
  );
  const bakong = getBakongConfig();

  return (
    <CheckoutLayout
      current={2}
      backHref={`/account/bookings/${booking.id}`}
      backLabel="View booking"
      summary={summary}
      summaryTotal={new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(booking.totalPrice / 100)}
    >
      {pendingManual ? (
        <section className="rounded-2xl border border-border bg-card p-8 shadow-sm">
          <h1 className="font-display text-2xl"><LocalizedText text="Payment under review" /></h1>
          <p className="mt-2 text-muted-foreground">
            <LocalizedText text="Your Bakong transfer was submitted. We will confirm payment after an admin verifies it." />
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link href={`/account/bookings/${booking.id}`}><LocalizedText text="View my booking" /></Link>
          </Button>
        </section>
      ) : (
        <>
        <CheckoutPayment
          bookingId={booking.id}
          totalAmountCents={booking.totalPrice}
          payWayEnabled={Boolean(process.env.PAYWAY_MERCHANT_ID && process.env.PAYWAY_API_KEY)}
          payPalEnabled={Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET)}
          khqrAutoConfirm={Boolean(bakong?.apiToken)}
          bakongTestMode={isBakongTestMode()}
          testAmountCents={bakongTestAmountCents(booking.totalPrice)}
          redirectInProgress={pendingRedirect?.provider ?? null}
        />
        {/* Optional extra, so it sits below the thing the visitor came here to do. */}
        {telegram}
        </>
      )}
    </CheckoutLayout>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";

import { BookingInvoice } from "@/components/invoice/booking-invoice";
import { PrintInvoiceButton } from "@/components/invoice/print-button";
import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { paymentMethodLabel } from "@/lib/queries-reports";

export const metadata = { title: "Booking invoice" };

export default async function BookingInvoicePage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const booking = await prisma.booking.findUnique({
    where: { id: params.id },
    include: {
      tour: true,
      tourDate: true,
      paymentAttempts: { where: { status: "APPROVED" }, orderBy: { updatedAt: "desc" }, take: 1 },
    },
  });

  if (!booking || booking.userId !== user.id || booking.paymentStatus !== "PAID") notFound();
  const payment = booking.paymentAttempts[0];
  const amountReceived = payment?.amount ?? booking.totalPrice;
  const testPayment = process.env.BAKONG_TEST_MODE === "true" && amountReceived < booking.totalPrice;

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
        <Link href={`/account/bookings/${booking.id}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to booking
        </Link>
        <PrintInvoiceButton />
      </div>
      <BookingInvoice
        data={{
          reference: booking.reference,
          issuedAt: payment?.updatedAt ?? booking.updatedAt,
          bookedAt: booking.createdAt,
          customerName: user.name ?? booking.contactEmail,
          customerPhone: booking.contactPhone,
          tourTitle: booking.tour.title,
          startDate: booking.tourDate.startDate,
          endDate: booking.tourDate.endDate,
          travelers: booking.travelers,
          pricePerPerson: booking.pricePerPerson,
          totalPrice: booking.totalPrice,
          status: booking.status,
          paymentStatus: booking.paymentStatus,
          amountReceived,
          paymentMethod: paymentMethodLabel(payment?.provider),
          paidAt: payment?.updatedAt ?? null,
          testPayment,
        }}
        footnote="Thank you for travelling with Explorer. This invoice is always available in your Explorer account under My bookings."
      />
    </div>
  );
}

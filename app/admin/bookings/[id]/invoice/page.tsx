import Link from "next/link";
import { notFound } from "next/navigation";

import { BookingInvoice } from "@/components/invoice/booking-invoice";
import { PrintInvoiceButton } from "@/components/invoice/print-button";
import { prisma } from "@/lib/db";
import { requirePageAccess } from "@/lib/permissions";
import { paymentMethodLabel } from "@/lib/queries-reports";

export const metadata = { title: "Booking invoice" };
export const dynamic = "force-dynamic";

/** Staff view of any customer's invoice. Unpaid bookings show the amount due, so it can be sent as a bill. */
export default async function AdminBookingInvoicePage({ params }: { params: { id: string } }) {
  await requirePageAccess("bookings");
  const booking = await prisma.booking.findUnique({
    where: { id: params.id },
    include: {
      user: { select: { name: true, email: true } },
      tour: { select: { title: true } },
      tourDate: { select: { startDate: true, endDate: true } },
      paymentAttempts: { where: { status: "APPROVED" }, orderBy: { updatedAt: "desc" }, take: 1 },
    },
  });
  if (!booking) notFound();

  const payment = booking.paymentAttempts[0];
  const paid = booking.paymentStatus === "PAID";
  const amountReceived = paid ? (payment?.amount ?? booking.totalPrice) : undefined;
  const testPayment = paid && process.env.BAKONG_TEST_MODE === "true" && (amountReceived ?? 0) < booking.totalPrice;

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <Link href="/admin/bookings" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to bookings
        </Link>
        <PrintInvoiceButton />
      </div>
      <BookingInvoice
        data={{
          reference: booking.reference,
          issuedAt: paid ? (payment?.updatedAt ?? booking.updatedAt) : new Date(),
          bookedAt: booking.createdAt,
          customerName: booking.user.name ?? booking.contactEmail,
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
          paymentMethod: paid ? paymentMethodLabel(payment?.provider) : undefined,
          paidAt: paid ? (payment?.updatedAt ?? null) : null,
          testPayment,
        }}
        footnote={
          booking.paymentStatus === "UNPAID" && booking.status !== "CANCELLED"
            ? "Please pay the amount due before your departure date. You can pay online from My bookings in your Explorer account."
            : "Thank you for travelling with Explorer."
        }
      />
    </div>
  );
}

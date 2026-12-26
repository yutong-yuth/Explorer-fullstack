"use client";

import type { Booking, BookingStatus, PaymentAttempt, PaymentStatus, Tour, TourDate, User } from "@prisma/client";
import { format } from "date-fns";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { Badge } from "@/components/ui/badge";
import { updateBookingStatus } from "@/lib/actions/admin";
import { confirmBakongPayment } from "@/lib/actions/payments";
import { formatCurrency } from "@/lib/utils";

type Row = Booking & { user: User; tour: Tour; tourDate: TourDate; paymentAttempts: PaymentAttempt[] };

const statusFilters = ["", "PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];

const statusVariant: Record<BookingStatus, any> = {
  PENDING: "warning",
  CONFIRMED: "success",
  CANCELLED: "destructive",
  COMPLETED: "default",
};

export function BookingsTable({ bookings, activeStatus }: { bookings: Row[]; activeStatus?: string }) {
  const router = useRouter();

  async function setStatus(bookingId: string, status: BookingStatus) {
    const result = await updateBookingStatus({ bookingId, status });
    if (result.success) {
      toast.success(`Booking marked ${status.toLowerCase()}`);
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  async function setPayment(bookingId: string, paymentStatus: PaymentStatus) {
    const result = await updateBookingStatus({ bookingId, paymentStatus });
    if (result.success) {
      toast.success(`Payment marked ${paymentStatus.toLowerCase()}`);
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2">
        {statusFilters.map((s) => (
          <Link
            key={s}
            href={s ? `/admin/bookings?status=${s}` : "/admin/bookings"}
            className={`rounded-full border px-4 py-1.5 text-xs font-medium ${
              (activeStatus ?? "") === s
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-secondary"
            }`}
          >
            {s || "All"}
          </Link>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[1040px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Booking</th>
              <th className="px-5 py-3">Customer</th>
              <th className="px-5 py-3">Tour</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">Total</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Payment</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap px-5 py-4 font-mono text-xs">{b.reference}</td>
                <td className="px-5 py-4">
                  <p className="font-medium">{b.user.name}</p>
                  <p className="text-xs text-muted-foreground">{b.user.email}</p>
                </td>
                <td className="px-5 py-4">{b.tour.title}</td>
                <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">{format(b.tourDate.startDate, "MMM d, yyyy")}</td>
                <td className="px-5 py-4">{formatCurrency(b.totalPrice)}</td>
                <td className="px-5 py-4">
                  <select
                    defaultValue={b.status}
                    onChange={(e) => setStatus(b.id, e.target.value as BookingStatus)}
                    className="rounded-full border-0 bg-transparent py-2 text-xs font-medium"
                  >
                    {Object.keys(statusVariant).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-5 py-4">
                  <select
                    defaultValue={b.paymentStatus}
                    onChange={(e) => setPayment(b.id, e.target.value as PaymentStatus)}
                    disabled={b.paymentAttempts.some((attempt) => attempt.status === "PENDING")}
                    className="rounded-full border-0 bg-transparent py-2 text-xs font-medium"
                  >
                    <option value="UNPAID">UNPAID</option>
                    <option value="PAID">PAID</option>
                    <option value="REFUNDED">REFUNDED</option>
                  </select>
                  {b.paymentAttempts
                    .filter((attempt) => attempt.status === "PENDING")
                    .map((attempt) => (
                      <div key={attempt.id} className="mt-2 space-y-1">
                        <p className="text-xs text-muted-foreground">Amount reported: {formatCurrency(attempt.amount)}</p>
                        <ConfirmButton
                          label="Confirm Bakong payment"
                          title="Confirm this Bakong transfer?"
                          description={`Verify the transfer in Bakong before approving the reported amount of ${formatCurrency(attempt.amount)} for booking ${b.reference}.`}
                          action={() => confirmBakongPayment(attempt.id)}
                          onDone={() => router.refresh()}
                        />
                      </div>
                    ))}
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/admin/bookings/${b.id}/invoice`}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-primary hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Invoice
                    </Link>
                    <ConfirmButton
                      label="Cancel"
                      title="Cancel this booking?"
                      description={`This will mark booking ${b.reference} as cancelled. The customer will need to be notified separately.`}
                      action={() => updateBookingStatus({ bookingId: b.id, status: "CANCELLED" })}
                      onDone={() => router.refresh()}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {bookings.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No bookings found.</p>}
      </div>
    </div>
  );
}

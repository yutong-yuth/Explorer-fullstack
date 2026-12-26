import { BookingStatus, PaymentStatus, Prisma } from "@prisma/client";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { LocalizedText } from "@/lib/language";

export const metadata = { title: "My bookings" };

const bookingStatuses = ["ALL", ...Object.values(BookingStatus)] as const;
const paymentStatuses = ["ALL", ...Object.values(PaymentStatus)] as const;
const pageSize = 20;

const statusVariant = {
  PENDING: "warning",
  CONFIRMED: "success",
  CANCELLED: "destructive",
  COMPLETED: "default",
} as const;

function parseDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export default async function MyBookingsPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string; payment?: string; from?: string; to?: string; page?: string };
}) {
  const user = await requireUser();
  const q = searchParams.q?.trim().slice(0, 100) ?? "";
  const status = bookingStatuses.includes(searchParams.status as (typeof bookingStatuses)[number])
    ? searchParams.status!
    : "ALL";
  const payment = paymentStatuses.includes(searchParams.payment as (typeof paymentStatuses)[number])
    ? searchParams.payment!
    : "ALL";
  const from = parseDate(searchParams.from);
  const to = parseDate(searchParams.to);
  const where: Prisma.BookingWhereInput = { userId: user.id };

  if (status !== "ALL") where.status = status as BookingStatus;
  if (payment !== "ALL") where.paymentStatus = payment as PaymentStatus;
  if (q) {
    where.OR = [
      { reference: { contains: q, mode: "insensitive" } },
      { tour: { is: { title: { contains: q, mode: "insensitive" } } } },
      { tour: { is: { destination: { name: { contains: q, mode: "insensitive" } } } } },
    ];
  }
  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lt: new Date(to.getTime() + 24 * 60 * 60 * 1000) } : {}),
    };
  }

  const count = await prisma.booking.count({ where });
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const requestedPage = Number(searchParams.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1;
  const bookings = await prisma.booking.findMany({
    where,
    include: { tour: { include: { destination: true, country: true } }, tourDate: true },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  function pageHref(nextPage: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "ALL") params.set("status", status);
    if (payment !== "ALL") params.set("payment", payment);
    if (from) params.set("from", from.toISOString().slice(0, 10));
    if (to) params.set("to", to.toISOString().slice(0, 10));
    params.set("page", nextPage.toString());
    return `/account/bookings?${params.toString()}`;
  }

  return (
    <div>
      <h1 className="font-display text-3xl"><LocalizedText text="My bookings" /></h1>
      <p className="mt-1 text-sm text-muted-foreground">{count} bookings</p>

      <form className="mt-6 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_repeat(4,minmax(0,150px))_auto]">
        <Input className="sm:col-span-2 xl:col-span-1" name="q" defaultValue={q} placeholder="Search reference, tour, or destination" aria-label="Search bookings" />
        <select name="status" defaultValue={status} className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
          {bookingStatuses.map((value) => <option key={value} value={value}>{value === "ALL" ? "All booking statuses" : value}</option>)}
        </select>
        <select name="payment" defaultValue={payment} className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
          {paymentStatuses.map((value) => <option key={value} value={value}>{value === "ALL" ? "All payment statuses" : value}</option>)}
        </select>
        <Input type="date" name="from" defaultValue={from?.toISOString().slice(0, 10) ?? ""} aria-label="Bookings created from date" />
        <Input type="date" name="to" defaultValue={to?.toISOString().slice(0, 10) ?? ""} aria-label="Bookings created to date" />
        <Button type="submit" className="sm:col-span-2 xl:col-span-1">Filter</Button>
      </form>

      {bookings.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border py-16 text-center">
          <p className="text-sm text-muted-foreground">
            {count === 0 ? <LocalizedText text="You haven't booked a tour yet." /> : <LocalizedText text="No bookings match these filters." />}
          </p>
          {count === 0 && (
            <Link href="/tours" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
              <LocalizedText text="Browse tours" /> →
            </Link>
          )}
        </div>
      ) : (
        <>
        {/* Phones: one card per booking instead of a wide table to scroll sideways. */}
        <ul className="mt-6 space-y-3 md:hidden">
          {bookings.map((booking) => (
            <li key={booking.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium leading-snug">{booking.tour.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{booking.tour.destination.name}, {booking.tour.country.name}</p>
                </div>
                <p className="shrink-0 font-medium">{formatCurrency(booking.totalPrice)}</p>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-muted-foreground"><LocalizedText text="Trip date" /></dt>
                  <dd className="mt-0.5">{format(booking.tourDate.startDate, "MMM d, yyyy")}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground"><LocalizedText text="Travelers" /></dt>
                  <dd className="mt-0.5">{booking.travelers}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground"><LocalizedText text="Booking" /></dt>
                  <dd className="mt-0.5 font-mono">{booking.reference}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground"><LocalizedText text="Booked" /></dt>
                  <dd className="mt-0.5">{format(booking.createdAt, "MMM d, yyyy")}</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={statusVariant[booking.status]}><LocalizedText text={booking.status} /></Badge>
                  <Badge variant={booking.paymentStatus === "PAID" ? "success" : "outline"}><LocalizedText text={booking.paymentStatus} /></Badge>
                </div>
                <div className="flex gap-4 text-sm">
                  {booking.paymentStatus === "PAID" && (
                    <Link href={`/account/bookings/${booking.id}/invoice`} className="font-medium text-primary hover:underline">
                      Invoice
                    </Link>
                  )}
                  <Link href={`/account/bookings/${booking.id}`} className="font-medium text-primary hover:underline">
                    <LocalizedText text="View" />
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-6 hidden overflow-x-auto rounded-2xl border border-border md:block">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3"><LocalizedText text="Booking" /></th>
                <th className="px-4 py-3"><LocalizedText text="Tour" /></th>
                <th className="px-4 py-3"><LocalizedText text="Destination" /></th>
                <th className="px-4 py-3"><LocalizedText text="Booked" /></th>
                <th className="px-4 py-3"><LocalizedText text="Trip date" /></th>
                <th className="px-4 py-3"><LocalizedText text="Travelers" /></th>
                <th className="px-4 py-3"><LocalizedText text="Total" /></th>
                <th className="px-4 py-3"><LocalizedText text="Status" /></th>
                <th className="px-4 py-3"><LocalizedText text="Payment" /></th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td className="whitespace-nowrap px-4 py-4 font-mono text-xs">{booking.reference}</td>
                  <td className="px-4 py-4 font-medium">{booking.tour.title}</td>
                  <td className="px-4 py-4 text-muted-foreground">{booking.tour.destination.name}, {booking.tour.country.name}</td>
                  <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">{format(booking.createdAt, "MMM d, yyyy")}</td>
                  <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">{format(booking.tourDate.startDate, "MMM d, yyyy")}</td>
                  <td className="px-4 py-4 text-muted-foreground">{booking.travelers}</td>
                  <td className="px-4 py-4">{formatCurrency(booking.totalPrice)}</td>
                  <td className="px-4 py-4"><Badge variant={statusVariant[booking.status]}><LocalizedText text={booking.status} /></Badge></td>
                  <td className="px-4 py-4"><Badge variant={booking.paymentStatus === "PAID" ? "success" : "outline"}><LocalizedText text={booking.paymentStatus} /></Badge></td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <Link href={`/account/bookings/${booking.id}`} className="font-medium text-primary hover:underline">
                      <LocalizedText text="View" />
                    </Link>
                    {booking.paymentStatus === "PAID" && (
                      <Link href={`/account/bookings/${booking.id}/invoice`} className="ml-3 font-medium text-primary hover:underline">
                        Invoice
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>Page {page} of {pageCount}</span>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline" aria-disabled={page <= 1} className={page <= 1 ? "pointer-events-none opacity-50" : undefined}>
            <Link href={pageHref(Math.max(1, page - 1))}><ChevronLeft className="h-4 w-4" /> Previous</Link>
          </Button>
          <Button asChild size="sm" variant="outline" aria-disabled={page >= pageCount} className={page >= pageCount ? "pointer-events-none opacity-50" : undefined}>
            <Link href={pageHref(Math.min(pageCount, page + 1))}>Next <ChevronRight className="h-4 w-4" /></Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

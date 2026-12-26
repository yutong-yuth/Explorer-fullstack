import { differenceInCalendarDays, format } from "date-fns";
import { BadgePercent, Plus } from "lucide-react";
import Link from "next/link";

import { prisma } from "@/lib/db";
import { expireEndedDiscounts } from "@/lib/discounts";
import { cn, formatCurrency } from "@/lib/utils";

import { DeleteTourButton } from "./delete-tour-button";
import { ToursTableActions } from "./tours-table-actions";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage tours" };

/** Same wording as the homepage deal cards. */
function endsLabel(daysLeft: number) {
  return daysLeft <= 0 ? "ends today" : daysLeft === 1 ? "ends tomorrow" : `ends in ${daysLeft} days`;
}

export default async function AdminToursPage({ searchParams }: { searchParams: { q?: string } }) {
  await requirePageAccess("tours");
  await expireEndedDiscounts();
  const now = new Date();
  const tours = await prisma.tour.findMany({
    where: searchParams.q ? { title: { contains: searchParams.q, mode: "insensitive" } } : undefined,
    include: {
      country: true,
      destination: true,
      _count: { select: { bookings: true } },
      // Upcoming departures that currently have a special price.
      tourDates: {
        where: {
          isDisabled: false,
          specialPrice: { not: null },
          startDate: { gte: now },
          OR: [{ discountEndsAt: null }, { discountEndsAt: { gt: now } }],
        },
        select: { specialPrice: true, discountEndsAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  /** Biggest live discount on each tour, and when the soonest one ends. */
  const discountFor = (tour: (typeof tours)[number]) => {
    if (tour.tourDates.length === 0) return null;
    const percent = Math.max(
      ...tour.tourDates.map((d) => Math.round(((tour.price - (d.specialPrice ?? tour.price)) / tour.price) * 100))
    );
    const ends = tour.tourDates.map((d) => d.discountEndsAt).filter((d): d is Date => Boolean(d));
    const soonest = ends.length ? new Date(Math.min(...ends.map((d) => d.getTime()))) : null;
    return { percent, soonest, departures: tour.tourDates.length, missingEnd: ends.length < tour.tourDates.length };
  };
  const discountedCount = tours.filter((t) => t.tourDates.length > 0).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Tours</h1>
          <p className="mt-1 text-muted-foreground">{tours.length} tours</p>
        </div>
        <Link href="/admin/tours/new" className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          <Plus className="h-4 w-4" /> Add tour
        </Link>
      </div>

      {discountedCount > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sunset/25 bg-sunset/[0.06] px-4 py-3 text-sm">
          <p className="flex items-center gap-2">
            <BadgePercent className="h-4 w-4 text-sunset" aria-hidden="true" />
            <span>
              <strong className="font-semibold">{discountedCount}</strong> {discountedCount === 1 ? "tour is" : "tours are"} discounted right now
              and shown in &ldquo;Save Your Budget&rdquo; on the homepage.
            </span>
          </p>
          <Link href="/admin/tour-dates" className="font-medium text-primary hover:underline">
            Manage discounts
          </Link>
        </div>
      )}

      <form method="get" className="mt-6">
        <input
          name="q"
          defaultValue={searchParams.q}
          placeholder="Search tours by title..."
          className="h-11 w-full max-w-sm rounded-lg border border-input bg-card px-4 text-sm"
        />
      </form>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Tour</th>
              <th className="px-5 py-3">Destination</th>
              <th className="px-5 py-3">Duration</th>
              <th className="px-5 py-3">Price</th>
              <th className="px-5 py-3">Bookings</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {tours.map((t) => {
              const discount = discountFor(t);
              return (
              <tr key={t.id} className={cn(discount && "bg-sunset/[0.04] shadow-[inset_3px_0_0_hsl(var(--sunset))]")}>
                <td className="px-5 py-4">
                  <span className="font-medium">{t.title}</span>
                  {discount && (
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sunset/10 px-2 py-0.5 font-semibold text-sunset">
                        <BadgePercent className="h-3 w-3" aria-hidden="true" /> Discounted −{discount.percent}%
                      </span>
                      <span className={discount.missingEnd ? "font-medium text-amber-700 dark:text-amber-300" : "text-muted-foreground"}>
                        {discount.soonest
                          ? `${endsLabel(differenceInCalendarDays(discount.soonest, now))} (${format(discount.soonest, "MMM d")})`
                          : "no end date set"}
                        {discount.departures > 1 ? ` · ${discount.departures} departures` : ""}
                      </span>
                    </span>
                  )}
                </td>
                <td className="px-5 py-4 text-muted-foreground">
                  {t.destination.name}, {t.country.name}
                </td>
                <td className="px-5 py-4 text-muted-foreground">{t.durationDays} days</td>
                <td className="px-5 py-4">
                  {formatCurrency(t.price)}
                  {discount && <span className="block text-xs font-semibold text-sunset">−{discount.percent}%</span>}
                </td>
                <td className="px-5 py-4 text-muted-foreground">{t._count.bookings}</td>
                <td className="px-5 py-4">
                  <ToursTableActions tourId={t.id} status={t.status} />
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center justify-end gap-3">
                    <Link href={`/admin/tours/${t.id}/edit`} className="font-medium text-primary hover:underline">
                      Edit
                    </Link>
                    <DeleteTourButton tourId={t.id} title={t.title} />
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {tours.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No tours found.</p>}
      </div>
    </div>
  );
}

import type { PaymentProvider } from "@prisma/client";
import { addDays, addMonths, format } from "date-fns";

import { prisma } from "@/lib/db";

export const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------------------------------------------------------------------------
// Report periods: 1, 3, 6 or 12 months ending with a chosen calendar month
// ---------------------------------------------------------------------------

export const PERIOD_OPTIONS = [
  { months: 1, label: "1 month" },
  { months: 3, label: "3 months" },
  { months: 6, label: "6 months" },
  { months: 12, label: "1 year" },
] as const;

export type PeriodMonths = (typeof PERIOD_OPTIONS)[number]["months"];

export type ReportPeriod = {
  months: PeriodMonths;
  /** Last month in the period, as "yyyy-MM". */
  endKey: string;
  /** First day of the period (inclusive). */
  start: Date;
  /** First day after the period (exclusive). */
  end: Date;
  /** The period of the same length just before this one, for comparison. */
  previousStart: Date;
  /** Human label, e.g. "December 2026" or "Oct – Dec 2026". */
  label: string;
  /** One month is shown day by day; longer periods month by month. */
  granularity: "day" | "month";
};

function monthKey(date: Date) {
  return format(date, "yyyy-MM");
}

function parseMonthKey(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

function periodLabel(start: Date, lastMonth: Date, months: number) {
  if (months === 1) return format(start, "MMMM yyyy");
  if (start.getFullYear() === lastMonth.getFullYear()) return `${format(start, "MMM")} – ${format(lastMonth, "MMM yyyy")}`;
  return `${format(start, "MMM yyyy")} – ${format(lastMonth, "MMM yyyy")}`;
}

/** Months that can end a period: from the first booking's month up to this month, newest first. */
export async function getReportMonths() {
  const first = await prisma.booking.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  const now = new Date();
  const current = new Date(now.getFullYear(), now.getMonth(), 1);
  const earliest = first ? new Date(first.createdAt.getFullYear(), first.createdAt.getMonth(), 1) : current;
  const months: { key: string; label: string }[] = [];
  for (let cursor = current; cursor >= earliest; cursor = addMonths(cursor, -1)) {
    months.push({ key: monthKey(cursor), label: format(cursor, "MMMM yyyy") });
  }
  return months;
}

/** Reads `?period=3&end=2026-12`, falling back to 1 month ending this month. */
export function resolvePeriod(params: { period?: string; end?: string }, availableMonths: { key: string }[]): ReportPeriod {
  const months = (PERIOD_OPTIONS.find((option) => String(option.months) === params.period)?.months ?? 1) as PeriodMonths;
  const endKey = availableMonths.some((month) => month.key === params.end) ? params.end! : availableMonths[0]?.key ?? monthKey(new Date());
  const lastMonth = parseMonthKey(endKey);
  const start = addMonths(lastMonth, -(months - 1));
  const end = addMonths(lastMonth, 1);
  return {
    months,
    endKey,
    start,
    end,
    previousStart: addMonths(start, -months),
    label: periodLabel(start, lastMonth, months),
    granularity: months === 1 ? "day" : "month",
  };
}

export function periodQuery(period: Pick<ReportPeriod, "months" | "endKey">) {
  return `period=${period.months}&end=${period.endKey}`;
}

// ---------------------------------------------------------------------------
// Booking records for a period
// ---------------------------------------------------------------------------

export type CountryCount = { country: string; bookings: number };

export type PeriodRecord = {
  /** "Mar" for monthly rows, "Dec 5" for daily rows. */
  label: string;
  /** Bookings made in this bucket, not counting cancelled ones. */
  bookings: number;
  cancelled: number;
  travelers: number;
  /** Paid revenue in cents. */
  revenue: number;
  topCountries: CountryCount[];
};

function rankCountries(counts: Map<string, number>, take: number): CountryCount[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, take)
    .map(([country, bookings]) => ({ country, bookings }));
}

async function rangeTotals(start: Date, end: Date) {
  const range = { gte: start, lt: end };
  const [bookings, revenue] = await Promise.all([
    prisma.booking.count({ where: { createdAt: range, status: { not: "CANCELLED" } } }),
    prisma.booking.aggregate({ where: { createdAt: range, paymentStatus: "PAID" }, _sum: { totalPrice: true } }),
  ]);
  return { bookings, revenue: revenue._sum.totalPrice ?? 0 };
}

/**
 * Booking record for a period, grouped by the date each booking was made
 * (by day for one month, by month otherwise). Revenue counts paid bookings only.
 */
export async function getPeriodReport(period: ReportPeriod) {
  const bookings = await prisma.booking.findMany({
    where: { createdAt: { gte: period.start, lt: period.end } },
    select: {
      createdAt: true,
      totalPrice: true,
      travelers: true,
      status: true,
      paymentStatus: true,
      tour: { select: { country: { select: { name: true } } } },
    },
  });

  // Build the empty buckets first so quiet days/months still appear.
  const bucketStarts: Date[] = [];
  for (
    let cursor = period.start;
    cursor < period.end;
    cursor = period.granularity === "day" ? addDays(cursor, 1) : addMonths(cursor, 1)
  ) {
    bucketStarts.push(cursor);
  }
  const keyOf = (date: Date) => (period.granularity === "day" ? format(date, "yyyy-MM-dd") : monthKey(date));
  const indexByKey = new Map(bucketStarts.map((date, index) => [keyOf(date), index]));
  const buckets = bucketStarts.map(() => ({ bookings: 0, cancelled: 0, travelers: 0, revenue: 0, countries: new Map<string, number>() }));
  const periodCountries = new Map<string, number>();

  for (const booking of bookings) {
    const index = indexByKey.get(keyOf(booking.createdAt));
    if (index === undefined) continue;
    const bucket = buckets[index];
    if (booking.paymentStatus === "PAID") bucket.revenue += booking.totalPrice;
    if (booking.status === "CANCELLED") {
      bucket.cancelled += 1;
      continue;
    }
    bucket.bookings += 1;
    bucket.travelers += booking.travelers;
    const country = booking.tour.country.name;
    bucket.countries.set(country, (bucket.countries.get(country) ?? 0) + 1);
    periodCountries.set(country, (periodCountries.get(country) ?? 0) + 1);
  }

  const spansYears = period.start.getFullYear() !== addDays(period.end, -1).getFullYear();
  const records: PeriodRecord[] = buckets.map((bucket, index) => ({
    label:
      period.granularity === "day"
        ? format(bucketStarts[index], "MMM d")
        : format(bucketStarts[index], spansYears ? "MMM yyyy" : "MMM"),
    bookings: bucket.bookings,
    cancelled: bucket.cancelled,
    travelers: bucket.travelers,
    revenue: bucket.revenue,
    topCountries: rankCountries(bucket.countries, 3),
  }));

  const totals = records.reduce(
    (sum, record) => ({
      bookings: sum.bookings + record.bookings,
      cancelled: sum.cancelled + record.cancelled,
      travelers: sum.travelers + record.travelers,
      revenue: sum.revenue + record.revenue,
    }),
    { bookings: 0, cancelled: 0, travelers: 0, revenue: 0 }
  );

  const previous = await rangeTotals(period.previousStart, period.start);
  const busiest = records.reduce<PeriodRecord | null>((best, record) => (record.bookings > (best?.bookings ?? 0) ? record : best), null);

  return {
    records,
    totals,
    previous,
    busiest: busiest?.label ?? null,
    topCountries: rankCountries(periodCountries, 8),
  };
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export const PAYMENT_METHOD_LABELS: Record<PaymentProvider, string> = {
  ABA_PAYWAY: "ABA PayWay",
  PAYPAL: "PayPal",
  BAKONG_MANUAL: "Bakong transfer",
  BAKONG_KHQR: "Bakong KHQR",
};

/** Paid bookings with no approved online payment were marked paid by staff. */
export function paymentMethodLabel(provider: PaymentProvider | undefined) {
  return provider ? PAYMENT_METHOD_LABELS[provider] : "Recorded by staff";
}

/** Everything a period invoice needs: each paid booking plus what was left out. */
export async function getPeriodInvoice(period: ReportPeriod) {
  const bookings = await prisma.booking.findMany({
    where: { createdAt: { gte: period.start, lt: period.end } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      reference: true,
      createdAt: true,
      travelers: true,
      totalPrice: true,
      status: true,
      paymentStatus: true,
      contactEmail: true,
      user: { select: { name: true, email: true } },
      tour: { select: { title: true } },
      tourDate: { select: { startDate: true } },
      paymentAttempts: {
        where: { status: "APPROVED" },
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: { provider: true },
      },
    },
  });

  const paid = bookings
    .filter((booking) => booking.paymentStatus === "PAID")
    .map((booking) => ({
      id: booking.id,
      reference: booking.reference,
      bookedOn: booking.createdAt,
      customer: booking.user.name ?? booking.user.email ?? booking.contactEmail,
      tour: booking.tour.title,
      departure: booking.tourDate.startDate,
      travelers: booking.travelers,
      amount: booking.totalPrice,
      method: paymentMethodLabel(booking.paymentAttempts[0]?.provider),
      cancelled: booking.status === "CANCELLED",
    }));

  const unpaid = bookings.filter((booking) => booking.paymentStatus === "UNPAID" && booking.status !== "CANCELLED");
  const refunded = bookings.filter((booking) => booking.paymentStatus === "REFUNDED");
  const sum = (list: { totalPrice: number }[]) => list.reduce((total, booking) => total + booking.totalPrice, 0);

  return {
    lines: paid,
    totals: {
      bookings: paid.length,
      travelers: paid.reduce((total, line) => total + line.travelers, 0),
      amount: paid.reduce((total, line) => total + line.amount, 0),
    },
    unpaid: { count: unpaid.length, amount: sum(unpaid) },
    refunded: { count: refunded.length, amount: sum(refunded) },
  };
}

export type PeriodInvoiceLine = Awaited<ReturnType<typeof getPeriodInvoice>>["lines"][number];

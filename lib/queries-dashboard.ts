import type { BookingStatus, PaymentStatus } from "@prisma/client";

import { addDays, ATTENDANCE_TIME_ZONE, workDayOf, zonedInstant } from "@/lib/attendance";
import { prisma } from "@/lib/db";
import type { PermissionMap } from "@/lib/permissions";

/* ------------------------------------------------------------------ ranges */

export const DASHBOARD_RANGES = [
  { key: "7d", label: "7 days", long: "the last 7 days", previous: "previous 7 days" },
  { key: "30d", label: "30 days", long: "the last 30 days", previous: "previous 30 days" },
  { key: "90d", label: "90 days", long: "the last 90 days", previous: "previous 90 days" },
  { key: "12m", label: "12 months", long: "the last 12 months", previous: "previous 12 months" },
] as const;
export type DashboardRangeKey = (typeof DASHBOARD_RANGES)[number]["key"];

export function parseRange(value: string | undefined): DashboardRangeKey {
  return DASHBOARD_RANGES.some((range) => range.key === value) ? (value as DashboardRangeKey) : "30d";
}

/** Everything is bucketed in the business's own time zone (Cambodia), not the server's. */
const TZ = ATTENDANCE_TIME_ZONE;
const monthKey = (date: Date) => workDayOf(date, TZ).slice(0, 7);
const startOfDay = (day: string) => zonedInstant(day, "00:00", TZ);

function shiftMonth(key: string, months: number) {
  const [y, m] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayLabel(day: string, withYear = false) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function monthLabel(key: string, withYear = false) {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1))
  );
}

type Bucket = { key: string; label: string; tooltip: string };

/**
 * The buckets for a range, plus the same-length period right before it (for "vs previous").
 * 7 and 30 days: one bar per day. 90 days: 13 weeks. 12 months: one per month.
 */
function buildPeriod(range: DashboardRangeKey, now = new Date()) {
  const today = workDayOf(now, TZ);

  if (range === "12m") {
    const thisMonth = monthKey(now);
    const keys = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth, i - 11));
    const prevKeys = keys.map((key) => shiftMonth(key, -12));
    const toBucket = (key: string): Bucket => ({ key, label: monthLabel(key), tooltip: monthLabel(key, true) });
    return {
      start: startOfDay(`${keys[0]}-01`),
      prevStart: startOfDay(`${prevKeys[0]}-01`),
      buckets: keys.map(toBucket),
      prevBuckets: prevKeys.map(toBucket),
      bucketOf: (date: Date) => monthKey(date),
    };
  }

  const days = range === "7d" ? 7 : range === "30d" ? 30 : 91;
  const firstDay = addDays(today, -(days - 1));
  const prevFirstDay = addDays(firstDay, -days);
  const step = range === "90d" ? 7 : 1;

  const make = (first: string): Bucket[] =>
    Array.from({ length: days / step }, (_, i) => {
      const day = addDays(first, i * step);
      const last = addDays(day, step - 1);
      return {
        key: day,
        label: range === "7d" ? new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)) : dayLabel(day),
        tooltip: step === 1 ? dayLabel(day, true) : `${dayLabel(day)} – ${dayLabel(last, true)}`,
      };
    });

  const bucketOf = (first: string) => (date: Date) => {
    const day = workDayOf(date, TZ);
    const index = Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86_400_000 / step);
    return addDays(first, index * step);
  };

  return {
    start: startOfDay(firstDay),
    prevStart: startOfDay(prevFirstDay),
    buckets: make(firstDay),
    prevBuckets: make(prevFirstDay),
    bucketOf: (date: Date) => (date >= startOfDay(firstDay) ? bucketOf(firstDay)(date) : bucketOf(prevFirstDay)(date)),
  };
}

/* -------------------------------------------------------------------- data */

export type TrendPoint = { label: string; tooltip: string; current: number; previous: number };
export type Kpi = { current: number; previous: number; series: number[] };

export async function getDashboard(range: DashboardRangeKey, permissions: PermissionMap) {
  const now = new Date();
  const period = buildPeriod(range, now);
  const in14Days = new Date(now.getTime() + 14 * 86_400_000);
  const in30Days = new Date(now.getTime() + 30 * 86_400_000);
  const can = (resource: keyof PermissionMap) => permissions[resource].view;

  const [
    bookings,
    paidBookings,
    customers,
    totalCustomers,
    allTimeRevenue,
    recentBookings,
    departures,
    seatTotals,
    unguidedSoon,
    attention,
    reviewStats,
    ratingGroups,
  ] = await Promise.all([
    prisma.booking.findMany({
      where: { createdAt: { gte: period.prevStart } },
      select: { createdAt: true, status: true, travelers: true, totalPrice: true, paymentStatus: true, tourId: true },
    }),
    // Revenue counts on the day it was paid (the approved payment), not the day it was booked.
    prisma.booking.findMany({
      where: {
        paymentStatus: "PAID",
        OR: [
          { createdAt: { gte: period.prevStart } },
          { paymentAttempts: { some: { status: "APPROVED", updatedAt: { gte: period.prevStart } } } },
        ],
      },
      select: {
        createdAt: true,
        totalPrice: true,
        paymentAttempts: { where: { status: "APPROVED" }, select: { updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 1 },
      },
    }),
    prisma.user.findMany({ where: { role: "USER", createdAt: { gte: period.prevStart } }, select: { createdAt: true } }),
    prisma.user.count({ where: { role: "USER" } }),
    prisma.booking.aggregate({ _sum: { totalPrice: true }, where: { paymentStatus: "PAID" } }),
    can("bookings")
      ? prisma.booking.findMany({
          orderBy: { createdAt: "desc" },
          take: 6,
          select: {
            id: true,
            reference: true,
            createdAt: true,
            status: true,
            paymentStatus: true,
            totalPrice: true,
            travelers: true,
            contactEmail: true,
            user: { select: { name: true, email: true, image: true } },
            tour: { select: { title: true } },
            tourDate: { select: { startDate: true } },
          },
        })
      : Promise.resolve([]),
    can("tourDates")
      ? prisma.tourDate.findMany({
          where: { startDate: { gte: now }, isDisabled: false },
          orderBy: { startDate: "asc" },
          take: 6,
          select: {
            id: true,
            startDate: true,
            endDate: true,
            availableSlots: true,
            bookedSlots: true,
            tour: { select: { title: true, destination: { select: { name: true } } } },
            guideAssignments: { where: { status: "ACTIVE" }, select: { guide: { select: { name: true } } }, take: 1 },
          },
        })
      : Promise.resolve([]),
    prisma.tourDate.aggregate({
      where: { startDate: { gte: now, lt: in30Days }, isDisabled: false },
      _sum: { availableSlots: true, bookedSlots: true },
      _count: true,
    }),
    can("assignments")
      ? prisma.tourDate.count({
          where: { startDate: { gte: now, lt: in14Days }, isDisabled: false, bookedSlots: { gt: 0 }, guideAssignments: { none: { status: "ACTIVE" } } },
        })
      : Promise.resolve(0),
    getAttentionCounts(permissions),
    can("reviews")
      ? prisma.review.aggregate({ where: { status: "APPROVED" }, _avg: { rating: true }, _count: true })
      : Promise.resolve(null),
    can("reviews")
      ? prisma.review.groupBy({ by: ["rating"], where: { status: "APPROVED" }, _count: true })
      : Promise.resolve([]),
  ]);

  /* ---- bucket everything into current / previous period ---- */
  const keysNow = new Set(period.buckets.map((b) => b.key));
  const keysPrev = new Set(period.prevBuckets.map((b) => b.key));
  const empty = () => Object.fromEntries([...keysNow, ...keysPrev].map((key) => [key, 0])) as Record<string, number>;

  const revenue = empty();
  const bookingCount = empty();
  const signups = empty();
  const travelerCount = empty();
  let cancelledNow = 0;
  const statusNow: Record<BookingStatus, number> = { PENDING: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 };
  const tourStats = new Map<string, { bookings: number; revenue: number }>();

  for (const booking of bookings) {
    const key = period.bucketOf(booking.createdAt);
    if (!(key in bookingCount)) continue;
    bookingCount[key] += 1;
    if (booking.status !== "CANCELLED") travelerCount[key] += booking.travelers;
    if (keysNow.has(key)) {
      statusNow[booking.status] += 1;
      if (booking.status === "CANCELLED") cancelledNow += 1;
      else {
        // Top tours: bookings made in this period, and what those bookings have paid so far.
        const stats = tourStats.get(booking.tourId) ?? { bookings: 0, revenue: 0 };
        stats.bookings += 1;
        if (booking.paymentStatus === "PAID") stats.revenue += booking.totalPrice;
        tourStats.set(booking.tourId, stats);
      }
    }
  }
  for (const booking of paidBookings) {
    const paidAt = booking.paymentAttempts[0]?.updatedAt ?? booking.createdAt;
    const key = period.bucketOf(paidAt);
    if (!(key in revenue)) continue;
    revenue[key] += booking.totalPrice;
  }
  for (const customer of customers) {
    const key = period.bucketOf(customer.createdAt);
    if (key in signups) signups[key] += 1;
  }

  const kpi = (values: Record<string, number>): Kpi => ({
    current: period.buckets.reduce((sum, b) => sum + values[b.key], 0),
    previous: period.prevBuckets.reduce((sum, b) => sum + values[b.key], 0),
    series: period.buckets.map((b) => values[b.key]),
  });
  const trend = (values: Record<string, number>): TrendPoint[] =>
    period.buckets.map((bucket, i) => ({
      label: bucket.label,
      tooltip: bucket.tooltip,
      current: values[bucket.key],
      previous: values[period.prevBuckets[i].key],
    }));

  const revenueKpi = kpi(revenue);
  const bookingsKpi = kpi(bookingCount);
  const paidCountNow = paidBookings.filter((b) => keysNow.has(period.bucketOf(b.paymentAttempts[0]?.updatedAt ?? b.createdAt))).length;
  const paidCountPrev = paidBookings.filter((b) => keysPrev.has(period.bucketOf(b.paymentAttempts[0]?.updatedAt ?? b.createdAt))).length;

  /* ---- top tours ---- */
  const topIds = [...tourStats.entries()]
    .sort((a, b) => b[1].revenue - a[1].revenue || b[1].bookings - a[1].bookings)
    .slice(0, 5);
  const topTourInfo = topIds.length
    ? await prisma.tour.findMany({
        where: { id: { in: topIds.map(([id]) => id) } },
        select: { id: true, title: true, destination: { select: { name: true } } },
      })
    : [];
  const tourById = new Map(topTourInfo.map((tour) => [tour.id, tour]));

  /* ---- ratings ---- */
  const ratings = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: ratingGroups.find((group) => group.rating === stars)?._count ?? 0,
  }));

  return {
    range: DASHBOARD_RANGES.find((r) => r.key === range)!,
    generatedAt: now.toISOString(),
    kpis: {
      revenue: revenueKpi,
      bookings: bookingsKpi,
      customers: kpi(signups),
      travelers: kpi(travelerCount),
      averageOrder: {
        current: paidCountNow ? Math.round(revenueKpi.current / paidCountNow) : 0,
        previous: paidCountPrev ? Math.round(revenueKpi.previous / paidCountPrev) : 0,
        series: [],
      } satisfies Kpi,
      cancellationRate: bookingsKpi.current ? cancelledNow / bookingsKpi.current : 0,
    },
    allTimeRevenue: allTimeRevenue._sum.totalPrice ?? 0,
    totalCustomers,
    revenueTrend: trend(revenue),
    bookingsTrend: trend(bookingCount),
    status: (["CONFIRMED", "PENDING", "COMPLETED", "CANCELLED"] as const).map((status) => ({ status, count: statusNow[status] })),
    topTours: topIds.map(([id, stats]) => ({
      id,
      title: tourById.get(id)?.title ?? "Deleted tour",
      destination: tourById.get(id)?.destination.name ?? "—",
      ...stats,
    })),
    recentBookings: recentBookings.map((booking) => ({
      id: booking.id,
      reference: booking.reference,
      createdAt: booking.createdAt.toISOString(),
      status: booking.status,
      paymentStatus: booking.paymentStatus as PaymentStatus,
      total: booking.totalPrice,
      travelers: booking.travelers,
      customer: booking.user.name?.trim() || booking.user.email,
      email: booking.user.email,
      image: booking.user.image,
      tour: booking.tour.title,
      departure: booking.tourDate.startDate.toISOString(),
    })),
    departures: departures.map((departure) => ({
      id: departure.id,
      startDate: departure.startDate.toISOString(),
      endDate: departure.endDate.toISOString(),
      capacity: departure.availableSlots,
      booked: departure.bookedSlots,
      tour: departure.tour.title,
      destination: departure.tour.destination.name,
      guide: departure.guideAssignments[0]?.guide.name ?? null,
    })),
    next30Days: {
      departures: seatTotals._count,
      capacity: seatTotals._sum.availableSlots ?? 0,
      booked: seatTotals._sum.bookedSlots ?? 0,
    },
    attention: { ...attention, unguidedSoon },
    reviews: reviewStats
      ? { average: reviewStats._avg.rating ?? 0, count: reviewStats._count, ratings }
      : null,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

/** Work waiting for someone, counted only for the areas this person can open. */
async function getAttentionCounts(permissions: PermissionMap) {
  const count = <T,>(allowed: boolean, query: () => Promise<T>, fallback: T) =>
    allowed ? query().catch(() => fallback) : Promise.resolve(fallback);

  const [paymentsToConfirm, awaitingPayment, reviewsToModerate, newMessages, waitingChats, leaveRequests] = await Promise.all([
    count(permissions.bookings.edit, () => prisma.paymentAttempt.count({ where: { provider: "BAKONG_MANUAL", status: "PENDING" } }), 0),
    count(permissions.bookings.view, () => prisma.booking.count({ where: { status: "PENDING", paymentStatus: "UNPAID" } }), 0),
    count(permissions.reviews.view, () => prisma.review.count({ where: { status: "PENDING" } }), 0),
    count(permissions.messages.view, () => prisma.contactMessage.count({ where: { status: "NEW" } }), 0),
    count(
      permissions.telegram.view,
      async () => {
        const threads = await prisma.telegramSupportThread.findMany({
          where: { status: "OPEN" },
          select: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { sender: true } } },
        });
        return threads.filter((thread) => thread.messages[0]?.sender === "CUSTOMER").length;
      },
      0
    ),
    count(permissions.leave.edit, () => prisma.leaveRequest.count({ where: { status: "PENDING" } }), 0),
  ]);

  return { paymentsToConfirm, awaitingPayment, reviewsToModerate, newMessages, waitingChats, leaveRequests };
}


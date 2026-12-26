import {
  ArrowRight,
  Armchair,
  BadgeDollarSign,
  CalendarClock,
  CheckCircle2,
  Clock3,
  CreditCard,
  IdCard,
  Inbox,
  MessageCircle,
  Plane,
  Plus,
  ReceiptText,
  Star,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { PerformanceChart, StatusDonut } from "@/components/admin/dashboard/charts";
import { STATUS_STYLES } from "@/components/admin/dashboard/status-styles";
import { Delta, KpiCard } from "@/components/admin/dashboard/kpi-card";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { RefreshButton } from "@/components/admin/dashboard/refresh-button";
import { ATTENDANCE_TIME_ZONE, workDayOf } from "@/lib/attendance";
import { prisma } from "@/lib/db";
import { getStaffAccess, ROLE_LABELS } from "@/lib/permissions";
import { getAttendanceBoard } from "@/lib/queries-attendance";
import { getDashboard, parseRange, type DashboardData } from "@/lib/queries-dashboard";
import { cn, formatCurrency } from "@/lib/utils";

export const metadata = { title: "Admin dashboard" };

const TZ = ATTENDANCE_TIME_ZONE;

function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

const shortDate = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: TZ }).format(new Date(iso));

function relativeTime(iso: string, now = Date.now()) {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return shortDate(iso);
}

function daysUntil(iso: string) {
  const today = workDayOf(new Date(), TZ);
  const day = workDayOf(new Date(iso), TZ);
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : `In ${diff} days`;
}

const initials = (name: string) =>
  name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

/* ------------------------------------------------------------------- page */

export default async function AdminDashboardPage({ searchParams }: { searchParams?: { denied?: string; range?: string } }) {
  const access = await getStaffAccess();
  if (!access) return null;
  const { permissions } = access;
  const firstName = (access.user.name ?? "there").split(" ")[0];

  const [myEmployee, attendance] = await Promise.all([
    prisma.employee.findUnique({ where: { userId: access.user.id }, select: { id: true } }),
    permissions.attendance.view ? getAttendanceBoard(workDayOf()).catch(() => null) : Promise.resolve(null),
  ]);

  const deniedBanner = searchParams?.denied === "1" && (
    <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
      Your role ({ROLE_LABELS[access.role]}) doesn&apos;t have access to that page. Ask the Boss if you need it.
    </p>
  );
  const staffCardButton = myEmployee && (
    <Link
      href={`/admin/employees/${myEmployee.id}/card`}
      className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium shadow-sm transition hover:bg-secondary"
    >
      <IdCard className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> My staff card
    </Link>
  );
  const showAttendance = attendance && attendance.counts.total > 0 && (attendance.isWorkDay || attendance.counts.onTime + attendance.counts.late > 0);

  // Roles without the dashboard still get a friendly start page.
  if (!permissions.dashboard.view) {
    return (
      <div className="space-y-6">
        {deniedBanner}
        <div>
          <h1 className="font-display text-3xl">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-1 text-muted-foreground">Use the menu to open the areas your role ({ROLE_LABELS[access.role]}) can access.</p>
        </div>
        {staffCardButton}
        {showAttendance && <TeamToday counts={attendance.counts} />}
      </div>
    );
  }

  const range = parseRange(searchParams?.range);
  const showMoney = permissions.reports.view;
  const data = await getDashboard(range, permissions);
  const prev = data.range.previous;
  const seatsFilled = data.next30Days.capacity ? data.next30Days.booked / data.next30Days.capacity : 0;

  return (
    <div className="space-y-6">
      {deniedBanner}

      {/* ------------------------------------------------------------ header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sunset">{ROLE_LABELS[access.role]} dashboard</p>
          <h1 className="mt-1.5 font-display text-3xl tracking-tight sm:text-[2.1rem]">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Here&apos;s how Explorer is doing over {data.range.long}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RangePicker value={range} />
          {permissions.tours.edit && (
            <Link
              href="/admin/tours/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-sunset px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Add tour
            </Link>
          )}
          {staffCardButton}
        </div>
      </header>

      {/* ---------------------------------------------------- needs attention */}
      <Attention data={data} attendance={showAttendance ? attendance.counts : null} />

      {/* --------------------------------------------------------------- KPIs */}
      <section aria-label="Key numbers" className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 xl:grid-cols-4">
        {showMoney ? (
          <KpiCard
            label="Revenue"
            value={formatCurrency(data.kpis.revenue.current)}
            icon={BadgeDollarSign}
            delta={<Delta current={data.kpis.revenue.current} previous={data.kpis.revenue.previous} previousLabel={prev} />}
            series={data.kpis.revenue.series}
            footer={
              <span className="flex justify-between gap-2">
                <span>
                  Avg. booking <strong className="font-semibold text-foreground">{formatCurrency(data.kpis.averageOrder.current)}</strong>
                </span>
                <span>All-time {formatCurrency(data.allTimeRevenue)}</span>
              </span>
            }
          />
        ) : (
          <KpiCard
            label="Travelers booked"
            value={data.kpis.travelers.current.toLocaleString("en-US")}
            icon={Users}
            delta={<Delta current={data.kpis.travelers.current} previous={data.kpis.travelers.previous} previousLabel={prev} />}
            series={data.kpis.travelers.series}
            footer="People on bookings that weren't cancelled"
          />
        )}
        <KpiCard
          label="Bookings"
          value={data.kpis.bookings.current.toLocaleString("en-US")}
          icon={ReceiptText}
          tone="sunset"
          delta={<Delta current={data.kpis.bookings.current} previous={data.kpis.bookings.previous} previousLabel={prev} />}
          series={data.kpis.bookings.series}
          footer={
            <span className="flex justify-between gap-2">
              <span>
                <strong className="font-semibold text-foreground">{data.kpis.travelers.current}</strong> traveler{data.kpis.travelers.current === 1 ? "" : "s"}
              </span>
              <span>{Math.round(data.kpis.cancellationRate * 100)}% cancelled</span>
            </span>
          }
        />
        <KpiCard
          label="New customers"
          value={data.kpis.customers.current.toLocaleString("en-US")}
          icon={UserPlus}
          tone="sky"
          delta={<Delta current={data.kpis.customers.current} previous={data.kpis.customers.previous} previousLabel={prev} />}
          series={data.kpis.customers.series}
          footer={
            <span>
              <strong className="font-semibold text-foreground">{data.totalCustomers.toLocaleString("en-US")}</strong> customers in total
            </span>
          }
        />
        <KpiCard
          label="Seats filled · next 30 days"
          value={data.next30Days.capacity ? `${Math.round(seatsFilled * 100)}%` : "—"}
          icon={Armchair}
          tone="sand"
          delta={
            <span className="text-xs text-muted-foreground">
              {data.next30Days.booked.toLocaleString("en-US")} of {data.next30Days.capacity.toLocaleString("en-US")} seats booked
            </span>
          }
          footer={
            <div>
              <div className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <div className="h-full rounded-full bg-[hsl(39_80%_48%)]" style={{ width: `${Math.min(100, seatsFilled * 100)}%` }} />
              </div>
              <strong className="font-semibold text-foreground">{data.next30Days.departures}</strong> departure{data.next30Days.departures === 1 ? "" : "s"} scheduled
            </div>
          }
        />
      </section>

      {/* -------------------------------------------------- chart + status */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Performance"
          description={`Compared with the ${prev}`}
          action={<RefreshButton generatedAt={data.generatedAt} />}
        >
          <PerformanceChart revenue={data.revenueTrend} bookings={data.bookingsTrend} showMoney={showMoney} previousLabel={capitalize(prev)} />
        </Panel>

        <Panel title="Booking status" description={`Bookings made in ${data.range.long}`}>
          <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
            <StatusDonut data={data.status} />
            <ul className="w-full min-w-0 flex-1 space-y-2.5">
              {data.status.map((item) => {
                const total = data.kpis.bookings.current;
                const share = total ? Math.round((item.count / total) * 100) : 0;
                return (
                  <li key={item.status} className="flex items-center gap-3 text-sm">
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", STATUS_STYLES[item.status].dot)} aria-hidden="true" />
                    <span className="flex-1 text-muted-foreground">{STATUS_STYLES[item.status].label}</span>
                    <span className="font-semibold tabular-nums">{item.count}</span>
                    <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{share}%</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </Panel>
      </div>

      {/* ----------------------------------------- recent bookings + departures */}
      <div className="grid gap-6 lg:grid-cols-3">
        {permissions.bookings.view && (
          <Panel
            className={permissions.tourDates.view ? "lg:col-span-2" : "lg:col-span-3"}
            title="Recent bookings"
            description="The latest bookings, newest first"
            action={<PanelLink href="/admin/bookings">View all</PanelLink>}
            flush
          >
            <RecentBookings bookings={data.recentBookings} showMoney={showMoney} />
          </Panel>
        )}
        {permissions.tourDates.view && (
          <Panel
            className={permissions.bookings.view ? "" : "lg:col-span-3"}
            title="Upcoming departures"
            description="Next trips leaving"
            action={<PanelLink href="/admin/tour-dates">All dates</PanelLink>}
            flush
          >
            <Departures departures={data.departures} showGuides={permissions.assignments.view} />
          </Panel>
        )}
      </div>

      {/* -------------------------------------------- top tours + rating/team */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          className={data.reviews || showAttendance ? "lg:col-span-2" : "lg:col-span-3"}
          title="Top tours"
          description={showMoney ? `By revenue in ${data.range.long}` : `By bookings in ${data.range.long}`}
          action={permissions.tours.view ? <PanelLink href="/admin/tours">All tours</PanelLink> : undefined}
        >
          <TopTours tours={data.topTours} showMoney={showMoney} />
        </Panel>
        {(data.reviews || showAttendance) && (
          <div className="space-y-6">
            {data.reviews && (
              <Panel title="Customer rating" description="All approved reviews" action={<PanelLink href="/admin/reviews">Reviews</PanelLink>}>
                <Rating reviews={data.reviews} />
              </Panel>
            )}
            {showAttendance && <TeamToday counts={attendance.counts} />}
          </div>
        )}
      </div>
    </div>
  );
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* --------------------------------------------------------------- building blocks */

function Panel({
  title,
  description,
  action,
  children,
  className,
  flush,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-sm", className)} aria-label={title}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
        <div className="min-w-0">
          <h2 className="font-display text-lg leading-tight">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="-mr-1 -mt-1 shrink-0">{action}</div>}
      </div>
      <div className={cn("flex-1", flush ? "mt-3" : "px-5 pb-5 pt-4 sm:px-6 sm:pb-6")}>{children}</div>
    </section>
  );
}

function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-primary transition hover:bg-primary/10"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: typeof Inbox; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------- needs attention */

function Attention({ data, attendance }: { data: DashboardData; attendance: { absent: number; runningLate: number } | null }) {
  const a = data.attention;
  const items = [
    { count: a.paymentsToConfirm, label: "payment", labelMany: "payments", verb: "to confirm", href: "/admin/bookings", icon: CreditCard, urgent: true },
    { count: a.waitingChats, label: "customer chat", labelMany: "customer chats", verb: "waiting for a reply", href: "/admin/telegram", icon: MessageCircle, urgent: true },
    { count: a.unguidedSoon, label: "departure", labelMany: "departures", verb: "in 14 days without a guide", href: "/admin/tour-assignments", icon: Plane, urgent: true },
    { count: a.leaveRequests, label: "time-off request", labelMany: "time-off requests", verb: "to review", href: "/admin/leave", icon: CalendarClock, urgent: false },
    { count: a.reviewsToModerate, label: "review", labelMany: "reviews", verb: "to moderate", href: "/admin/reviews", icon: Star, urgent: false },
    { count: a.newMessages, label: "new message", labelMany: "new messages", verb: "in the inbox", href: "/admin/contact", icon: Inbox, urgent: false },
    { count: a.awaitingPayment, label: "booking", labelMany: "bookings", verb: "awaiting payment", href: "/admin/bookings", icon: Clock3, urgent: false },
    ...(attendance ? [{ count: attendance.absent, label: "team member", labelMany: "team members", verb: "absent today", href: "/admin/attendance", icon: UserX, urgent: true }] : []),
  ].filter((item) => item.count > 0);

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <p>
          <span className="font-semibold">You&apos;re all caught up.</span>{" "}
          <span className="text-muted-foreground">No payments, chats, reviews or requests are waiting.</span>
        </p>
      </div>
    );
  }

  return (
    <section aria-label="Needs your attention">
      <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Needs your attention</h2>
      <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <li key={item.href + item.label}>
            <Link
              href={item.href}
              className="group flex h-full items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 shadow-sm transition hover:border-primary/40 hover:shadow-md"
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  item.urgent ? "bg-sunset/10 text-sunset" : "bg-primary/10 text-primary"
                )}
              >
                <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 text-sm leading-snug">
                <span className="font-semibold tabular-nums">{item.count}</span>{" "}
                {item.count === 1 ? item.label : item.labelMany} <span className="text-muted-foreground">{item.verb}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* -------------------------------------------------------------- recent bookings */

const BOOKING_BADGE = {
  PENDING: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  CONFIRMED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  COMPLETED: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  CANCELLED: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
} as const;

function StatusPill({ status }: { status: keyof typeof BOOKING_BADGE }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold", BOOKING_BADGE[status])}>
      <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_STYLES[status].dot)} aria-hidden="true" />
      {STATUS_STYLES[status].label}
    </span>
  );
}

function RecentBookings({ bookings, showMoney }: { bookings: DashboardData["recentBookings"]; showMoney: boolean }) {
  if (bookings.length === 0) return <EmptyState icon={ReceiptText} title="No bookings yet" hint="New bookings will show up here as soon as customers make them." />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-y border-border bg-secondary/50 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold sm:pl-6">Customer</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Tour</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
            {showMoney && <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold sm:pr-6">Amount</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {bookings.map((booking) => (
            <tr key={booking.id} className="group transition hover:bg-secondary/40">
              <td className="py-3 pl-5 pr-3 sm:pl-6">
                <Link href={`/admin/bookings/${booking.id}/invoice`} className="flex items-center gap-3 focus-visible:outline-none">
                  {booking.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={booking.image} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary" aria-hidden="true">
                      {initials(booking.customer)}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block max-w-[180px] truncate font-medium group-hover:text-primary">{booking.customer}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground">
                      {booking.reference} · {relativeTime(booking.createdAt)}
                    </span>
                  </span>
                </Link>
              </td>
              <td className="px-3 py-3">
                <span className="line-clamp-1 max-w-[260px]">{booking.tour}</span>
                <span className="block text-xs text-muted-foreground">
                  Departs {shortDate(booking.departure)} · {booking.travelers} traveler{booking.travelers === 1 ? "" : "s"}
                </span>
              </td>
              <td className="px-3 py-3">
                <div className="flex flex-col items-start gap-1">
                  <StatusPill status={booking.status} />
                  {booking.status !== "CANCELLED" && (
                    <span className={cn("text-[11px]", booking.paymentStatus === "PAID" ? "text-muted-foreground" : "font-medium text-amber-700 dark:text-amber-400")}>
                      {booking.paymentStatus === "PAID" ? "Paid" : booking.paymentStatus === "REFUNDED" ? "Refunded" : "Unpaid"}
                    </span>
                  )}
                </div>
              </td>
              {showMoney && (
                <td className={cn("py-3 pl-3 pr-5 text-right font-semibold tabular-nums sm:pr-6", booking.status === "CANCELLED" && "text-muted-foreground line-through")}>
                  {formatCurrency(booking.total)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ departures */

function Departures({ departures, showGuides }: { departures: DashboardData["departures"]; showGuides: boolean }) {
  if (departures.length === 0) return <EmptyState icon={Plane} title="No upcoming departures" hint="Add departure dates to your tours to see them here." />;

  return (
    <ul className="divide-y divide-border border-t border-border">
      {departures.map((departure) => {
        const filled = departure.capacity ? departure.booked / departure.capacity : 0;
        const left = Math.max(0, departure.capacity - departure.booked);
        const date = new Date(departure.startDate);
        return (
          <li key={departure.id} className="flex gap-3.5 px-5 py-3.5 sm:px-6">
            <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary text-center leading-none">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-sunset">
                {new Intl.DateTimeFormat("en-US", { month: "short", timeZone: TZ }).format(date)}
              </span>
              <span className="mt-1 font-display text-lg">{new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: TZ }).format(date)}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={departure.tour}>{departure.tour}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span>{daysUntil(departure.startDate)}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{departure.destination}</span>
                {showGuides && (
                  <>
                    <span aria-hidden="true">·</span>
                    {departure.guide ? (
                      <span className="inline-flex items-center gap-1"><UserCheck className="h-3 w-3" aria-hidden="true" />{departure.guide}</span>
                    ) : (
                      <span className={departure.booked > 0 ? "font-medium text-sunset" : ""}>No guide</span>
                    )}
                  </>
                )}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <div
                    className={cn("h-full rounded-full", filled >= 1 ? "bg-rose-500" : filled >= 0.8 ? "bg-amber-500" : "bg-primary")}
                    style={{ width: `${Math.max(filled * 100, departure.booked ? 4 : 0)}%` }}
                  />
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {left === 0 ? <span className="font-semibold text-rose-600 dark:text-rose-400">Full</span> : `${departure.booked}/${departure.capacity}`}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------- top tours */

function TopTours({ tours, showMoney }: { tours: DashboardData["topTours"]; showMoney: boolean }) {
  if (tours.length === 0) return <EmptyState icon={Star} title="No bookings in this period" hint="Pick a longer date range, or check back once bookings come in." />;
  const max = Math.max(...tours.map((tour) => (showMoney ? tour.revenue : tour.bookings)), 1);

  return (
    <ol className="space-y-4">
      {tours.map((tour, index) => {
        const value = showMoney ? tour.revenue : tour.bookings;
        return (
          <li key={tour.id} className="flex items-center gap-3.5">
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                index === 0 ? "bg-sunset text-white" : "bg-secondary text-muted-foreground"
              )}
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate text-sm font-medium" title={tour.title}>{tour.title}</p>
                <p className="shrink-0 text-sm font-semibold tabular-nums">{showMoney ? formatCurrency(tour.revenue) : tour.bookings}</p>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max((value / max) * 100, value ? 3 : 0)}%` }} />
                </div>
                <span className="w-28 shrink-0 truncate text-right text-[11px] text-muted-foreground">
                  {tour.destination} · {tour.bookings} booking{tour.bookings === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------------------------------------------------------------- rating */

function Rating({ reviews }: { reviews: NonNullable<DashboardData["reviews"]> }) {
  if (reviews.count === 0) return <EmptyState icon={Star} title="No reviews yet" />;
  const max = Math.max(...reviews.ratings.map((r) => r.count), 1);
  return (
    <div className="flex gap-5">
      <div className="shrink-0 text-center">
        <p className="font-display text-4xl leading-none tracking-tight">{reviews.average.toFixed(1)}</p>
        <div className="mt-2 flex justify-center gap-0.5" aria-label={`${reviews.average.toFixed(1)} out of 5 stars`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={cn("h-3.5 w-3.5", star <= Math.round(reviews.average) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")}
              aria-hidden="true"
            />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {reviews.count} review{reviews.count === 1 ? "" : "s"}
        </p>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {reviews.ratings.map((row) => (
          <li key={row.stars} className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="w-3 tabular-nums">{row.stars}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
              <div className="h-full rounded-full bg-amber-400" style={{ width: `${(row.count / max) * 100}%` }} />
            </div>
            <span className="w-6 text-right tabular-nums">{row.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ team today */

function TeamToday({
  counts,
}: {
  counts: { total: number; onTime: number; late: number; absent: number; runningLate: number; leave: number; notYet: number };
}) {
  const cells = [
    { label: "On time", value: counts.onTime, className: "text-emerald-700 dark:text-emerald-400" },
    { label: "Late", value: counts.late, className: "text-amber-700 dark:text-amber-400" },
    { label: "Absent", value: counts.absent, className: counts.absent ? "text-rose-600 dark:text-rose-400" : "" },
    { label: "Not in yet", value: counts.notYet + counts.runningLate, className: "" },
  ];
  return (
    <Panel title="Team today" description={`${counts.total} people tracked${counts.leave ? ` · ${counts.leave} on leave` : ""}`} action={<PanelLink href="/admin/attendance">Attendance</PanelLink>}>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {cells.map((cell) => (
          <div key={cell.label} className="flex flex-col-reverse rounded-xl bg-secondary/60 px-1 py-2.5">
            <dt className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{cell.label}</dt>
            <dd className={cn("font-display text-xl leading-none tabular-nums", cell.className)}>{cell.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

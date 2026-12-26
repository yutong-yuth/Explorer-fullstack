import { AlarmClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Palmtree, QrCode, TimerReset, UserX } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { WEEKDAYS, addDays, workDayOf } from "@/lib/attendance";
import { prisma } from "@/lib/db";
import { getStaffAccess } from "@/lib/permissions";
import { getAttendanceBoard, getMyAttendance } from "@/lib/queries-attendance";
import { cn } from "@/lib/utils";

import { MyAttendance, TeamBoard, WorkScheduleForm } from "./attendance-client";

export const metadata = { title: "Attendance" };
export const dynamic = "force-dynamic";

function longDay(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default async function AttendancePage({ searchParams }: { searchParams?: { day?: string } }) {
  const access = await getStaffAccess();
  if (!access) redirect("/login");

  const me = await prisma.employee.findUnique({ where: { userId: access.user.id }, select: { id: true, status: true } });
  const canSeeTeam = access.permissions.attendance.view;
  const canEdit = access.permissions.attendance.edit;
  if (!me && !canSeeTeam) redirect("/admin?denied=1");

  const today = workDayOf();
  const requested = searchParams?.day;
  const day = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested <= today ? requested : today;

  const [board, mine] = await Promise.all([
    canSeeTeam ? getAttendanceBoard(day) : null,
    me && me.status !== "LEFT" ? getMyAttendance(me.id) : null,
  ]);

  const dayHref = (d: string) => (d === today ? "/admin/attendance" : `/admin/attendance?day=${d}`);
  const schedule = board?.schedule ?? mine?.schedule;
  const workDaysLabel = schedule
    ? WEEKDAYS.filter((w) => schedule.workDays.includes(w.value)).map((w) => w.short).join(", ")
    : "";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Attendance</h1>
          <p className="mt-1 text-muted-foreground">
            {canSeeTeam
              ? "Who is in, who is late and who is absent — from staff card scans."
              : "Your check-ins, and a quick way to say you're running late."}
          </p>
        </div>
        {canEdit && (
          <Link
            href="/admin/attendance/scan"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-sunset px-5 text-sm font-medium text-sunset-foreground shadow-sm shadow-sunset/30 hover:brightness-105"
          >
            <QrCode className="h-4 w-4" /> Open scan station
          </Link>
        )}
      </div>

      <div className={cn("mt-6 grid gap-6", mine && board && "xl:grid-cols-[minmax(0,1fr)_360px]")}>
        {board && (
          <div className="min-w-0 space-y-6">
            {/* Day navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
              <div className="flex items-center gap-1">
                <Link href={dayHref(addDays(day, -1))} aria-label="Previous day" className="rounded-full p-2 hover:bg-secondary">
                  <ChevronLeft className="h-5 w-5" />
                </Link>
                <div className="px-2">
                  <p className="font-medium">{day === today ? "Today" : longDay(day).split(",")[0]}</p>
                  <p className="text-xs text-muted-foreground">{longDay(day)}</p>
                </div>
                {day < today ? (
                  <Link href={dayHref(addDays(day, 1))} aria-label="Next day" className="rounded-full p-2 hover:bg-secondary">
                    <ChevronRight className="h-5 w-5" />
                  </Link>
                ) : (
                  <span className="p-2 text-muted-foreground/40" aria-hidden><ChevronRight className="h-5 w-5" /></span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {day !== today && (
                  <Link href="/admin/attendance" className="rounded-full border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">
                    Back to today
                  </Link>
                )}
                <form action="/admin/attendance" className="flex items-center gap-2">
                  <label htmlFor="att-day" className="sr-only">Pick a day</label>
                  <input
                    id="att-day"
                    type="date"
                    name="day"
                    defaultValue={day}
                    max={today}
                    className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                  />
                  <button type="submit" className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground">Go</button>
                </form>
              </div>
            </div>

            {day < board.trackedFrom && (
              <p className="flex items-center gap-2 rounded-xl border border-border bg-secondary/50 p-3 text-sm text-muted-foreground">
                <CalendarDays className="h-4 w-4" /> Attendance tracking started on {longDay(board.trackedFrom)}. There are no records for earlier days.
              </p>
            )}
            {!board.isWorkDay && (
              <p className="flex items-center gap-2 rounded-xl border border-border bg-secondary/50 p-3 text-sm text-muted-foreground">
                <CalendarDays className="h-4 w-4" /> Not a work day ({workDaysLabel} are). Only people who came in are shown as present.
              </p>
            )}

            {/* Summary */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Tile label="On time" value={board.counts.onTime} icon={CheckCircle2} tone="emerald" />
              <Tile label="Late" value={board.counts.late} icon={AlarmClock} tone="amber" />
              <Tile
                label={day === today ? "Absent now" : "Absent"}
                value={board.counts.absent}
                icon={UserX}
                tone="red"
                strong={board.counts.absent > 0}
              />
              <Tile label="Running late" value={board.counts.runningLate} icon={TimerReset} tone="sky" />
              <Tile label="On leave" value={board.counts.leave} icon={Palmtree} tone="violet" />
            </div>
            {day === today && board.counts.notYet > 0 && (
              <p className="-mt-3 text-xs text-muted-foreground">
                {board.counts.notYet} not in yet — work starts at {board.schedule.startTime}.
              </p>
            )}

            <TeamBoard rows={board.rows} day={day} canEdit={canEdit} />

            {canEdit && (
              <details className="group rounded-2xl border border-border bg-card shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5">
                  <div>
                    <h2 className="font-display text-lg">Work hours</h2>
                    <p className="text-sm text-muted-foreground">
                      {board.schedule.startTime}–{board.schedule.endTime} · {workDaysLabel}
                    </p>
                  </div>
                  <span className="rounded-full border border-border px-3 py-1 text-sm font-medium group-open:hidden">Change</span>
                </summary>
                <div className="border-t border-border p-5">
                  <WorkScheduleForm schedule={board.schedule} />
                </div>
              </details>
            )}
          </div>
        )}

        {mine && (
          <div className={cn(!board && "max-w-xl")}>
            <MyAttendance
              data={{
                today: mine.today,
                isWorkDayToday: mine.isWorkDayToday,
                startTime: mine.schedule.startTime,
                checkedIn: mine.checkedIn,
                todayStatus: mine.todayStatus,
                todayNotice: mine.todayNotice,
                days: mine.days,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const TONES = {
  emerald: "text-emerald-600 bg-emerald-500/10",
  amber: "text-amber-600 bg-amber-500/15",
  red: "text-red-600 bg-red-500/10",
  sky: "text-sky-600 bg-sky-500/10",
  violet: "text-violet-600 bg-violet-500/10",
} as const;

function Tile({
  label,
  value,
  icon: Icon,
  tone,
  strong,
}: {
  label: string;
  value: number;
  icon: typeof CheckCircle2;
  tone: keyof typeof TONES;
  strong?: boolean;
}) {
  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-sm", strong ? "border-red-500/40" : "border-border")}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", TONES[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 font-display text-3xl">{value}</p>
    </div>
  );
}

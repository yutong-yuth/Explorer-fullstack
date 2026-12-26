import { prisma } from "@/lib/db";
import {
  DEFAULT_SCHEDULE,
  addDays,
  attendanceStatus,
  dateToDay,
  dayToDate,
  formatClock,
  isWorkDay,
  parseWorkDays,
  workDayOf,
  type AttendanceKind,
  type WorkSchedule,
} from "@/lib/attendance";

export async function getWorkSchedule(): Promise<WorkSchedule> {
  const settings = await prisma.siteSettings.findUnique({
    where: { id: "default" },
    select: { workStartTime: true, workEndTime: true, workDays: true },
  });
  if (!settings) return DEFAULT_SCHEDULE;
  const workDays = parseWorkDays(settings.workDays);
  return {
    startTime: settings.workStartTime || DEFAULT_SCHEDULE.startTime,
    endTime: settings.workEndTime || DEFAULT_SCHEDULE.endTime,
    workDays: workDays.length ? workDays : DEFAULT_SCHEDULE.workDays,
  };
}

/** The first day anyone's attendance was recorded; before it there's no data (not absences). */
async function trackingStartDay(today: string) {
  const first = await prisma.attendance.aggregate({ _min: { day: true } });
  const day = first._min.day ? dateToDay(first._min.day) : today;
  return day < today ? day : today;
}

type LeaveSpan = { employeeId: string; startDate: Date; endDate: Date };

function onLeaveOn(leaves: LeaveSpan[], employeeId: string, day: string) {
  const d = dayToDate(day).getTime();
  return leaves.some((l) => l.employeeId === employeeId && l.startDate.getTime() <= d && l.endDate.getTime() >= d);
}

export interface AttendanceRow {
  employeeId: string;
  name: string;
  position: string;
  image: string | null;
  kind: AttendanceKind;
  checkIn: string | null;
  checkOut: string | null;
  checkInIso: string | null;
  checkOutIso: string | null;
  lateMinutes: number;
  warnedMinutes: number | null;
  warnedAt: string | null;
  warnedReason: string | null;
  keptWarning: boolean;
  note: string | null;
  editedByName: string | null;
  month: { late: number; absent: number; lateMinutes: number };
}

/** Everyone's attendance for one day, plus their totals for that month so far. */
export async function getAttendanceBoard(day: string) {
  const now = new Date();
  const today = workDayOf(now);
  const schedule = await getWorkSchedule();
  const monthStart = `${day.slice(0, 8)}01`;
  const lastCounted = day < today ? day : today; // month totals never count future days
  const trackedFrom = await trackingStartDay(today);

  const [employees, records, leaves] = await Promise.all([
    prisma.employee.findMany({
      where: { status: { not: "LEFT" }, startDate: { lte: dayToDate(day) } },
      select: { id: true, fullName: true, position: true, department: true, status: true, startDate: true, user: { select: { image: true } } },
      orderBy: { fullName: "asc" },
    }),
    prisma.attendance.findMany({ where: { day: { gte: dayToDate(monthStart), lte: dayToDate(day) } } }),
    prisma.leaveRequest.findMany({
      where: { status: "APPROVED", startDate: { lte: dayToDate(day) }, endDate: { gte: dayToDate(monthStart) } },
      select: { employeeId: true, startDate: true, endDate: true },
    }),
  ]);

  const byKey = new Map(records.map((r) => [`${r.employeeId}:${dateToDay(r.day)}`, r]));

  const rows: AttendanceRow[] = employees.map((e) => {
    const rec = byKey.get(`${e.id}:${day}`);
    const status = attendanceStatus({
      day,
      now,
      schedule,
      onLeave: e.status === "ON_LEAVE" || onLeaveOn(leaves, e.id, day),
      trackedFrom,
      checkInAt: rec?.checkInAt ?? null,
      lateNoticeMinutes: rec?.lateNoticeMinutes ?? null,
      lateNoticeAt: rec?.lateNoticeAt ?? null,
    });

    // Month so far: late check-ins and absences on work days since they started.
    const month = { late: 0, absent: 0, lateMinutes: 0 };
    const employeeStart = dateToDay(e.startDate);
    for (let d = monthStart; d <= lastCounted; d = addDays(d, 1)) {
      if (d < employeeStart || !isWorkDay(d, schedule)) continue;
      const r = byKey.get(`${e.id}:${d}`);
      const s = attendanceStatus({
        day: d,
        now,
        schedule,
        onLeave: e.status === "ON_LEAVE" || onLeaveOn(leaves, e.id, d),
        trackedFrom,
        checkInAt: r?.checkInAt ?? null,
        lateNoticeMinutes: r?.lateNoticeMinutes ?? null,
        lateNoticeAt: r?.lateNoticeAt ?? null,
      });
      if (s.kind === "late") {
        month.late += 1;
        month.lateMinutes += s.lateMinutes;
      }
      if (s.kind === "absent") month.absent += 1;
    }

    return {
      employeeId: e.id,
      name: e.fullName,
      position: `${e.position} · ${e.department}`,
      image: e.user?.image ?? null,
      kind: status.kind,
      checkIn: rec?.checkInAt ? formatClock(rec.checkInAt) : null,
      checkOut: rec?.checkOutAt ? formatClock(rec.checkOutAt) : null,
      checkInIso: rec?.checkInAt?.toISOString() ?? null,
      checkOutIso: rec?.checkOutAt?.toISOString() ?? null,
      lateMinutes: status.lateMinutes,
      warnedMinutes: status.warnedMinutes,
      warnedAt: rec?.lateNoticeAt ? formatClock(rec.lateNoticeAt) : null,
      warnedReason: rec?.lateNoticeReason ?? null,
      keptWarning: status.keptWarning,
      note: rec?.note ?? null,
      editedByName: rec?.editedByName ?? null,
      month,
    };
  });

  const counts = {
    total: rows.length,
    onTime: rows.filter((r) => r.kind === "on-time").length,
    late: rows.filter((r) => r.kind === "late").length,
    absent: rows.filter((r) => r.kind === "absent").length,
    runningLate: rows.filter((r) => r.kind === "running-late").length,
    leave: rows.filter((r) => r.kind === "leave").length,
    notYet: rows.filter((r) => r.kind === "not-yet").length,
  };

  return { day, today, schedule, rows, counts, trackedFrom, isWorkDay: isWorkDay(day, schedule) };
}

/** An employee's own last two weeks. */
export async function getMyAttendance(employeeId: string) {
  const now = new Date();
  const today = workDayOf(now);
  const schedule = await getWorkSchedule();
  const from = addDays(today, -13);
  const trackedFrom = await trackingStartDay(today);

  const [employee, records, leaves] = await Promise.all([
    prisma.employee.findUnique({ where: { id: employeeId }, select: { status: true, startDate: true } }),
    prisma.attendance.findMany({ where: { employeeId, day: { gte: dayToDate(from), lte: dayToDate(today) } } }),
    prisma.leaveRequest.findMany({
      where: { employeeId, status: "APPROVED", startDate: { lte: dayToDate(today) }, endDate: { gte: dayToDate(from) } },
      select: { employeeId: true, startDate: true, endDate: true },
    }),
  ]);
  const byDay = new Map(records.map((r) => [dateToDay(r.day), r]));
  const employeeStart = employee ? dateToDay(employee.startDate) : from;

  const days = [];
  for (let d = today; d >= from; d = addDays(d, -1)) {
    if (d < employeeStart) break;
    const r = byDay.get(d);
    const s = attendanceStatus({
      day: d,
      now,
      schedule,
      onLeave: employee?.status === "ON_LEAVE" || onLeaveOn(leaves, employeeId, d),
      trackedFrom,
      checkInAt: r?.checkInAt ?? null,
      lateNoticeMinutes: r?.lateNoticeMinutes ?? null,
      lateNoticeAt: r?.lateNoticeAt ?? null,
    });
    if ((s.kind === "day-off" || s.kind === "untracked") && !r) continue;
    days.push({
      day: d,
      kind: s.kind,
      lateMinutes: s.lateMinutes,
      checkIn: r?.checkInAt ? formatClock(r.checkInAt) : null,
      checkOut: r?.checkOutAt ? formatClock(r.checkOutAt) : null,
      warnedMinutes: r?.lateNoticeMinutes ?? null,
    });
  }

  const todayRecord = byDay.get(today);
  return {
    today,
    schedule,
    isWorkDayToday: isWorkDay(today, schedule),
    todayStatus: days[0]?.day === today ? days[0] : null,
    todayNotice: todayRecord?.lateNoticeMinutes
      ? { minutes: todayRecord.lateNoticeMinutes, reason: todayRecord.lateNoticeReason, at: todayRecord.lateNoticeAt ? formatClock(todayRecord.lateNoticeAt) : null }
      : null,
    checkedIn: Boolean(todayRecord?.checkInAt),
    days,
  };
}

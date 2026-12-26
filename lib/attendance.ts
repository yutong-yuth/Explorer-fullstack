/**
 * Attendance rules and time helpers (pure: safe for server and client).
 *
 * All work times are in the office's time zone (Cambodia by default), whatever
 * time zone the server or the viewer's browser happens to use.
 */

export const ATTENDANCE_TIME_ZONE = process.env.ATTENDANCE_TIME_ZONE || "Asia/Phnom_Penh";

/** The "I'll be late" choices employees can send. */
export const LATE_NOTICE_MINUTES = [5, 15, 30] as const;
export type LateNoticeMinutes = (typeof LATE_NOTICE_MINUTES)[number];

/** A second scan within this time is treated as an accidental double scan. */
export const DOUBLE_SCAN_MS = 2 * 60_000;

export const WEEKDAYS = [
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
  { value: 0, short: "Sun" },
] as const;

export interface WorkSchedule {
  /** "08:00" */
  startTime: string;
  /** "17:00" */
  endTime: string;
  /** 0 = Sunday … 6 = Saturday */
  workDays: number[];
}

export const DEFAULT_SCHEDULE: WorkSchedule = { startTime: "08:00", endTime: "17:00", workDays: [1, 2, 3, 4, 5] };

export function parseWorkDays(value: string | null | undefined) {
  const days = (value ?? "")
    .split(",")
    .map((d) => Number(d.trim()))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return [...new Set(days)];
}

export function isValidTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function zonedParts(date: Date, timeZone = ATTENDANCE_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

/** The office's calendar day for an instant, as "YYYY-MM-DD". */
export function workDayOf(date = new Date(), timeZone = ATTENDANCE_TIME_ZONE) {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** The instant of "HH:mm" office time on a given day. */
export function zonedInstant(day: string, time: string, timeZone = ATTENDANCE_TIME_ZONE) {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const p = zonedParts(new Date(guess), timeZone);
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - guess;
  return new Date(guess - offset);
}

/** "08:03" in office time. */
export function formatClock(date: Date | string, timeZone = ATTENDANCE_TIME_ZONE) {
  const p = zonedParts(new Date(date), timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** "YYYY-MM-DD" -> Date at UTC midnight, the form @db.Date columns use. */
export function dayToDate(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dateToDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function weekdayOf(day: string) {
  return dayToDate(day).getUTCDay();
}

export function addDays(day: string, n: number) {
  const d = dayToDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return dateToDay(d);
}

export function isWorkDay(day: string, schedule: WorkSchedule) {
  return schedule.workDays.includes(weekdayOf(day));
}

/** "1 h 05 min" / "12 min" */
export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

export type AttendanceKind =
  | "on-time" // checked in by start time
  | "late" // checked in after start time
  | "running-late" // not in yet, but warned and still inside the warned time
  | "not-yet" // today, before start time
  | "absent" // work day, no check-in, not on leave
  | "leave" // approved time off
  | "day-off" // not a work day and didn't come in
  | "untracked"; // before attendance tracking started: no data, not "absent"

export interface AttendanceInput {
  day: string;
  now: Date;
  schedule: WorkSchedule;
  onLeave: boolean;
  checkInAt: Date | null;
  lateNoticeMinutes: number | null;
  lateNoticeAt: Date | null;
  /** First day attendance was recorded at all ("YYYY-MM-DD"); earlier days are "untracked". */
  trackedFrom?: string;
}

export interface AttendanceResult {
  kind: AttendanceKind;
  /** Minutes after start time (only when they checked in late). */
  lateMinutes: number;
  /** The warning they sent, if any. */
  warnedMinutes: number | null;
  /** True when they warned before start time and arrived within the warned minutes. */
  keptWarning: boolean;
}

export function attendanceStatus(input: AttendanceInput): AttendanceResult {
  const { day, now, schedule, onLeave, checkInAt, lateNoticeMinutes } = input;
  const start = zonedInstant(day, schedule.startTime);
  const warnedMinutes = lateNoticeMinutes ?? null;

  if (checkInAt) {
    // Late counts whole minutes after start: 08:00:59 is still on time.
    const lateMinutes = Math.max(0, Math.floor((checkInAt.getTime() - start.getTime()) / 60_000));
    const kind = lateMinutes > 0 && isWorkDay(day, schedule) ? "late" : "on-time";
    return {
      kind,
      lateMinutes: kind === "late" ? lateMinutes : 0,
      warnedMinutes,
      keptWarning: kind === "late" && warnedMinutes !== null && lateMinutes <= warnedMinutes,
    };
  }

  if (onLeave) return { kind: "leave", lateMinutes: 0, warnedMinutes, keptWarning: false };
  if (input.trackedFrom && day < input.trackedFrom) return { kind: "untracked", lateMinutes: 0, warnedMinutes, keptWarning: false };
  if (!isWorkDay(day, schedule)) return { kind: "day-off", lateMinutes: 0, warnedMinutes, keptWarning: false };

  const today = workDayOf(now);
  if (day > today || (day === today && now < start)) {
    return { kind: "not-yet", lateMinutes: 0, warnedMinutes, keptWarning: false };
  }
  if (day === today && warnedMinutes !== null && now.getTime() < start.getTime() + warnedMinutes * 60_000) {
    return { kind: "running-late", lateMinutes: 0, warnedMinutes, keptWarning: false };
  }
  return { kind: "absent", lateMinutes: 0, warnedMinutes, keptWarning: false };
}

/** Accepts the staff card's QR content (the verify URL) or a bare card token. */
export function cardTokenFromScan(value: string) {
  const text = value.trim();
  const match = text.match(/\/staff\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  if (match) return match[1].toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text) ? text.toLowerCase() : null;
}

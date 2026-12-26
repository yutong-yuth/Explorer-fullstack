import type { LeaveStatus, LeaveType } from "@prisma/client";

export const LEAVE_TYPES: { value: LeaveType; label: string; hint: string }[] = [
  { value: "ANNUAL", label: "Annual leave", hint: "Holiday or planned days off" },
  { value: "SICK", label: "Sick leave", hint: "Unwell or a medical appointment" },
  { value: "PERSONAL", label: "Personal", hint: "Family or personal matters" },
  { value: "EMERGENCY", label: "Emergency", hint: "Something urgent and unplanned" },
  { value: "OTHER", label: "Other", hint: "Explain in the reason" },
];

export const LEAVE_TYPE_LABEL = Object.fromEntries(LEAVE_TYPES.map((t) => [t.value, t.label])) as Record<LeaveType, string>;

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  PENDING: "Waiting for approval",
  APPROVED: "Approved",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};

/** "2026-12-14" for a date stored as UTC midnight. */
export function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parse(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

/** Monday–Friday days between two dates, both included. */
export function workingDays(startDay: string, endDay: string) {
  const start = parse(startDay);
  const end = parse(endDay);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
  let count = 0;
  for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}

/** The next weekday after the last day off. */
export function nextWorkingDay(endDay: string) {
  const d = parse(endDay);
  if (Number.isNaN(d.getTime())) return "";
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return isoDay(d);
}

export function formatDay(day: string, withWeekday = true) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: withWeekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parse(day));
}

/** Today's date in the server's time zone, as "YYYY-MM-DD". */
export function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

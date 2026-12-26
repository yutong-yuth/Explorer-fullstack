"use server";

import { revalidatePath } from "next/cache";

import {
  DOUBLE_SCAN_MS,
  LATE_NOTICE_MINUTES,
  attendanceStatus,
  cardTokenFromScan,
  dayToDate,
  formatClock,
  isValidTime,
  workDayOf,
  zonedInstant,
} from "@/lib/attendance";
import { prisma } from "@/lib/db";
import { denyUnless, getStaffAccess } from "@/lib/permissions";
import { getWorkSchedule } from "@/lib/queries-attendance";
import { staffNumber } from "@/lib/staff-card";

function done() {
  revalidatePath("/admin/attendance");
  revalidatePath("/admin");
}

export type ScanResult =
  | {
      success: true;
      action: "checked-in" | "checked-out" | "duplicate";
      name: string;
      position: string;
      staffNo: string;
      image: string | null;
      time: string;
      lateMinutes: number;
      warnedMinutes: number | null;
      keptWarning: boolean;
      workedMinutes: number | null;
    }
  | { success: false; error: string };

/** Scan station: a staff card's QR checks the employee in (first scan) or out (later scan). */
export async function scanStaffCard(scanned: string): Promise<ScanResult> {
  const denied = await denyUnless("attendance", "edit");
  if (denied) return denied;

  const token = cardTokenFromScan(String(scanned ?? ""));
  if (!token) return { success: false, error: "That QR code isn't an Explore staff card." };

  const employee = await prisma.employee.findUnique({
    where: { cardToken: token },
    select: { id: true, fullName: true, position: true, employeeNo: true, status: true, user: { select: { image: true } } },
  });
  if (!employee) return { success: false, error: "Card not recognised. It may have been replaced by a newer card." };
  if (employee.status === "LEFT") return { success: false, error: `${employee.fullName} no longer works here.` };

  const now = new Date();
  const day = workDayOf(now);
  const schedule = await getWorkSchedule();
  const key = { employeeId_day: { employeeId: employee.id, day: dayToDate(day) } };

  const record = await prisma.attendance.upsert({ where: key, create: { employeeId: employee.id, day: dayToDate(day) }, update: {} });

  let action: "checked-in" | "checked-out" | "duplicate";
  let saved = record;
  const lastScan = record.checkOutAt ?? record.checkInAt;
  if (!record.checkInAt) {
    // updateMany with checkInAt: null makes two scans at the same moment count once.
    const claim = await prisma.attendance.updateMany({ where: { id: record.id, checkInAt: null }, data: { checkInAt: now } });
    action = claim.count === 1 ? "checked-in" : "duplicate";
    saved = (await prisma.attendance.findUnique({ where: { id: record.id } }))!;
  } else if (lastScan && now.getTime() - lastScan.getTime() < DOUBLE_SCAN_MS) {
    action = "duplicate";
  } else {
    saved = await prisma.attendance.update({ where: { id: record.id }, data: { checkOutAt: now } });
    action = "checked-out";
  }

  const status = attendanceStatus({
    day,
    now,
    schedule,
    onLeave: false,
    checkInAt: saved.checkInAt,
    lateNoticeMinutes: saved.lateNoticeMinutes,
    lateNoticeAt: saved.lateNoticeAt,
  });
  done();
  return {
    success: true,
    action,
    name: employee.fullName,
    position: employee.position,
    staffNo: staffNumber(employee.employeeNo),
    image: employee.user?.image ?? null,
    time: formatClock(action === "checked-out" ? saved.checkOutAt! : saved.checkInAt!),
    lateMinutes: status.lateMinutes,
    warnedMinutes: saved.lateNoticeMinutes,
    keptWarning: status.keptWarning,
    workedMinutes:
      action === "checked-out" && saved.checkInAt && saved.checkOutAt
        ? Math.round((saved.checkOutAt.getTime() - saved.checkInAt.getTime()) / 60_000)
        : null,
  };
}

async function myEmployee() {
  const access = await getStaffAccess();
  if (!access) return null;
  return prisma.employee.findUnique({ where: { userId: access.user.id }, select: { id: true, status: true } });
}

/** "I'll be late" — sent by the employee for today. */
export async function sendLateNotice(input: { minutes: number; reason?: string }) {
  const me = await myEmployee();
  if (!me) return { success: false as const, error: "Only employees can send a late notice." };
  if (me.status === "LEFT") return { success: false as const, error: "Your employee record is closed." };

  const minutes = Number(input?.minutes);
  if (!(LATE_NOTICE_MINUTES as readonly number[]).includes(minutes)) {
    return { success: false as const, error: "Choose 5, 15 or 30 minutes." };
  }
  const reason = String(input?.reason ?? "").trim().slice(0, 200) || null;

  const day = dayToDate(workDayOf());
  const existing = await prisma.attendance.findUnique({ where: { employeeId_day: { employeeId: me.id, day } } });
  if (existing?.checkInAt) return { success: false as const, error: "You've already checked in today." };

  await prisma.attendance.upsert({
    where: { employeeId_day: { employeeId: me.id, day } },
    create: { employeeId: me.id, day, lateNoticeMinutes: minutes, lateNoticeReason: reason, lateNoticeAt: new Date() },
    update: { lateNoticeMinutes: minutes, lateNoticeReason: reason, lateNoticeAt: new Date() },
  });
  done();
  return { success: true as const };
}

export async function cancelLateNotice() {
  const me = await myEmployee();
  if (!me) return { success: false as const, error: "Only employees can send a late notice." };
  const day = dayToDate(workDayOf());
  await prisma.attendance.updateMany({
    where: { employeeId: me.id, day, checkInAt: null },
    data: { lateNoticeMinutes: null, lateNoticeReason: null, lateNoticeAt: null },
  });
  done();
  return { success: true as const };
}

/** Office hours used to decide who is late or absent. */
export async function updateWorkSchedule(input: { startTime: string; endTime: string; workDays: number[] }) {
  const denied = await denyUnless("attendance", "edit");
  if (denied) return denied;

  const startTime = String(input?.startTime ?? "");
  const endTime = String(input?.endTime ?? "");
  const workDays = [...new Set((input?.workDays ?? []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!isValidTime(startTime) || !isValidTime(endTime)) return { success: false as const, error: "Enter times like 08:00." };
  if (endTime <= startTime) return { success: false as const, error: "Work must end after it starts." };
  if (!workDays.length) return { success: false as const, error: "Choose at least one work day." };

  const data = { workStartTime: startTime, workEndTime: endTime, workDays: workDays.sort().join(",") };
  await prisma.siteSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  done();
  return { success: true as const };
}

/** Boss/Manager fix: forgotten card, scanner down, etc. Times are office time ("HH:mm"); empty clears. */
export async function correctAttendance(input: {
  employeeId: string;
  day: string;
  checkIn: string;
  checkOut: string;
  note: string;
}) {
  const denied = await denyUnless("attendance", "edit");
  if (denied) return denied;
  const access = (await getStaffAccess())!;

  const day = String(input?.day ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > workDayOf()) return { success: false as const, error: "Choose today or an earlier day." };
  const checkIn = String(input?.checkIn ?? "");
  const checkOut = String(input?.checkOut ?? "");
  if ((checkIn && !isValidTime(checkIn)) || (checkOut && !isValidTime(checkOut))) {
    return { success: false as const, error: "Enter times like 08:05." };
  }
  if (checkOut && !checkIn) return { success: false as const, error: "Add the check-in time too." };
  if (checkIn && checkOut && checkOut <= checkIn) return { success: false as const, error: "Check-out must be after check-in." };
  const note = String(input?.note ?? "").trim().slice(0, 200);
  if (note.length < 3) return { success: false as const, error: "Add a short note explaining the change." };

  const employee = await prisma.employee.findUnique({ where: { id: String(input?.employeeId ?? "") }, select: { id: true } });
  if (!employee) return { success: false as const, error: "Employee not found." };

  const data = {
    checkInAt: checkIn ? zonedInstant(day, checkIn) : null,
    checkOutAt: checkOut ? zonedInstant(day, checkOut) : null,
    note,
    editedByName: access.user.name ?? access.user.email ?? "Manager",
  };
  await prisma.attendance.upsert({
    where: { employeeId_day: { employeeId: employee.id, day: dayToDate(day) } },
    create: { employeeId: employee.id, day: dayToDate(day), ...data },
    update: data,
  });
  done();
  return { success: true as const };
}

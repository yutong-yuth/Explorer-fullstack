"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { denyUnless, getStaffAccess } from "@/lib/permissions";
import { moveToBin } from "@/lib/recycle-bin";

type Result = { success: true } | { success: false; error: string };

const ROLE_RANK: Record<string, number> = { USER: 0, STAFF: 1, ADMIN: 2, MANAGER: 3, BOSS: 4 };

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a date.");

function toDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function todayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function refresh() {
  revalidatePath("/admin/leave");
  revalidatePath("/admin");
}

async function myEmployee() {
  const access = await getStaffAccess();
  if (!access) return { access: null, employee: null };
  const employee = await prisma.employee.findUnique({ where: { userId: access.user.id }, select: { id: true, fullName: true } });
  return { access, employee };
}

const requestSchema = z
  .object({
    type: z.enum(["ANNUAL", "SICK", "PERSONAL", "EMERGENCY", "OTHER"]),
    startDate: isoDate,
    endDate: isoDate,
    returnDate: isoDate,
    reason: z.string().trim().min(5, "Please say why you need the time off.").max(1000, "Please keep the reason under 1000 characters."),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "The last day off can't be before the first day.", path: ["endDate"] })
  .refine((v) => v.returnDate > v.endDate, { message: "You come back after your last day off.", path: ["returnDate"] });

export async function requestLeave(input: z.input<typeof requestSchema>): Promise<Result> {
  const { access, employee } = await myEmployee();
  if (!access) return { success: false, error: "Please sign in with a staff account." };
  if (!employee) return { success: false, error: "Your login isn't linked to an employee record yet. Ask the Boss to link it." };

  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;

  const start = toDate(v.startDate);
  const end = toDate(v.endDate);
  if (v.type !== "SICK" && v.type !== "EMERGENCY" && start < todayUtc()) {
    return { success: false, error: "The first day off is in the past. Choose Sick or Emergency for leave you already took." };
  }

  const overlap = await prisma.leaveRequest.findFirst({
    where: {
      employeeId: employee.id,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { id: true },
  });
  if (overlap) return { success: false, error: "You already have a request for some of these days." };

  await prisma.leaveRequest.create({
    data: {
      employeeId: employee.id,
      type: v.type,
      startDate: start,
      endDate: end,
      returnDate: toDate(v.returnDate),
      reason: v.reason,
    },
  });
  refresh();
  return { success: true };
}

/** Staff withdraw their own request while it is still waiting. */
export async function cancelLeave(id: string): Promise<Result> {
  const { access, employee } = await myEmployee();
  if (!access || !employee) return { success: false, error: "Please sign in with your staff account." };
  const request = await prisma.leaveRequest.findUnique({ where: { id }, select: { employeeId: true, status: true } });
  if (!request || request.employeeId !== employee.id) return { success: false, error: "Request not found." };
  if (request.status !== "PENDING") return { success: false, error: "Only requests that are still waiting can be cancelled." };
  await prisma.leaveRequest.update({ where: { id }, data: { status: "CANCELLED" } });
  refresh();
  return { success: true };
}

/**
 * Approve or decline. Needs "Time off requests" edit permission, and the reviewer
 * must outrank the person asking: a Manager's own request goes to the Boss.
 */
export async function reviewLeave(id: string, approve: boolean, note: string): Promise<Result> {
  const denied = await denyUnless("leave", "edit");
  if (denied) return denied;
  const { access, employee } = await myEmployee();
  if (!access) return { success: false, error: "Please sign in with a staff account." };

  const request = await prisma.leaveRequest.findUnique({
    where: { id },
    include: { employee: { select: { id: true, user: { select: { role: true } } } } },
  });
  if (!request) return { success: false, error: "Request not found." };
  if (request.status !== "PENDING") return { success: false, error: "This request has already been answered." };

  if (access.role !== "BOSS") {
    if (employee && request.employeeId === employee.id) {
      return { success: false, error: "You can't approve your own request. The Boss will review it." };
    }
    const requesterRank = ROLE_RANK[request.employee.user?.role ?? "USER"] ?? 0;
    if (requesterRank >= ROLE_RANK[access.role]) {
      return { success: false, error: "This person's request goes to someone above their role. The Boss will review it." };
    }
  }

  const reviewNote = note.trim().slice(0, 500);
  if (!approve && !reviewNote) return { success: false, error: "Please add a short note saying why it is declined." };

  await prisma.leaveRequest.update({
    where: { id },
    data: {
      status: approve ? "APPROVED" : "DECLINED",
      reviewNote: reviewNote || null,
      reviewerName: employee?.fullName ?? access.user.name ?? access.user.email ?? "Manager",
      reviewedAt: new Date(),
    },
  });
  refresh();
  return { success: true };
}

export async function deleteLeave(id: string): Promise<Result> {
  const denied = await denyUnless("leave", "delete");
  if (denied) return denied;
  await moveToBin("leave", id, (tx) => tx.leaveRequest.delete({ where: { id } })).catch(() => null);
  refresh();
  return { success: true };
}

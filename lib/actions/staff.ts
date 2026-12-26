"use server";

import type { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { forgetIssuedPassword, rememberIssuedPassword } from "@/lib/issued-passwords";
import {
  CONFIGURABLE_ROLES,
  RESOURCES,
  denyUnless,
  denyUnlessBoss,
  getStaffAccess,
} from "@/lib/permissions";
import { DEPARTMENT_NAMES, findPosition } from "@/lib/employee-roles";
import { moveToBin } from "@/lib/recycle-bin";
import { passwordSchema } from "@/lib/validations";

type Result = { success: true } | { success: false; error: string };

function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Please check the form.";
}

// ---------------------------------------------------------------------------
// Roles & permissions (Boss only)
// ---------------------------------------------------------------------------

const permissionRowSchema = z.object({
  role: z.enum(CONFIGURABLE_ROLES),
  resource: z.string().refine((value) => value in RESOURCES, "Unknown area."),
  view: z.boolean(),
  edit: z.boolean(),
  delete: z.boolean(),
});

export async function saveRolePermissions(rows: unknown): Promise<Result> {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  const parsed = z.array(permissionRowSchema).max(200).safeParse(rows);
  if (!parsed.success) return { success: false, error: firstError(parsed.error) };

  await prisma.$transaction(
    parsed.data.map((row) => {
      // Editing or deleting something you can't see makes no sense.
      const view = row.view || row.edit || row.delete;
      return prisma.rolePermission.upsert({
        where: { role_resource: { role: row.role, resource: row.resource } },
        create: { role: row.role, resource: row.resource, canView: view, canEdit: row.edit, canDelete: row.delete },
        update: { canView: view, canEdit: row.edit, canDelete: row.delete },
      });
    })
  );
  revalidatePath("/admin", "layout");
  return { success: true };
}

export async function resetRolePermissions(): Promise<Result> {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  await prisma.rolePermission.deleteMany({});
  revalidatePath("/admin", "layout");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------

const money = z.coerce.number().min(0, "Amount can't be negative.").max(1_000_000, "Amount is too large.");

const employeeSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the employee's name.").max(120),
  position: z.string().trim().min(2, "Enter a position.").max(80),
  department: z.string().trim().min(2, "Enter a department.").max(80),
  email: z.string().trim().email("Enter a valid email.").max(160).or(z.literal("")),
  phone: z.string().trim().max(40).or(z.literal("")),
  startDate: z.coerce.date({ invalid_type_error: "Choose a start date." }),
  /** Contract end or last working day; "" for open-ended. */
  endDate: z.union([z.literal(""), z.coerce.date({ invalid_type_error: "Choose a valid end date." })]).optional(),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"]).default("FULL_TIME"),
  /** Employee id of their line manager; "" for none. */
  managerId: z.string().trim().max(64).or(z.literal("")).optional(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "LEFT"]),
  baseSalary: money.optional(),
  notes: z.string().trim().max(2000).or(z.literal("")),
  /** Boss only: login account to link (by email) and the role it gets. */
  accountEmail: z.string().trim().email("Enter a valid account email.").or(z.literal("")).optional(),
  accountRole: z.enum(["STAFF", "ADMIN", "MANAGER", "BOSS"]).optional(),
  /** Boss only: when no account uses accountEmail yet, create one with this password. */
  accountPassword: passwordSchema.or(z.literal("")).optional(),
});

async function applyAccountLink(
  employeeId: string,
  accountEmail: string | undefined,
  accountRole: Role | undefined,
  accountPassword: string | undefined
) {
  if (accountEmail === undefined) return null;
  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, include: { user: true } });
  if (!employee) return "Employee not found.";
  const previous = employee.user;

  let account = accountEmail
    ? await prisma.user.findFirst({ where: { email: { equals: accountEmail, mode: "insensitive" } } })
    : null;
  if (accountEmail && !account) {
    if (!accountPassword) return "No account uses that email yet. Enter a password to create the login.";
    // A login the Boss creates directly — the email doesn't need to be a real inbox.
    account = await prisma.user.create({
      data: {
        email: accountEmail.toLowerCase(),
        name: employee.fullName,
        password: await bcrypt.hash(accountPassword, 12),
        emailVerified: new Date(),
        role: "USER",
      },
    });
    await rememberIssuedPassword(employeeId, accountPassword);
  } else if (!account || account.id !== previous?.id) {
    // Unlinked, or linked to an existing account whose password we don't know.
    await forgetIssuedPassword(employeeId);
  }
  if (account) {
    const linkedElsewhere = await prisma.employee.findFirst({ where: { userId: account.id, NOT: { id: employeeId } } });
    if (linkedElsewhere) return `That account is already linked to ${linkedElsewhere.fullName}.`;
  }

  // The account losing staff access (unlinked, replaced, or demoted from Boss) must not be the last Boss.
  const losingBoss =
    (previous?.role === "BOSS" && previous.id !== account?.id) ||
    (account?.role === "BOSS" && accountRole !== "BOSS");
  if (losingBoss && (await prisma.user.count({ where: { role: "BOSS" } })) <= 1) {
    return "There must always be at least one Boss.";
  }

  await prisma.$transaction([
    ...(previous && previous.id !== account?.id
      ? [prisma.user.update({ where: { id: previous.id }, data: { role: "USER" } })]
      : []),
    prisma.employee.update({ where: { id: employeeId }, data: { userId: account?.id ?? null } }),
    ...(account ? [prisma.user.update({ where: { id: account.id }, data: { role: accountRole ?? "STAFF" } })] : []),
  ]);
  return null;
}

/** The manager must exist, and must not be the employee or anyone who (indirectly) reports to them. */
async function checkManager(employeeId: string | null, managerId: string): Promise<string | null> {
  if (managerId === employeeId) return "An employee can't report to themselves.";
  const seen = new Set<string>();
  let current: string | null = managerId;
  while (current) {
    if (current === employeeId) return "That manager already reports to this employee, so it would make a loop.";
    if (seen.has(current)) break;
    seen.add(current);
    const next: { managerId: string | null } | null = await prisma.employee.findUnique({ where: { id: current }, select: { managerId: true } });
    if (!next) return current === managerId ? "Choose a manager from the list." : null;
    current = next.managerId;
  }
  return null;
}

export async function saveEmployee(id: string | null, input: unknown): Promise<Result> {
  const denied = await denyUnless("employees", "edit");
  if (denied) return denied;
  const access = (await getStaffAccess())!;
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: firstError(parsed.error) };
  const { accountEmail, accountRole, accountPassword, baseSalary, endDate: endInput, managerId: managerInput, ...data } = parsed.data;

  // A listed position always belongs to its own department; any other title needs a listed department.
  const listed = findPosition(data.position);
  if (listed) {
    data.position = listed.position;
    data.department = listed.department;
  } else if (!DEPARTMENT_NAMES.includes(data.department)) {
    return { success: false, error: "Choose a department from the list." };
  }

  // Someone who has left always has a last working day; default it to today.
  const endDate = endInput instanceof Date ? endInput : data.status === "LEFT" ? new Date(new Date().toISOString().slice(0, 10)) : null;
  if (endDate && endDate < data.startDate) return { success: false, error: "The end date can't be before the start date." };

  const managerId = managerInput || null;
  if (managerId) {
    const managerError = await checkManager(id, managerId);
    if (managerError) return { success: false, error: managerError };
  }

  const canSetSalary = access.permissions.payroll.edit;
  const isBoss = access.role === "BOSS";
  const fields = {
    ...data,
    endDate,
    managerId,
    email: data.email || null,
    phone: data.phone || null,
    notes: data.notes || null,
    ...(canSetSalary && baseSalary !== undefined ? { baseSalary: Math.round(baseSalary * 100) } : {}),
  };

  const employee = id
    ? await prisma.employee.update({ where: { id }, data: fields })
    : await prisma.employee.create({ data: fields });

  if (isBoss) {
    const linkError = await applyAccountLink(employee.id, accountEmail, accountRole, accountPassword || undefined);
    if (linkError) {
      revalidatePath("/admin/employees");
      return { success: false, error: `Employee saved, but: ${linkError}` };
    }
  }

  revalidatePath("/admin/employees");
  revalidatePath("/admin/payroll");
  revalidatePath("/admin/customers");
  return { success: true };
}

export async function deleteEmployee(id: string): Promise<Result> {
  const denied = await denyUnless("employees", "delete");
  if (denied) return denied;
  const employee = await prisma.employee.findUnique({ where: { id }, include: { user: true } });
  if (!employee) return { success: false, error: "Employee not found." };
  if (employee.user?.role === "BOSS") return { success: false, error: "The Boss's employee record can't be deleted." };

  // Removing someone from staff also removes their admin access.
  // The bin keeps their records and their admin role, so the Boss can restore everything.
  await moveToBin("employee", id, async (tx) => {
    if (employee.userId) await tx.user.update({ where: { id: employee.userId }, data: { role: "USER" } });
    await tx.employee.delete({ where: { id } });
  });
  revalidatePath("/admin/employees");
  revalidatePath("/admin/payroll");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Salaries
// ---------------------------------------------------------------------------

const periodSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export async function generatePayroll(input: unknown): Promise<Result & { created?: number }> {
  const denied = await denyUnless("payroll", "edit");
  if (denied) return denied;
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Choose a valid month." };
  const { year, month } = parsed.data;

  const employees = await prisma.employee.findMany({
    where: { status: { in: ["ACTIVE", "ON_LEAVE"] }, salaryPayments: { none: { periodYear: year, periodMonth: month } } },
  });
  if (employees.length > 0) {
    await prisma.salaryPayment.createMany({
      data: employees.map((employee) => ({
        employeeId: employee.id,
        periodYear: year,
        periodMonth: month,
        baseSalary: employee.baseSalary,
        netPay: employee.baseSalary,
      })),
      skipDuplicates: true,
    });
  }
  revalidatePath("/admin/payroll");
  return { success: true, created: employees.length };
}

const salaryUpdateSchema = z.object({
  baseSalary: money,
  bonus: money,
  deduction: money,
  note: z.string().trim().max(300).or(z.literal("")),
});

export async function updateSalaryPayment(id: string, input: unknown): Promise<Result> {
  const denied = await denyUnless("payroll", "edit");
  if (denied) return denied;
  const parsed = salaryUpdateSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: firstError(parsed.error) };
  const current = await prisma.salaryPayment.findUnique({ where: { id } });
  if (!current) return { success: false, error: "Salary record not found." };
  if (current.status === "PAID") return { success: false, error: "This salary is already paid. Mark it unpaid first to change it." };

  const base = Math.round(parsed.data.baseSalary * 100);
  const bonus = Math.round(parsed.data.bonus * 100);
  const deduction = Math.round(parsed.data.deduction * 100);
  const netPay = base + bonus - deduction;
  if (netPay < 0) return { success: false, error: "Deductions can't be more than the salary plus bonus." };

  await prisma.salaryPayment.update({
    where: { id },
    data: { baseSalary: base, bonus, deduction, netPay, note: parsed.data.note || null },
  });
  revalidatePath("/admin/payroll");
  return { success: true };
}

export async function setSalaryPaid(id: string, paid: boolean): Promise<Result> {
  const denied = await denyUnless("payroll", "edit");
  if (denied) return denied;
  await prisma.salaryPayment.update({
    where: { id },
    data: paid ? { status: "PAID", paidAt: new Date() } : { status: "PENDING", paidAt: null },
  });
  revalidatePath("/admin/payroll");
  return { success: true };
}

export async function deleteSalaryPayment(id: string): Promise<Result> {
  const denied = await denyUnless("payroll", "delete");
  if (denied) return denied;
  await moveToBin("salary", id, (tx) => tx.salaryPayment.delete({ where: { id } }));
  revalidatePath("/admin/payroll");
  return { success: true };
}


// ---------------------------------------------------------------------------
// Staff ID cards
// ---------------------------------------------------------------------------

/** Gives the employee a new card code: the old card's QR stops working. */
export async function reissueStaffCard(id: string): Promise<Result> {
  const denied = await denyUnless("employees", "edit");
  if (denied) return denied;
  await prisma.employee.update({ where: { id }, data: { cardToken: randomUUID() } });
  revalidatePath(`/admin/employees/${id}/card`);
  return { success: true };
}

// ---------------------------------------------------------------------------
// Staff passwords (Boss only). Passwords are stored hashed, so they can be
// replaced but never read back.
// ---------------------------------------------------------------------------

export async function resetStaffPassword(employeeId: string, newPassword: string): Promise<Result> {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  const parsed = passwordSchema.safeParse(newPassword);
  if (!parsed.success) return { success: false, error: firstError(parsed.error) };

  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { userId: true } });
  if (!employee?.userId) return { success: false, error: "This employee has no login account yet." };

  await prisma.user.update({
    where: { id: employee.userId },
    data: { password: await bcrypt.hash(parsed.data, 12) },
  });
  await rememberIssuedPassword(employeeId, parsed.data);
  revalidatePath("/admin/employees");
  return { success: true };
}

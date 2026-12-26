import type { Role } from "@prisma/client";
import { redirect } from "next/navigation";
import { cache } from "react";

import { getCurrentUser, signInPathForCurrentVisitor } from "@/lib/authz";
import { prisma } from "@/lib/db";

/**
 * Role-based access for the admin area.
 *
 * BOSS can do everything and is never limited. Every other staff role gets a
 * view / edit / delete switch per admin area; the Boss can change them on the
 * "Roles & permissions" page. Defaults below apply until the Boss saves changes.
 */

export const STAFF_ROLES = ["BOSS", "MANAGER", "ADMIN", "STAFF"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export const CONFIGURABLE_ROLES = ["MANAGER", "ADMIN", "STAFF"] as const;
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  BOSS: "Boss",
  MANAGER: "Manager",
  ADMIN: "Admin",
  STAFF: "Staff",
  USER: "Customer",
};

export const RESOURCES = {
  dashboard: "Dashboard",
  bookings: "Bookings & payments",
  reports: "Booking records & revenue",
  tours: "Tours",
  tourDates: "Departure dates",
  assignments: "Guide assignments",
  countries: "Countries",
  destinations: "Destinations",
  customers: "Customers",
  guides: "Tour guides",
  team: "Mentors & team",
  employees: "Employees",
  payroll: "Salaries",
  leave: "Time off requests (approve)",
  attendance: "Attendance (team board, card scanning)",
  messages: "Contact messages",
  telegram: "Telegram support",
  reviews: "Reviews",
  articles: "Travel articles",
  settings: "Site settings",
} as const;
export type Resource = keyof typeof RESOURCES;
export type Action = "view" | "edit" | "delete";

export interface Permission {
  view: boolean;
  edit: boolean;
  delete: boolean;
}
export type PermissionMap = Record<Resource, Permission>;

const NONE: Permission = { view: false, edit: false, delete: false };
const VIEW: Permission = { view: true, edit: false, delete: false };
const EDIT: Permission = { view: true, edit: true, delete: false };
const FULL: Permission = { view: true, edit: true, delete: true };

export const DEFAULT_PERMISSIONS: Record<ConfigurableRole, PermissionMap> = {
  MANAGER: {
    dashboard: VIEW, bookings: EDIT, reports: VIEW, tours: FULL, tourDates: FULL, assignments: FULL,
    countries: FULL, destinations: FULL, customers: VIEW, guides: FULL, team: FULL, employees: EDIT,
    payroll: EDIT, leave: FULL, attendance: EDIT, messages: FULL, telegram: EDIT, reviews: FULL, articles: FULL, settings: VIEW,
  },
  ADMIN: {
    dashboard: VIEW, bookings: EDIT, reports: VIEW, tours: EDIT, tourDates: EDIT, assignments: EDIT,
    countries: EDIT, destinations: EDIT, customers: VIEW, guides: EDIT, team: EDIT, employees: VIEW,
    payroll: NONE, leave: VIEW, attendance: NONE, messages: EDIT, telegram: EDIT, reviews: EDIT, articles: FULL, settings: NONE,
  },
  STAFF: {
    dashboard: VIEW, bookings: VIEW, reports: NONE, tours: VIEW, tourDates: VIEW, assignments: VIEW,
    countries: VIEW, destinations: VIEW, customers: NONE, guides: VIEW, team: NONE, employees: NONE,
    payroll: NONE, leave: NONE, attendance: NONE, messages: EDIT, telegram: EDIT, reviews: VIEW, articles: EDIT, settings: NONE,
  },
};

const ALL: PermissionMap = Object.fromEntries(Object.keys(RESOURCES).map((key) => [key, FULL])) as PermissionMap;
const NOTHING: PermissionMap = Object.fromEntries(Object.keys(RESOURCES).map((key) => [key, NONE])) as PermissionMap;

export function isStaffRole(role: Role | string | null | undefined): role is StaffRole {
  return Boolean(role && (STAFF_ROLES as readonly string[]).includes(role));
}

/** The effective permissions of one role (saved overrides on top of the defaults). */
export const getRolePermissions = cache(async (role: Role): Promise<PermissionMap> => {
  if (role === "BOSS") return ALL;
  if (!isStaffRole(role)) return NOTHING;

  const defaults = DEFAULT_PERMISSIONS[role as ConfigurableRole];
  const saved = await prisma.rolePermission.findMany({ where: { role } });
  const map = { ...defaults };
  for (const row of saved) {
    if (row.resource in RESOURCES) {
      map[row.resource as Resource] = { view: row.canView, edit: row.canEdit, delete: row.canDelete };
    }
  }
  return map;
});

/** Signed-in staff member and their permissions, or null for customers / visitors. */
export const getStaffAccess = cache(async () => {
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role)) return null;
  return { user, role: user.role as StaffRole, permissions: await getRolePermissions(user.role) };
});

const ACTION_WORDS: Record<Action, string> = { view: "view", edit: "change", delete: "delete" };

/**
 * For server actions: returns an error result when the current user may not do
 * this, or null when allowed.  Usage: `const denied = await denyUnless("tours", "edit"); if (denied) return denied;`
 */
export async function denyUnless(resource: Resource, action: Action) {
  const access = await getStaffAccess();
  if (!access) return { success: false as const, error: "Please sign in with a staff account." };
  if (!access.permissions[resource][action]) {
    return {
      success: false as const,
      error: `Your role (${ROLE_LABELS[access.role]}) can't ${ACTION_WORDS[action]} ${RESOURCES[resource].toLowerCase()}.`,
    };
  }
  return null;
}

/** Same as denyUnless, but throws: for actions that don't return a result object. */
export async function assertPermission(resource: Resource, action: Action) {
  const denied = await denyUnless(resource, action);
  if (denied) throw new Error(denied.error);
}

/** Boss-only operations (changing roles and permissions). */
export async function denyUnlessBoss() {
  const access = await getStaffAccess();
  if (access?.role !== "BOSS") return { success: false as const, error: "Only the Boss can do this." };
  return null;
}

/** For admin pages: redirects away when the user can't view this area. */
export async function requirePageAccess(resource: Resource) {
  const access = await getStaffAccess();
  if (!access) redirect(await signInPathForCurrentVisitor());
  if (!access.permissions[resource].view) redirect("/admin?denied=1");
  return access;
}

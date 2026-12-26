import {
  BookOpenText,
  Briefcase,
  Globe2,
  Inbox,
  LayoutDashboard,
  MapPinned,
  Settings,
  TicketCheck,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { PermissionMap, Resource, StaffRole } from "@/lib/permissions";

export interface AdminTab {
  href: string;
  label: string;
  /** Permission area this page belongs to; "boss" = Boss only. */
  resource: Resource | "boss";
}

export interface AdminSection {
  label: string;
  icon: LucideIcon;
  /** Pages in this section. The sidebar links to the first one the user may see. */
  tabs: AdminTab[];
}

/** One sidebar entry per section; sections with several pages show tabs at the top. */
export const adminSections: AdminSection[] = [
  { label: "Dashboard", icon: LayoutDashboard, tabs: [{ href: "/admin", label: "Dashboard", resource: "dashboard" }] },
  {
    label: "Bookings",
    icon: TicketCheck,
    tabs: [
      { href: "/admin/bookings", label: "All bookings", resource: "bookings" },
      { href: "/admin/reports", label: "Records & revenue", resource: "reports" },
    ],
  },
  {
    label: "Tours",
    icon: MapPinned,
    tabs: [
      { href: "/admin/tours", label: "Tours", resource: "tours" },
      { href: "/admin/tour-dates", label: "Departure dates", resource: "tourDates" },
      { href: "/admin/tour-assignments", label: "Guide assignments", resource: "assignments" },
    ],
  },
  {
    label: "Places",
    icon: Globe2,
    tabs: [
      { href: "/admin/countries", label: "Countries", resource: "countries" },
      { href: "/admin/destinations", label: "Destinations", resource: "destinations" },
    ],
  },
  {
    label: "People",
    icon: Users,
    tabs: [
      { href: "/admin/customers", label: "Customers", resource: "customers" },
      { href: "/admin/guides", label: "Tour guides", resource: "guides" },
      { href: "/admin/team", label: "Mentors & team", resource: "team" },
    ],
  },
  {
    label: "Staff",
    icon: Briefcase,
    tabs: [
      { href: "/admin/employees", label: "Employees", resource: "employees" },
      { href: "/admin/payroll", label: "Salaries", resource: "payroll" },
      { href: "/admin/leave", label: "Time off", resource: "leave" },
      { href: "/admin/attendance", label: "Attendance", resource: "attendance" },
    ],
  },
  {
    label: "Inbox",
    icon: Inbox,
    tabs: [
      { href: "/admin/contact", label: "Messages", resource: "messages" },
      { href: "/admin/telegram", label: "Telegram", resource: "telegram" },
      { href: "/admin/reviews", label: "Reviews", resource: "reviews" },
    ],
  },
  {
    label: "Travel articles",
    icon: BookOpenText,
    tabs: [{ href: "/admin/travel-articles", label: "Travel articles", resource: "articles" }],
  },
  {
    label: "Recycle bin",
    icon: Trash2,
    tabs: [{ href: "/admin/recycle-bin", label: "Recycle bin", resource: "boss" }],
  },
  {
    label: "Settings",
    icon: Settings,
    tabs: [
      { href: "/admin/settings", label: "Site settings", resource: "settings" },
      { href: "/admin/roles", label: "Roles & permissions", resource: "boss" },
    ],
  },
];

export interface AdminViewer {
  role: StaffRole;
  permissions: PermissionMap;
  /** Has an employee record, so can request time off. */
  isEmployee: boolean;
}

export function canSeeTab(tab: AdminTab, viewer: AdminViewer) {
  if (tab.resource === "boss") return viewer.role === "BOSS";
  if (tab.resource === "leave") return viewer.permissions.leave.view || viewer.isEmployee;
  // Every employee has their own attendance (check-ins, "running late"); the team board needs permission.
  if (tab.resource === "attendance") return viewer.permissions.attendance.view || viewer.isEmployee;
  return viewer.permissions[tab.resource].view;
}

/** The menu trimmed to what this person may open. Sections with no visible page disappear. */
export function visibleSections(viewer: AdminViewer) {
  return adminSections
    .map((section) => ({ ...section, tabs: section.tabs.filter((tab) => canSeeTab(tab, viewer)) }))
    .filter((section) => section.tabs.length > 0 || section.label === "Dashboard");
}

function tabMatches(tab: AdminTab, pathname: string) {
  return tab.href === "/admin" ? pathname === "/admin" : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
}

export function findAdminSection(pathname: string, sections: AdminSection[] = adminSections) {
  for (const section of sections) {
    const tab = section.tabs.find((item) => tabMatches(item, pathname));
    if (tab) return { section, tab };
  }
  return null;
}

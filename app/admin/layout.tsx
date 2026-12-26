import { AdminMobileNav } from "@/components/admin/mobile-nav";
import { AdminSectionTabs } from "@/components/admin/section-tabs";
import { AdminSidebar } from "@/components/admin/sidebar";
import { AdminTopBar } from "@/components/admin/top-bar";
import { requireStaff } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { getStaffAccess, ROLE_LABELS } from "@/lib/permissions";
import { getStaffLoginCoverage } from "@/lib/staff-login";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Server-side re-check: middleware already redirects non-admins, but every
  // admin surface enforces this independently.
  await requireStaff();
  const access = await getStaffAccess();
  if (!access) return null;
  const [employee, loginCoverage] = await Promise.all([
    prisma.employee.findUnique({ where: { userId: access.user.id }, select: { id: true, fullName: true } }),
    getStaffLoginCoverage(access.user.id),
  ]);
  const viewer = { role: access.role, permissions: access.permissions, isEmployee: Boolean(employee) };
  const user = {
    name: employee?.fullName ?? access.user.name ?? "Team member",
    email: access.user.email ?? "",
    image: access.user.image ?? null,
  };

  return (
    <div className="admin-shell min-h-screen bg-[hsl(40_26%_95%)] dark:bg-background print:min-h-0 print:bg-white">
      {/* Menus are hidden when printing, so invoices print on their own. */}
      <div className="print:hidden">
        <AdminSidebar viewer={viewer} roleLabel={ROLE_LABELS[access.role]} user={user} />
      </div>
      <div className="lg:pl-64 print:pl-0">
        <div className="print:hidden">
          <AdminMobileNav viewer={viewer} roleLabel={ROLE_LABELS[access.role]} />
          <AdminTopBar viewer={viewer} firstName={user.name.split(" ")[0]} />
        </div>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:px-10 lg:pb-12 lg:pt-6 print:max-w-none print:p-0">
          <div className="print:hidden">
            {!loginCoverage.active && (
              <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="min-w-[12rem] flex-1">
                  <span className="font-semibold">Login approval is off for your account.</span>{" "}
                  {loginCoverage.reason === "bot"
                    ? "The Telegram bot isn't set up, so staff logins are let in without a Telegram check."
                    : access.role === "BOSS"
                      ? "Connect your Telegram so every staff login sends you a photo, location and Approve / Reject buttons."
                      : "Neither you nor the Boss has Telegram connected, so your logins are let in without a check."}
                </p>
                {loginCoverage.reason === "no-telegram" && (
                  <Link
                    href="/account/settings"
                    className="shrink-0 rounded-full bg-amber-900 px-3.5 py-1.5 text-xs font-semibold text-amber-50 hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950"
                  >
                    Connect Telegram
                  </Link>
                )}
              </div>
            )}
            <AdminSectionTabs viewer={viewer} />
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

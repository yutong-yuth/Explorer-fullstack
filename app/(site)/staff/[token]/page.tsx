/* eslint-disable @next/next/no-img-element */
import { format } from "date-fns";
import { BadgeCheck, CircleSlash, Clock3, Mail, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { prisma } from "@/lib/db";
import { getStaffAccess } from "@/lib/permissions";
import { initials, staffNumber } from "@/lib/staff-card";
import { companyContact } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Staff verification",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const STATUS = {
  ACTIVE: {
    icon: BadgeCheck,
    title: "Verified Explorer staff",
    text: "This person currently works for Explorer.",
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 ring-emerald-500/20",
  },
  ON_LEAVE: {
    icon: Clock3,
    title: "Explorer staff — on leave",
    text: "This person works for Explorer but is currently on leave.",
    tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400 ring-amber-500/20",
  },
  LEFT: {
    icon: CircleSlash,
    title: "No longer with Explorer",
    text: "This card is no longer valid. This person does not currently work for Explorer.",
    tone: "bg-red-500/10 text-red-700 dark:text-red-400 ring-red-500/20",
  },
} as const;

export default async function StaffVerificationPage({ params }: { params: { token: string } }) {
  const token = params.token.slice(0, 64);
  const employee = /^[0-9a-f-]{36}$/i.test(token)
    ? await prisma.employee.findUnique({
        where: { cardToken: token },
        include: { user: { select: { image: true } } },
      })
    : null;
  const access = await getStaffAccess();

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary/40 px-4 pb-16 pt-28">
      <div className="w-full max-w-sm">
        {employee ? (
          <VerifiedCard
            employee={employee}
            adminHref={access?.permissions.employees.view ? `/admin/employees/${employee.id}/card` : null}
          />
        ) : (
          <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10 text-red-600">
              <ShieldAlert className="h-7 w-7" />
            </span>
            <h1 className="mt-4 font-display text-2xl">Card not recognised</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This staff card isn&apos;t valid. It may have been replaced or reported lost. If someone is showing you this card,
              please contact us before trusting it.
            </p>
            <ContactLine />
          </div>
        )}
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Checked {format(new Date(), "MMM d, yyyy 'at' HH:mm")}
        </p>
      </div>
    </div>
  );
}

function VerifiedCard({
  employee,
  adminHref,
}: {
  employee: {
    fullName: string;
    position: string;
    department: string;
    employeeNo: number;
    startDate: Date;
    status: keyof typeof STATUS;
    user: { image: string | null } | null;
  };
  adminHref: string | null;
}) {
  const status = STATUS[employee.status];
  const Icon = status.icon;
  const photo = employee.status === "LEFT" ? null : employee.user?.image;

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-xl shadow-black/5">
      <div className="h-24 bg-primary" />
      <div className="-mt-14 flex justify-center">
        <div className="h-28 w-28 overflow-hidden rounded-full border-[5px] border-card bg-sunset shadow-md">
          {photo ? (
            <img src={photo} alt={employee.fullName} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-3xl font-semibold text-white">
              {initials(employee.fullName)}
            </span>
          )}
        </div>
      </div>
      <div className="px-6 pb-7 pt-4 text-center">
        <h1 className="font-display text-2xl">{employee.fullName}</h1>
        <p className="mt-1 font-medium text-sunset">{employee.position}</p>
        <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">{employee.department}</p>

        <div className={`mt-6 flex items-start gap-3 rounded-2xl p-4 text-left ring-1 ${status.tone}`}>
          <Icon className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">{status.title}</p>
            <p className="mt-0.5 text-sm opacity-90">{status.text}</p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 text-left text-sm">
          <div className="rounded-xl bg-secondary/60 p-3">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Staff no.</dt>
            <dd className="mt-0.5 font-mono font-semibold">{staffNumber(employee.employeeNo)}</dd>
          </div>
          <div className="rounded-xl bg-secondary/60 p-3">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">With us since</dt>
            <dd className="mt-0.5 font-semibold">{format(employee.startDate, "MMM yyyy")}</dd>
          </div>
        </dl>

        {adminHref && (
          <Link
            href={adminHref}
            className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary-light"
          >
            Open in admin
          </Link>
        )}
        <ContactLine />
      </div>
    </div>
  );
}

function ContactLine() {
  return (
    <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
      <Mail className="h-3.5 w-3.5" /> Questions?{" "}
      <a href={`mailto:${companyContact.email}`} className="font-medium text-foreground hover:underline">
        {companyContact.email}
      </a>
    </p>
  );
}

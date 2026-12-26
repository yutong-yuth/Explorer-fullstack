import type { LeaveStatus } from "@prisma/client";
import Link from "next/link";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/db";
import { isoDay, localToday } from "@/lib/leave";
import { getStaffAccess } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { MyLeave, RequestLeaveForm, TeamLeave, type LeaveRow } from "./leave-client";

export const metadata = { title: "Time off" };

const RANK: Record<string, number> = { USER: 0, STAFF: 1, ADMIN: 2, MANAGER: 3, BOSS: 4 };
const FILTERS: { value: LeaveStatus | "ALL"; label: string }[] = [
  { value: "PENDING", label: "Waiting" },
  { value: "APPROVED", label: "Approved" },
  { value: "DECLINED", label: "Declined" },
  { value: "ALL", label: "All" },
];

export default async function LeavePage({ searchParams }: { searchParams?: { status?: string } }) {
  const access = await getStaffAccess();
  if (!access) redirect("/login");

  const me = await prisma.employee.findUnique({ where: { userId: access.user.id }, select: { id: true, fullName: true } });
  const canSeeTeam = access.permissions.leave.view;
  if (!me && !canSeeTeam) redirect("/admin?denied=1");

  const canReview = access.permissions.leave.edit;
  const canDelete = access.permissions.leave.delete;
  const isBoss = access.role === "BOSS";
  const filter = FILTERS.find((f) => f.value === searchParams?.status)?.value ?? "PENDING";
  const today = new Date(`${localToday()}T00:00:00.000Z`);

  const include = { employee: { select: { id: true, fullName: true, position: true, department: true, user: { select: { role: true } } } } } as const;

  const [mine, team, pendingCount, away] = await Promise.all([
    me ? prisma.leaveRequest.findMany({ where: { employeeId: me.id }, include, orderBy: { createdAt: "desc" }, take: 30 }) : [],
    canSeeTeam
      ? prisma.leaveRequest.findMany({
          where: filter === "ALL" ? {} : { status: filter },
          include,
          orderBy: filter === "PENDING" ? { startDate: "asc" } : { createdAt: "desc" },
          take: 100,
        })
      : [],
    canSeeTeam ? prisma.leaveRequest.count({ where: { status: "PENDING" } }) : 0,
    canSeeTeam
      ? prisma.leaveRequest.findMany({
          where: { status: "APPROVED", endDate: { gte: today }, startDate: { lte: new Date(today.getTime() + 14 * 86_400_000) } },
          include,
          orderBy: { startDate: "asc" },
        })
      : [],
  ]);

  function toRow(r: (typeof team)[number]): LeaveRow {
    const requesterRank = RANK[r.employee.user?.role ?? "USER"] ?? 0;
    const own = r.employeeId === me?.id;
    return {
      id: r.id,
      employeeName: r.employee.fullName,
      position: `${r.employee.position} · ${r.employee.department}`,
      type: r.type,
      startDate: isoDay(r.startDate),
      endDate: isoDay(r.endDate),
      returnDate: isoDay(r.returnDate),
      reason: r.reason,
      status: r.status,
      reviewerName: r.reviewerName,
      reviewNote: r.reviewNote,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      canReview: canReview && r.status === "PENDING" && (isBoss || (!own && requesterRank < RANK[access!.role])),
      reviewBlockedReason:
        canReview && r.status === "PENDING" && !isBoss && (own || requesterRank >= RANK[access!.role])
          ? own
            ? "Your own request goes to the Boss."
            : "Goes to the Boss (same or higher role than yours)."
          : null,
    };
  }

  const todayDay = localToday();
  const awayNow = away.filter((r) => isoDay(r.startDate) <= todayDay);
  const comingUp = away.filter((r) => isoDay(r.startDate) > todayDay);

  return (
    <div>
      <div>
        <h1 className="font-display text-3xl">Time off</h1>
        <p className="mt-1 text-muted-foreground">
          {canSeeTeam
            ? "Ask for days off, and approve or decline requests from your team."
            : "Ask your manager for days off and follow the answer here."}
        </p>
      </div>

      {canSeeTeam && (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className={cn("rounded-2xl p-5", pendingCount ? "bg-primary text-primary-foreground" : "border border-border bg-card")}>
            <p className={cn("text-sm", pendingCount ? "text-primary-foreground/80" : "text-muted-foreground")}>Waiting for an answer</p>
            <p className="mt-1 font-display text-2xl">{pendingCount}</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">Away today</p>
            <p className="mt-1 font-display text-2xl">{awayNow.length}</p>
            {awayNow.length > 0 && (
              <p className="mt-1 truncate text-sm text-muted-foreground">{awayNow.map((r) => r.employee.fullName).join(", ")}</p>
            )}
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">Starting in the next 2 weeks</p>
            <p className="mt-1 font-display text-2xl">{comingUp.length}</p>
            {comingUp.length > 0 && (
              <p className="mt-1 truncate text-sm text-muted-foreground">{comingUp.map((r) => r.employee.fullName).join(", ")}</p>
            )}
          </div>
        </div>
      )}

      <div className={cn("mt-8 grid gap-8", me && "lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]")}>
        {me && (
          <div className="space-y-8">
            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <h2 className="font-display text-xl">Request time off</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {access.role === "MANAGER" || access.role === "BOSS"
                  ? "Your request goes to the Boss."
                  : "Your manager will approve or decline it."}
              </p>
              <RequestLeaveForm today={todayDay} />
            </section>
            <section>
              <h2 className="font-display text-xl">My requests</h2>
              <MyLeave rows={mine.map(toRow)} />
            </section>
          </div>
        )}

        {canSeeTeam && (
          <section className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl">Team requests</h2>
              <nav className="inline-flex rounded-full border border-border bg-card p-1 text-sm" aria-label="Filter requests">
                {FILTERS.map((f) => (
                  <Link
                    key={f.value}
                    href={f.value === "PENDING" ? "/admin/leave" : `/admin/leave?status=${f.value}`}
                    className={cn(
                      "rounded-full px-3 py-1.5 font-medium transition",
                      filter === f.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {f.label}
                    {f.value === "PENDING" && pendingCount > 0 ? ` (${pendingCount})` : ""}
                  </Link>
                ))}
              </nav>
            </div>
            <TeamLeave rows={team.map(toRow)} canReview={canReview} canDelete={canDelete} filter={filter} />
          </section>
        )}
      </div>
    </div>
  );
}

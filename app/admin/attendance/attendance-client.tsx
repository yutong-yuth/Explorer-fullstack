"use client";

import {
  AlarmClock,
  CheckCircle2,
  Clock3,
  Loader2,
  LogIn,
  LogOut,
  Palmtree,
  Pencil,
  QrCode,
  TimerReset,
  UserX,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cancelLateNotice, correctAttendance, sendLateNotice, updateWorkSchedule } from "@/lib/actions/attendance";
import { LATE_NOTICE_MINUTES, WEEKDAYS, formatMinutes, type AttendanceKind, type WorkSchedule } from "@/lib/attendance";
import type { AttendanceRow } from "@/lib/queries-attendance";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Status chip
// ---------------------------------------------------------------------------

const KIND_STYLE: Record<AttendanceKind, string> = {
  "on-time": "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  late: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  absent: "bg-red-500/10 text-red-700 dark:text-red-300",
  "running-late": "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  "not-yet": "bg-secondary text-muted-foreground",
  leave: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  "day-off": "bg-secondary text-muted-foreground",
  untracked: "bg-secondary text-muted-foreground",
};

const KIND_ICON: Record<AttendanceKind, typeof CheckCircle2> = {
  "on-time": CheckCircle2,
  late: AlarmClock,
  absent: UserX,
  "running-late": TimerReset,
  "not-yet": Clock3,
  leave: Palmtree,
  "day-off": Clock3,
  untracked: Clock3,
};

export function StatusChip({
  kind,
  lateMinutes,
  warnedMinutes,
  className,
}: {
  kind: AttendanceKind;
  lateMinutes?: number;
  warnedMinutes?: number | null;
  className?: string;
}) {
  const Icon = KIND_ICON[kind];
  const label =
    kind === "on-time"
      ? "On time"
      : kind === "late"
        ? `Late ${formatMinutes(lateMinutes ?? 0)}`
        : kind === "absent"
          ? "Absent"
          : kind === "running-late"
            ? `Running late · ${warnedMinutes} min`
            : kind === "not-yet"
              ? "Not in yet"
              : kind === "leave"
                ? "On leave"
                : kind === "untracked"
                  ? "No record"
                  : "Day off";
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", KIND_STYLE[kind], className)}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// My attendance (employee)
// ---------------------------------------------------------------------------

export interface MyAttendanceData {
  today: string;
  isWorkDayToday: boolean;
  startTime: string;
  checkedIn: boolean;
  todayStatus: { kind: AttendanceKind; lateMinutes: number; checkIn: string | null; checkOut: string | null } | null;
  todayNotice: { minutes: number; reason: string | null; at: string | null } | null;
  days: { day: string; kind: AttendanceKind; lateMinutes: number; checkIn: string | null; checkOut: string | null; warnedMinutes: number | null }[];
}

function dayLabel(day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}

export function MyAttendance({ data }: { data: MyAttendanceData }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | "cancel" | null>(null);
  const [reason, setReason] = useState(data.todayNotice?.reason ?? "");
  const [changing, setChanging] = useState(false);

  async function warn(minutes: number) {
    setBusy(minutes);
    const result = await sendLateNotice({ minutes, reason });
    setBusy(null);
    if (!result.success) return toast.error(result.error);
    toast.success(`Your manager can see you'll be ${minutes} min late.`);
    setChanging(false);
    router.refresh();
  }

  async function cancel() {
    setBusy("cancel");
    const result = await cancelLateNotice();
    setBusy(null);
    if (!result.success) return toast.error(result.error);
    toast.success("Late notice cancelled.");
    router.refresh();
  }

  const status = data.todayStatus;
  const showWarnButtons = data.isWorkDayToday && !data.checkedIn && (!data.todayNotice || changing);

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[hsl(180_62%_14%)] px-5 py-4 text-white">
        <div>
          <p className="text-xs uppercase tracking-wider text-white/60">My attendance</p>
          <p className="font-display text-lg">{dayLabel(data.today, { weekday: "long", month: "long", day: "numeric" })}</p>
        </div>
        {status && <StatusChip kind={status.kind} lateMinutes={status.lateMinutes} warnedMinutes={data.todayNotice?.minutes} className="bg-white/95" />}
      </div>

      <div className="p-5">
        {data.checkedIn && status ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-secondary/60 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><LogIn className="h-3.5 w-3.5" /> Checked in</p>
              <p className="mt-0.5 font-display text-2xl">{status.checkIn}</p>
            </div>
            <div className="rounded-xl bg-secondary/60 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><LogOut className="h-3.5 w-3.5" /> Checked out</p>
              <p className="mt-0.5 font-display text-2xl">{status.checkOut ?? "—"}</p>
            </div>
          </div>
        ) : data.isWorkDayToday ? (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            Work starts at <b className="text-foreground">{data.startTime}</b>. Scan your staff card at the office to check in.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Today is not a work day. Enjoy your day off!</p>
        )}

        {data.todayNotice && !changing && !data.checkedIn && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
            <p className="text-sm">
              <TimerReset className="mr-1.5 inline h-4 w-4 text-sky-600" />
              You told your manager you&apos;ll be <b>{data.todayNotice.minutes} min</b> late
              {data.todayNotice.at ? <span className="text-muted-foreground"> · sent {data.todayNotice.at}</span> : null}
              {data.todayNotice.reason ? <span className="block pl-6 text-muted-foreground">“{data.todayNotice.reason}”</span> : null}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setChanging(true)}>Change</Button>
              <Button size="sm" variant="ghost" onClick={cancel} disabled={busy !== null}>
                {busy === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} Cancel
              </Button>
            </div>
          </div>
        )}

        {showWarnButtons && (
          <div className="mt-4 rounded-xl border border-dashed border-border p-4">
            <p className="font-medium">Running late?</p>
            <p className="text-sm text-muted-foreground">Let your Boss and Manager know before you arrive.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {LATE_NOTICE_MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => warn(m)}
                  disabled={busy !== null}
                  className={cn(
                    "flex flex-col items-center rounded-xl border-2 py-3 transition hover:border-sunset hover:bg-sunset/5 disabled:opacity-60",
                    data.todayNotice?.minutes === m ? "border-sunset bg-sunset/5" : "border-border"
                  )}
                >
                  {busy === m ? <Loader2 className="h-5 w-5 animate-spin" /> : <span className="font-display text-2xl leading-none">{m}</span>}
                  <span className="mt-1 text-xs text-muted-foreground">minutes</span>
                </button>
              ))}
            </div>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              placeholder="Reason (optional) — e.g. traffic, rain, appointment"
              className="mt-3"
            />
            {changing && (
              <button type="button" onClick={() => setChanging(false)} className="mt-2 text-xs text-muted-foreground hover:text-foreground">
                Keep my current notice
              </button>
            )}
          </div>
        )}

        {data.days.length > 1 && (
          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Last 2 weeks</p>
            <ul className="mt-2 divide-y divide-border">
              {data.days.slice(1).map((d) => (
                <li key={d.day} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="w-24 shrink-0 text-muted-foreground">{dayLabel(d.day)}</span>
                  <span className="flex-1 text-xs text-muted-foreground">{d.checkIn ? `${d.checkIn} – ${d.checkOut ?? "…"}` : ""}</span>
                  <StatusChip kind={d.kind} lateMinutes={d.lateMinutes} warnedMinutes={d.warnedMinutes} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Team board (Boss / Manager)
// ---------------------------------------------------------------------------

const FILTERS: { id: "all" | AttendanceKind | "missing"; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "late", label: "Late" },
  { id: "missing", label: "Absent" },
  { id: "running-late", label: "Running late" },
  { id: "on-time", label: "On time" },
  { id: "leave", label: "On leave" },
];

export function TeamBoard({ rows, day, canEdit }: { rows: AttendanceRow[]; day: string; canEdit: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [editing, setEditing] = useState<AttendanceRow | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, missing: 0 };
    for (const r of rows) {
      c[r.kind] = (c[r.kind] ?? 0) + 1;
      if (r.kind === "absent") c.missing += 1;
    }
    return c;
  }, [rows]);

  // Problems first: absent, late, running late, then everyone else by name.
  const ORDER: Record<AttendanceKind, number> = { absent: 0, late: 1, "running-late": 2, "not-yet": 3, "on-time": 4, leave: 5, "day-off": 6, untracked: 7 };
  const visible = rows
    .filter((r) => filter === "all" || (filter === "missing" ? r.kind === "absent" : r.kind === filter))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.lateMinutes - a.lateMinutes || a.name.localeCompare(b.name));

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter employees">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium transition",
              filter === f.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            {f.label}
            <span className={cn("ml-1.5 text-xs", filter === f.id ? "text-primary-foreground/80" : "text-muted-foreground")}>{counts[f.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">In</th>
              <th className="px-4 py-3">Out</th>
              <th className="px-4 py-3">Late warning</th>
              <th className="px-4 py-3">This month</th>
              {canEdit && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((r) => (
              <tr key={r.employeeId} className={cn(r.kind === "absent" && "bg-red-500/[0.03]")}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} image={r.image} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.position}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StatusChip kind={r.kind} lateMinutes={r.lateMinutes} warnedMinutes={r.warnedMinutes} />
                  {r.note && (
                    <p className="mt-1 max-w-[14rem] truncate text-xs text-muted-foreground" title={`${r.note} — ${r.editedByName ?? ""}`}>
                      ✎ {r.note}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 font-medium tabular-nums">{r.checkIn ?? <span className="text-muted-foreground">—</span>}</td>
                <td className="px-4 py-3 tabular-nums">{r.checkOut ?? <span className="text-muted-foreground">—</span>}</td>
                <td className="px-4 py-3">
                  <WarningCell row={r} />
                </td>
                <td className="px-4 py-3 text-xs">
                  {r.month.late === 0 && r.month.absent === 0 ? (
                    <span className="text-emerald-700 dark:text-emerald-300">No issues</span>
                  ) : (
                    <span className="text-muted-foreground">
                      {r.month.late > 0 && (
                        <span className="text-amber-700 dark:text-amber-300">
                          {r.month.late} late ({formatMinutes(r.month.lateMinutes)})
                        </span>
                      )}
                      {r.month.late > 0 && r.month.absent > 0 && " · "}
                      {r.month.absent > 0 && <span className="text-red-700 dark:text-red-300">{r.month.absent} absent</span>}
                    </span>
                  )}
                </td>
                {canEdit && (
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(r)} aria-label={`Correct times for ${r.name}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">Nobody here.</p>}
      </div>

      {canEdit && <CorrectionDialog row={editing} day={day} onClose={() => setEditing(null)} />}
    </div>
  );
}

function WarningCell({ row }: { row: AttendanceRow }) {
  if (row.warnedMinutes === null) {
    return row.kind === "late" || row.kind === "absent" ? (
      <span className="text-xs text-muted-foreground">No warning</span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );
  }
  return (
    <div className="text-xs" title={row.warnedReason ?? undefined}>
      <p className="font-medium">
        {row.warnedMinutes} min{row.warnedAt ? <span className="font-normal text-muted-foreground"> · sent {row.warnedAt}</span> : null}
      </p>
      {row.kind === "late" &&
        (row.keptWarning ? (
          <p className="text-emerald-700 dark:text-emerald-300">Arrived within it</p>
        ) : (
          <p className="text-red-700 dark:text-red-300">Later than warned</p>
        ))}
      {row.warnedReason && <p className="max-w-[12rem] truncate text-muted-foreground">“{row.warnedReason}”</p>}
    </div>
  );
}

function Avatar({ name, image }: { name: string; image: string | null }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{initials}</span>
  );
}

function CorrectionDialog({ row, day, onClose }: { row: AttendanceRow | null; day: string; onClose: () => void }) {
  const router = useRouter();
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [openFor, setOpenFor] = useState<string | null>(null);

  if (row && openFor !== row.employeeId) {
    setOpenFor(row.employeeId);
    setCheckIn(row.checkIn ?? "");
    setCheckOut(row.checkOut ?? "");
    setNote("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!row) return;
    setBusy(true);
    const result = await correctAttendance({ employeeId: row.employeeId, day, checkIn, checkOut, note });
    setBusy(false);
    if (!result.success) return toast.error(result.error);
    toast.success(`Times saved for ${row.name}.`);
    setOpenFor(null);
    onClose();
    router.refresh();
  }

  return (
    <Dialog
      open={Boolean(row)}
      onOpenChange={(open) => {
        if (!open) {
          setOpenFor(null);
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct times · {row?.name}</DialogTitle>
          <DialogDescription>{dayLabel(day, { weekday: "long", month: "long", day: "numeric" })} — for a forgotten card or a scanner problem.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="fix-in">Check in</Label>
              <Input id="fix-in" type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="fix-out">Check out</Label>
              <Input id="fix-out" type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <div>
            <Label htmlFor="fix-note">Note (required)</Label>
            <Input
              id="fix-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              placeholder="e.g. Forgot staff card, arrived 08:10"
              className="mt-1.5"
              required
            />
            <p className="mt-1.5 text-xs text-muted-foreground">Leave both times empty to remove the check-in. The note and your name are shown on the board.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Work hours (Boss / Manager)
// ---------------------------------------------------------------------------

export function WorkScheduleForm({ schedule }: { schedule: WorkSchedule }) {
  const router = useRouter();
  const [startTime, setStartTime] = useState(schedule.startTime);
  const [endTime, setEndTime] = useState(schedule.endTime);
  const [days, setDays] = useState<number[]>(schedule.workDays);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const result = await updateWorkSchedule({ startTime, endTime, workDays: days });
    setBusy(false);
    if (!result.success) return toast.error(result.error);
    toast.success("Work hours saved.");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <div>
          <Label htmlFor="work-start">Work starts</Label>
          <Input id="work-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="mt-1.5" required />
        </div>
        <div>
          <Label htmlFor="work-end">Work ends</Label>
          <Input id="work-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="mt-1.5" required />
        </div>
      </div>
      <div>
        <p className="text-sm font-medium">Work days</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {WEEKDAYS.map((d) => {
            const on = days.includes(d.value);
            return (
              <button
                key={d.value}
                type="button"
                aria-pressed={on}
                onClick={() => setDays((cur) => (on ? cur.filter((x) => x !== d.value) : [...cur, d.value]))}
                className={cn(
                  "h-10 w-12 rounded-lg border text-sm font-medium transition",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/50"
                )}
              >
                {d.short}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Anyone who checks in after the start time is marked late. Employees can warn ahead with “Running late: 5, 15 or 30 min”.
      </p>
      <Button type="submit" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save work hours
      </Button>
    </form>
  );
}

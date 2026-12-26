"use client";

import type { LeaveStatus, LeaveType } from "@prisma/client";
import { CalendarDays, CalendarCheck2, Check, Loader2, Trash2, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cancelLeave, deleteLeave, requestLeave, reviewLeave } from "@/lib/actions/leave";
import { LEAVE_STATUS_LABEL, LEAVE_TYPES, LEAVE_TYPE_LABEL, formatDay, nextWorkingDay, workingDays } from "@/lib/leave";
import { cn } from "@/lib/utils";

export interface LeaveRow {
  id: string;
  employeeName: string;
  position: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  returnDate: string;
  reason: string;
  status: LeaveStatus;
  reviewerName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  canReview: boolean;
  reviewBlockedReason: string | null;
}

const STATUS_VARIANT: Record<LeaveStatus, "warning" | "success" | "destructive" | "outline"> = {
  PENDING: "warning",
  APPROVED: "success",
  DECLINED: "destructive",
  CANCELLED: "outline",
};

function StatusBadge({ status }: { status: LeaveStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{LEAVE_STATUS_LABEL[status]}</Badge>;
}

function sentAgo(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function Duration({ row }: { row: LeaveRow }) {
  const days = workingDays(row.startDate, row.endDate);
  const single = row.startDate === row.endDate;
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-[1fr_auto]">
      <p className="flex items-start gap-2">
        <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <span>
          {single ? formatDay(row.startDate) : `${formatDay(row.startDate)} – ${formatDay(row.endDate)}`}
          <span className="text-muted-foreground"> · {days} working day{days === 1 ? "" : "s"}</span>
        </span>
      </p>
      <p className="flex items-start gap-2">
        <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <span>
          Back <strong className="font-medium">{formatDay(row.returnDate)}</strong>
        </span>
      </p>
    </div>
  );
}

function Answer({ row }: { row: LeaveRow }) {
  if (!row.reviewedAt) return null;
  return (
    <div
      className={cn(
        "rounded-lg px-3 py-2 text-sm",
        row.status === "APPROVED" ? "bg-emerald-500/10" : "bg-destructive/10"
      )}
    >
      <span className="font-medium">
        {row.status === "APPROVED" ? "Approved" : "Declined"} by {row.reviewerName ?? "manager"}
      </span>
      <span className="text-muted-foreground"> · {sentAgo(row.reviewedAt)}</span>
      {row.reviewNote && <p className="mt-1 whitespace-pre-line">“{row.reviewNote}”</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Request form
// ---------------------------------------------------------------------------

export function RequestLeaveForm({ today }: { today: string }) {
  const router = useRouter();
  const [type, setType] = useState<LeaveType>("ANNUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [returnTouched, setReturnTouched] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const pastAllowed = type === "SICK" || type === "EMERGENCY";
  const days = startDate && endDate ? workingDays(startDate, endDate) : 0;

  function changeStart(value: string) {
    setStartDate(value);
    const end = !endDate || endDate < value ? value : endDate;
    setEndDate(end);
    if (!returnTouched && end) setReturnDate(nextWorkingDay(end));
  }

  function changeEnd(value: string) {
    setEndDate(value);
    if (!returnTouched && value) setReturnDate(nextWorkingDay(value));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!startDate || !endDate || !returnDate) return setError("Please fill in all three dates.");
    if (endDate < startDate) return setError("The last day off can't be before the first day.");
    if (returnDate <= endDate) return setError("The day you come back must be after your last day off.");
    if (reason.trim().length < 5) return setError("Please say why you need the time off.");

    setSending(true);
    const result = await requestLeave({ type, startDate, endDate, returnDate, reason });
    setSending(false);
    if (!result.success) return setError(result.error);

    toast.success("Request sent. You'll see the answer here.");
    setStartDate("");
    setEndDate("");
    setReturnDate("");
    setReturnTouched(false);
    setReason("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
      <fieldset>
        <legend className="text-sm font-medium">Type of leave</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LEAVE_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              title={t.hint}
              aria-pressed={type === t.value}
              onClick={() => setType(t.value)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition",
                type === t.value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{LEAVE_TYPES.find((t) => t.value === type)?.hint}</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="leave-start">First day off</Label>
          <Input id="leave-start" type="date" min={pastAllowed ? undefined : today} value={startDate} onChange={(e) => changeStart(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="leave-end">Last day off</Label>
          <Input id="leave-end" type="date" min={startDate || (pastAllowed ? undefined : today)} value={endDate} onChange={(e) => changeEnd(e.target.value)} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="leave-return">Back at work on</Label>
        <Input
          id="leave-return"
          type="date"
          min={endDate || undefined}
          value={returnDate}
          onChange={(e) => {
            setReturnTouched(true);
            setReturnDate(e.target.value);
          }}
        />
        <p className="text-xs text-muted-foreground">Filled in as the next weekday. Change it if you come back later.</p>
      </div>

      {days > 0 && (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm">
          <strong className="font-medium">{days} working day{days === 1 ? "" : "s"}</strong> off
          {returnDate && <> · back {formatDay(returnDate)}</>}
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="leave-reason">Reason</Label>
        <Textarea
          id="leave-reason"
          value={reason}
          maxLength={1000}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. My sister's wedding in Battambang. Dara will cover my bookings."
        />
        <p className="text-right text-xs text-muted-foreground">{reason.length}/1000</p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={sending}>
        {sending && <Loader2 className="h-4 w-4 animate-spin" />}
        Send request
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// My requests
// ---------------------------------------------------------------------------

export function MyLeave({ rows }: { rows: LeaveRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function cancel(row: LeaveRow) {
    if (!window.confirm("Cancel this request?")) return;
    setBusy(row.id);
    const result = await cancelLeave(row.id);
    setBusy(null);
    if (!result.success) return toast.error(result.error);
    toast.success("Request cancelled");
    router.refresh();
  }

  if (rows.length === 0) {
    return <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No requests yet.</p>;
  }

  return (
    <ul className="mt-3 space-y-3">
      {rows.map((row) => (
        <li key={row.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{LEAVE_TYPE_LABEL[row.type]}</p>
            <StatusBadge status={row.status} />
          </div>
          <Duration row={row} />
          <p className="whitespace-pre-line text-sm text-muted-foreground">{row.reason}</p>
          <Answer row={row} />
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Sent {sentAgo(row.createdAt)}</span>
            {row.status === "PENDING" && (
              <Button size="sm" variant="ghost" onClick={() => cancel(row)} disabled={busy === row.id}>
                {busy === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                Cancel request
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Team requests (managers)
// ---------------------------------------------------------------------------

export function TeamLeave({
  rows,
  canReview,
  canDelete,
  filter,
}: {
  rows: LeaveRow[];
  canReview: boolean;
  canDelete: boolean;
  filter: string;
}) {
  const router = useRouter();
  const [reviewing, setReviewing] = useState<{ row: LeaveRow; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function open(row: LeaveRow, approve: boolean) {
    setNote("");
    setReviewing({ row, approve });
  }

  async function confirmReview() {
    if (!reviewing) return;
    setBusy(reviewing.row.id);
    const result = await reviewLeave(reviewing.row.id, reviewing.approve, note);
    setBusy(null);
    if (!result.success) return toast.error(result.error);
    toast.success(`${reviewing.row.employeeName}'s request ${reviewing.approve ? "approved" : "declined"}`);
    setReviewing(null);
    router.refresh();
  }

  async function remove(row: LeaveRow) {
    if (!window.confirm(`Delete ${row.employeeName}'s request? The Boss can restore it from the recycle bin.`)) return;
    setBusy(row.id);
    const result = await deleteLeave(row.id);
    setBusy(null);
    if (!result.success) return toast.error(result.error);
    toast.success("Request deleted");
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <p className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        {filter === "PENDING" ? "Nothing waiting. All requests have been answered." : "No requests here."}
      </p>
    );
  }

  return (
    <>
      <ul className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{row.employeeName}</p>
                <p className="text-sm text-muted-foreground">{row.position}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{LEAVE_TYPE_LABEL[row.type]}</Badge>
                <StatusBadge status={row.status} />
              </div>
            </div>
            <Duration row={row} />
            <blockquote className="whitespace-pre-line border-l-2 border-border pl-3 text-sm">{row.reason}</blockquote>
            <Answer row={row} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Sent {sentAgo(row.createdAt)}</span>
              <div className="flex flex-wrap items-center gap-2">
                {row.reviewBlockedReason && <span className="text-xs text-muted-foreground">{row.reviewBlockedReason}</span>}
                {canReview && row.canReview && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => open(row, false)} disabled={busy === row.id}>
                      <X className="h-4 w-4" />
                      Decline
                    </Button>
                    <Button size="sm" onClick={() => open(row, true)} disabled={busy === row.id}>
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                  </>
                )}
                {canDelete && (
                  <Button size="sm" variant="ghost" aria-label="Delete request" onClick={() => remove(row)} disabled={busy === row.id}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={!!reviewing} onOpenChange={(value) => !value && setReviewing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewing?.approve ? "Approve" : "Decline"} {reviewing?.row.employeeName}&apos;s time off
            </DialogTitle>
          </DialogHeader>
          {reviewing && (
            <div className="space-y-4">
              <div className="rounded-lg bg-secondary p-3">
                <p className="mb-2 text-sm font-medium">{LEAVE_TYPE_LABEL[reviewing.row.type]}</p>
                <Duration row={reviewing.row} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="review-note">
                  Note to {reviewing.row.employeeName.split(" ")[0]} {reviewing.approve ? "(optional)" : "(required)"}
                </Label>
                <Textarea
                  id="review-note"
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={reviewing.approve ? "e.g. Enjoy! Please hand over your bookings to Dara." : "e.g. We're fully booked that week. Could you move it to the week after?"}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewing(null)}>
              Back
            </Button>
            <Button
              variant={reviewing?.approve ? "default" : "sunset"}
              onClick={confirmReview}
              disabled={!!busy || (!reviewing?.approve && !note.trim())}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {reviewing?.approve ? "Approve" : "Decline"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

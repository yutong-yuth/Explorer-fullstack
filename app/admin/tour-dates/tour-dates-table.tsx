"use client";

import type { Tour, TourDate } from "@prisma/client";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { CalendarClock, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTourDate, deleteTourDate, disableTourDate, rescheduleTourDate } from "@/lib/actions/admin";
import { cn, formatCurrency } from "@/lib/utils";

type Row = TourDate & { tour: Tour };
type TourOption = { id: string; title: string; price: number };

const emptyForm = { tourId: "", startDate: "", endDate: "", availableSlots: 15, discountPercent: "", discountEndsOn: "" };

function calculateSpecialPrice(originalPrice: number, discountPercent: string) {
  const percent = Number(discountPercent);
  if (!discountPercent || !Number.isFinite(percent) || percent <= 0 || percent >= 100) return null;
  return Math.round(originalPrice * (1 - percent / 100));
}

/** "yyyy-MM-dd" -> the end of that day in the admin's own time zone, as ISO. Empty -> null (until departure). */
function endOfDayIso(day: string) {
  if (!day) return null;
  return new Date(`${day}T23:59:59.999`).toISOString();
}

const DISCOUNT_LENGTHS = [3, 7, 10, 14, 30];
const DEFAULT_DISCOUNT_DAYS = 7;
const MAX_DISCOUNT_DAYS = 365;

/**
 * Last day ("yyyy-MM-dd") of a discount that runs for `days` days starting today:
 * 1 day = ends tonight, 10 days = today plus the next 9. Never later than the departure day.
 */
function discountEndDay(days: number, departureStart: string) {
  const day = format(addDays(new Date(), Math.max(1, days) - 1), "yyyy-MM-dd");
  // Only cap at an upcoming departure; a departure in the past can't carry a discount at all.
  return departureStart && !departureHasStarted(departureStart) && day > departureStart ? departureStart : day;
}

function todayDay() {
  return format(new Date(), "yyyy-MM-dd");
}

/** True when the departure ("yyyy-MM-dd") is before today, so it can no longer be discounted. */
function departureHasStarted(departureStart: string) {
  return Boolean(departureStart) && departureStart < todayDay();
}

const STARTED_DEPARTURE_MESSAGE =
  "This departure has already started, so it can't have a discount. Change the start date to an upcoming day, or clear the discount.";

/** How many days (counting today) a discount ending on `day` still runs. */
function discountDaysFor(day: string) {
  return differenceInCalendarDays(new Date(`${day}T00:00:00`), new Date()) + 1;
}

/** Required time limit for a departure's discount. When it runs out, the discount is removed automatically. */
function DiscountEndField({
  id,
  value,
  onChange,
  departureStart,
  regularPrice,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  departureStart: string;
  regularPrice: string | null;
}) {
  const started = departureHasStarted(departureStart);
  // An end date that has already passed counts as "not set".
  const days = value && !started && discountDaysFor(value) >= 1 ? discountDaysFor(value) : null;
  const effectiveValue = days ? value : "";
  const endsAfterDeparture = Boolean(effectiveValue && departureStart && effectiveValue > departureStart);
  const cappedAtDeparture = Boolean(effectiveValue && departureStart && effectiveValue === departureStart);

  if (started) {
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <CalendarClock className="h-4 w-4 text-amber-600" /> Discount time limit
        </p>
        <p className="mt-1.5 text-xs text-amber-800 dark:text-amber-200">
          This departure started on {format(new Date(`${departureStart}T00:00:00`), "MMM d, yyyy")}. A discount can only go on an
          upcoming departure: change the start date above to a future day, or clear the discount %.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("rounded-xl border p-3", effectiveValue ? "border-border bg-secondary/40" : "border-destructive/40 bg-destructive/5")}>
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <CalendarClock className="h-4 w-4 text-sunset" /> Discount time limit <span className="text-destructive">*</span>
      </Label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="number"
            min={1}
            max={MAX_DISCOUNT_DAYS}
            inputMode="numeric"
            value={days ?? ""}
            onChange={(e) => {
              const next = Math.min(MAX_DISCOUNT_DAYS, Math.floor(Number(e.target.value)));
              onChange(Number.isFinite(next) && next >= 1 ? discountEndDay(next, departureStart) : "");
            }}
            className="h-9 w-20"
            placeholder="10"
            aria-describedby={`${id}-help`}
          />
          <span className="text-sm text-muted-foreground">days</span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick lengths">
          {DISCOUNT_LENGTHS.map((length) => {
            const day = discountEndDay(length, departureStart);
            return (
              <button
                key={length}
                type="button"
                onClick={() => onChange(day)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  effectiveValue === day && days === length
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background hover:border-foreground/40"
                )}
              >
                {length}d
              </button>
            );
          })}
        </div>
      </div>
      <p id={`${id}-help`} className={cn("mt-2 text-xs", effectiveValue ? "text-muted-foreground" : "font-medium text-destructive")}>
        {effectiveValue
          ? `${days === 1 ? "Ends tonight" : `Runs ${days} days`}, until ${format(new Date(`${effectiveValue}T00:00:00`), "EEE, MMM d, yyyy")} at 11:59 PM${
              cappedAtDeparture ? " (the departure day)" : ""
            }. Then the discount and its homepage card are removed automatically${regularPrice ? `, and the price goes back to ${regularPrice}` : ""}.`
          : "Every discount needs a time limit. Enter how many days it should last."}
      </p>
      {endsAfterDeparture && (
        <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
          The departure now starts earlier, on {format(new Date(`${departureStart}T00:00:00`), "MMM d")}. Pick the time limit again so the discount ends by then.
        </p>
      )}
    </div>
  );
}

/** "ends Dec 25 · 10 days left", or a warning for older discounts saved without a time limit. */
function DiscountTimeLeft({ endsAt }: { endsAt: Date | null }) {
  if (!endsAt) {
    return <span className="font-medium text-amber-700 dark:text-amber-300">No end date: edit to set a time limit</span>;
  }
  const left = differenceInCalendarDays(endsAt, new Date());
  return (
    <span>
      {left <= 0 ? "ends today" : left === 1 ? "ends tomorrow" : `ends in ${left} days`} ({format(endsAt, "MMM d")})
    </span>
  );
}

function getInitialDiscount(originalPrice: number, specialPrice: number | null) {
  if (!specialPrice || specialPrice >= originalPrice) return "";
  return String(Math.round(((originalPrice - specialPrice) / originalPrice) * 100));
}

export function TourDatesTable({ tourDates, tours }: { tourDates: Row[]; tours: TourOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyForm, tourId: tours[0]?.id ?? "" });
  const [loading, setLoading] = useState(false);
  const [editingDate, setEditingDate] = useState<Row | null>(null);
  const [dateForm, setDateForm] = useState({ startDate: "", endDate: "", discountPercent: "", discountEndsOn: "" });
  const [rescheduling, setRescheduling] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const selectedTour = tours.find((tour) => tour.id === form.tourId);
    const specialPrice = selectedTour
      ? calculateSpecialPrice(selectedTour.price, form.discountPercent)
      : null;
    if (specialPrice && departureHasStarted(form.startDate)) {
      setLoading(false);
      toast.error(STARTED_DEPARTURE_MESSAGE);
      return;
    }
    if (specialPrice && (!form.discountEndsOn || form.discountEndsOn < todayDay())) {
      setLoading(false);
      toast.error("Set how many days the discount lasts.");
      return;
    }
    const result = await createTourDate({
      tourId: form.tourId,
      startDate: form.startDate,
      endDate: form.endDate,
      availableSlots: Number(form.availableSlots),
      specialPrice: specialPrice ?? undefined,
      discountEndsAt: specialPrice ? endOfDayIso(form.discountEndsOn) : null,
    });
    setLoading(false);
    if (result.success) {
      toast.success("Tour date created");
      setOpen(false);
      setForm((current) => ({ ...emptyForm, tourId: current.tourId }));
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  async function toggleDisable(id: string, current: boolean) {
    const result = await disableTourDate(id, !current);
    if (result.success) {
      toast.success(!current ? "Date disabled" : "Date enabled");
      router.refresh();
    } else {
      toast.error(result.error ?? "Unable to update tour date");
    }
  }

  function openReschedule(tourDate: Row) {
    setEditingDate(tourDate);
    setDateForm({
      startDate: format(tourDate.startDate, "yyyy-MM-dd"),
      endDate: format(tourDate.endDate, "yyyy-MM-dd"),
      discountPercent: getInitialDiscount(tourDate.tour.price, tourDate.specialPrice),
      discountEndsOn: tourDate.discountEndsAt ? format(tourDate.discountEndsAt, "yyyy-MM-dd") : "",
    });
  }


  async function handleReschedule(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingDate) return;

    setRescheduling(true);
    const specialPrice = calculateSpecialPrice(editingDate.tour.price, dateForm.discountPercent);
    if (specialPrice && departureHasStarted(dateForm.startDate)) {
      setRescheduling(false);
      toast.error(STARTED_DEPARTURE_MESSAGE);
      return;
    }
    if (specialPrice && (!dateForm.discountEndsOn || dateForm.discountEndsOn < todayDay())) {
      setRescheduling(false);
      toast.error("Set how many days the discount lasts.");
      return;
    }
    const result = await rescheduleTourDate(editingDate.id, {
      startDate: dateForm.startDate,
      endDate: dateForm.endDate,
      specialPrice,
      discountEndsAt: specialPrice ? endOfDayIso(dateForm.discountEndsOn) : null,
    });
    setRescheduling(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to reschedule this tour");
      return;
    }

    toast.success("Tour dates updated");
    setEditingDate(null);
    router.refresh();
  }

  const selectedTour = tours.find((tour) => tour.id === form.tourId);
  const calculatedSpecialPrice = selectedTour
    ? calculateSpecialPrice(selectedTour.price, form.discountPercent)
    : null;

  return (
    <div className="mt-6">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Add tour date
        </Button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Tour</th>
              <th className="px-5 py-3">Dates</th>
              <th className="px-5 py-3">Slots</th>
              <th className="px-5 py-3">Price</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {tourDates.map((td) => (
              <tr key={td.id} className={cn(td.specialPrice && "bg-sunset/[0.04] shadow-[inset_3px_0_0_hsl(var(--sunset))]")}>
                <td className="px-5 py-4 font-medium">
                  {td.tour.title}
                  {td.specialPrice && (
                    <span className="ml-2 inline-flex items-center rounded-full bg-sunset/10 px-2 py-0.5 align-middle text-[11px] font-semibold text-sunset">
                      Discounted
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">
                  {format(td.startDate, "MMM d, yyyy")} – {format(td.endDate, "MMM d, yyyy")}
                </td>
                <td className="px-5 py-4 text-muted-foreground">
                  {td.bookedSlots} / {td.availableSlots}
                </td>
                <td className="px-5 py-4">
                  <span className={td.specialPrice ? "font-semibold text-sunset" : undefined}>
                    {formatCurrency(td.specialPrice ?? td.tour.price)}
                  </span>
                  {td.specialPrice && (
                    <>
                      <span className="ml-1.5 text-xs text-muted-foreground line-through">{formatCurrency(td.tour.price)}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        −{getInitialDiscount(td.tour.price, td.specialPrice)}% · <DiscountTimeLeft endsAt={td.discountEndsAt} />
                      </span>
                    </>
                  )}
                </td>
                <td className="px-5 py-4">
                  <button onClick={() => toggleDisable(td.id, td.isDisabled)}>
                    <Badge variant={td.isDisabled ? "outline" : "success"} className="cursor-pointer">
                      {td.isDisabled ? "Disabled" : "Active"}
                    </Badge>
                  </button>
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex items-center justify-end gap-3">
                    <Button type="button" size="sm" variant="outline" onClick={() => openReschedule(td)}>
                      Edit date &amp; price
                    </Button>
                    <Link href={`/admin/tours/${td.tourId}/edit`} className="font-medium text-primary hover:underline">
                      Edit tour
                    </Link>
                    <ConfirmButton
                      label="Delete"
                      title="Delete this tour date?"
                      description="Existing bookings for this date will keep their record, but no new bookings can be made."
                      action={() => deleteTourDate(td.id)}
                      onDone={() => router.refresh()}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tourDates.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No tour dates yet.</p>}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add tour date</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Tour</Label>
              <select value={form.tourId} onChange={(e) => setForm({ ...form, tourId: e.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                {tours.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Start date</Label>
                <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="mt-1.5" required />
              </div>
              <div>
                <Label>End date</Label>
                <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="mt-1.5" required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Available slots</Label>
                <Input type="number" min={1} value={form.availableSlots} onChange={(e) => setForm({ ...form, availableSlots: Number(e.target.value) })} className="mt-1.5" required />
              </div>
              <div>
                <Label>Discount (%)</Label>
                <Input
                  type="number"
                  min={1}
                  max={99}
                  value={form.discountPercent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      discountPercent: e.target.value,
                      discountEndsOn: form.discountEndsOn || discountEndDay(DEFAULT_DISCOUNT_DAYS, form.startDate),
                    })
                  }
                  className="mt-1.5"
                  placeholder="e.g. 20"
                />
                {calculatedSpecialPrice !== null && selectedTour && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {formatCurrency(selectedTour.price)} -&gt; {formatCurrency(calculatedSpecialPrice)}
                  </p>
                )}
              </div>
            </div>
            {calculatedSpecialPrice !== null && (
              <DiscountEndField
                id="new-discount-ends"
                value={form.discountEndsOn}
                onChange={(discountEndsOn) => setForm((current) => ({ ...current, discountEndsOn }))}
                departureStart={form.startDate}
                regularPrice={selectedTour ? formatCurrency(selectedTour.price) : null}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingDate)} onOpenChange={(value) => !value && !rescheduling && setEditingDate(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit date &amp; price · {editingDate?.tour.title}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReschedule} className="space-y-4">
            {editingDate && editingDate.bookedSlots > 0 && (
              <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
                This departure has {editingDate.bookedSlots} booked slot(s). Changing the dates will also change the dates shown for those bookings.
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              Existing bookings and guide assignments will remain attached to this departure.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="reschedule-start">Start date</Label>
                <Input
                  id="reschedule-start"
                  type="date"
                  value={dateForm.startDate}
                  onChange={(e) => setDateForm((current) => ({ ...current, startDate: e.target.value }))}
                  className="mt-1.5"
                  required
                />
              </div>
              <div>
                <Label htmlFor="reschedule-end">End date</Label>
                <Input
                  id="reschedule-end"
                  type="date"
                  min={dateForm.startDate || undefined}
                  value={dateForm.endDate}
                  onChange={(e) => setDateForm((current) => ({ ...current, endDate: e.target.value }))}
                  className="mt-1.5"
                  required
                />
              </div>
            </div>
            {editingDate && (
              <div>
                <Label htmlFor="reschedule-discount">Discount (%)</Label>
                <Input
                  id="reschedule-discount"
                  type="number"
                  min={1}
                  max={99}
                  value={dateForm.discountPercent}
                  onChange={(e) =>
                    setDateForm((current) => ({
                      ...current,
                      discountPercent: e.target.value,
                      discountEndsOn: current.discountEndsOn || discountEndDay(DEFAULT_DISCOUNT_DAYS, current.startDate),
                    }))
                  }
                  className="mt-1.5"
                  placeholder="Leave empty for no discount"
                />
                {dateForm.discountPercent && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {formatCurrency(editingDate.tour.price)} -&gt;{" "}
                    {formatCurrency(calculateSpecialPrice(editingDate.tour.price, dateForm.discountPercent) ?? editingDate.tour.price)}
                  </p>
                )}
              </div>
            )}
            {editingDate && calculateSpecialPrice(editingDate.tour.price, dateForm.discountPercent) !== null && (
              <DiscountEndField
                id="reschedule-discount-ends"
                value={dateForm.discountEndsOn}
                onChange={(discountEndsOn) => setDateForm((current) => ({ ...current, discountEndsOn }))}
                departureStart={dateForm.startDate}
                regularPrice={formatCurrency(editingDate.tour.price)}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditingDate(null)} disabled={rescheduling}>
                Cancel
              </Button>
              <Button type="submit" disabled={rescheduling}>
                {rescheduling && <Loader2 className="h-4 w-4 animate-spin" />}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

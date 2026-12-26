"use client";

import { CalendarDays, Check } from "lucide-react";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { useLanguage } from "@/lib/language";
import { cn, formatCurrency } from "@/lib/utils";

export interface TourDateOption {
  id: string;
  startDate: string;
  endDate: string;
  availableSlots: number;
  bookedSlots: number;
  specialPrice: number | null;
}

/* ------------------------------------------------------- shared booking state */

type TourBooking = {
  selectedDateId: string;
  setSelectedDateId: (id: string) => void;
  travelers: number;
  setTravelers: (count: number) => void;
  /** The booking sheet on phones and tablets. */
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
};

const TourBookingContext = createContext<TourBooking | null>(null);

export function TourDateSelectionProvider({ initialDateId, children }: { initialDateId: string; children: ReactNode }) {
  const [selectedDateId, setSelectedDateId] = useState(initialDateId);
  const [travelers, setTravelers] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <TourBookingContext.Provider value={{ selectedDateId, setSelectedDateId, travelers, setTravelers, sheetOpen, setSheetOpen }}>
      {children}
    </TourBookingContext.Provider>
  );
}

export function useTourDateSelection() {
  const value = useContext(TourBookingContext);
  if (!value) throw new Error("Tour booking state must be used within TourDateSelectionProvider.");
  return value;
}

/* ------------------------------------------------------------------ helpers */

export const seatsLeft = (date: TourDateOption) => Math.max(date.availableSlots - date.bookedSlots, 0);
export const LOW_SEATS = 5;

/** Formatters in the visitor's language. Dates are stored at midnight UTC, so they're shown in UTC. */
export function useDateFormat() {
  const { locale } = useLanguage();
  return useMemo(() => {
    const tag = locale === "km" ? "km-KH" : "en-US";
    const make = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...options });
    const weekday = make({ weekday: "short" });
    const dayMonth = make({ day: "numeric", month: "short" });
    const full = make({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const month = make({ month: "long", year: "numeric" });
    const monthShort = make({ month: "short" });
    return {
      weekday: (iso: string) => weekday.format(new Date(iso)),
      dayMonth: (iso: string) => dayMonth.format(new Date(iso)),
      full: (iso: string) => full.format(new Date(iso)),
      month: (iso: string) => month.format(new Date(iso)),
      monthShort: (iso: string) => monthShort.format(new Date(iso)),
      day: (iso: string) => new Date(iso).getUTCDate(),
    };
  }, [locale]);
}

export function SeatsBadge({ date, className }: { date: TourDateOption; className?: string }) {
  const { t } = useLanguage();
  const left = seatsLeft(date);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold",
        left === 0
          ? "bg-secondary text-muted-foreground"
          : left <= LOW_SEATS
            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        className
      )}
    >
      {left === 0 ? t("Sold out") : left <= LOW_SEATS ? `${t("Only")} ${left} ${t("left")}` : `${left} ${t("seats left")}`}
    </span>
  );
}

/**
 * The list of departures, used in the booking card's date menu and in the phone booking sheet.
 * Each row: day, dates, seats and price; sold-out dates stay visible but can't be picked.
 */
export function DateOptionList({
  dates,
  basePrice,
  selectedId,
  onSelect,
}: {
  dates: TourDateOption[];
  basePrice: number;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const { t } = useLanguage();
  const format = useDateFormat();
  return (
    <ul role="listbox" aria-label={t("Departure dates")} className="space-y-1.5">
      {dates.map((date) => {
        const left = seatsLeft(date);
        const selected = date.id === selectedId;
        const price = date.specialPrice ?? basePrice;
        return (
          <li key={date.id}>
            <button
              type="button"
              role="option"
              aria-selected={selected}
              disabled={left === 0}
              onClick={() => onSelect(date.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition",
                selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-foreground/25 hover:bg-secondary/50",
                left === 0 && "cursor-not-allowed opacity-50 hover:border-border hover:bg-transparent"
              )}
            >
              <span className={cn("flex w-12 shrink-0 flex-col items-center rounded-lg py-1", selected ? "bg-primary text-primary-foreground" : "bg-secondary")}>
                <span className="text-[10px] font-semibold uppercase leading-tight">{format.monthShort(date.startDate)}</span>
                <span className="font-display text-lg leading-tight">{format.day(date.startDate)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {format.weekday(date.startDate)}, {format.dayMonth(date.startDate)} → {format.dayMonth(date.endDate)}
                </span>
                <SeatsBadge date={date} className="mt-1" />
              </span>
              <span className="shrink-0 text-right">
                {date.specialPrice !== null && date.specialPrice < basePrice && (
                  <span className="block text-[11px] text-muted-foreground line-through">{formatCurrency(basePrice)}</span>
                )}
                <span className={cn("block text-sm font-semibold", date.specialPrice !== null && date.specialPrice < basePrice && "text-sunset")}>
                  {formatCurrency(price)}
                </span>
              </span>
              {selected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ----------------------------------------------------- the "Dates" section */

export function TourDateAvailability({
  dates,
  basePrice,
  durationDays,
}: {
  dates: TourDateOption[];
  basePrice: number;
  durationDays: number;
}) {
  const { selectedDateId, setSelectedDateId, setSheetOpen } = useTourDateSelection();
  const { t } = useLanguage();
  const format = useDateFormat();

  const months = useMemo(() => {
    const grouped = new Map<string, TourDateOption[]>();
    for (const date of dates) {
      const key = date.startDate.slice(0, 7);
      grouped.set(key, [...(grouped.get(key) ?? []), date]);
    }
    return [...grouped.entries()];
  }, [dates]);
  const [activeMonth, setActiveMonth] = useState(
    () => dates.find((date) => date.id === selectedDateId)?.startDate.slice(0, 7) ?? months[0]?.[0] ?? ""
  );
  const shown = months.find(([key]) => key === activeMonth)?.[1] ?? [];

  const bookable = dates.filter((date) => seatsLeft(date) > 0);
  const lowest = bookable.length ? Math.min(...bookable.map((date) => date.specialPrice ?? basePrice)) : null;
  const hasCheaper = bookable.some((date) => (date.specialPrice ?? basePrice) !== (bookable[0].specialPrice ?? basePrice));

  function choose(id: string) {
    setSelectedDateId(id);
    // Phones and tablets: open the booking sheet straight away. Desktop: the booking card is already beside it.
    if (window.matchMedia("(max-width: 1023px)").matches) setSheetOpen(true);
  }

  return (
    <section id="dates" className="scroll-mt-32">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">{t("Dates & availability")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {dates.length
              ? `${bookable.length} ${bookable.length === 1 ? t("departure available") : t("departures available")} · ${t("prices per person")}`
              : t("No upcoming departures are scheduled yet. Check back soon.")}
          </p>
        </div>
      </div>

      {months.length > 1 && (
        <div className="-mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t("Departure months")}>
          {months.map(([key, list]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeMonth === key}
              onClick={() => setActiveMonth(key)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                activeMonth === key
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
              )}
            >
              {format.month(`${key}-01T00:00:00.000Z`)}
              <span className={cn("text-xs", activeMonth === key ? "text-background/70" : "text-muted-foreground/70")}>{list.length}</span>
            </button>
          ))}
        </div>
      )}

      {dates.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2" role={months.length > 1 ? "tabpanel" : undefined}>
          {shown.map((date) => {
            const left = seatsLeft(date);
            const selected = date.id === selectedDateId;
            const price = date.specialPrice ?? basePrice;
            const discounted = date.specialPrice !== null && date.specialPrice < basePrice;
            const best = hasCheaper && left > 0 && price === lowest;
            return (
              <button
                key={date.id}
                type="button"
                onClick={() => choose(date.id)}
                disabled={left === 0}
                aria-pressed={selected}
                className={cn(
                  "group relative flex items-center gap-4 rounded-2xl border bg-card p-4 text-left transition",
                  selected
                    ? "border-primary ring-2 ring-primary/80"
                    : "border-border hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-md",
                  left === 0 && "cursor-not-allowed opacity-55 hover:translate-y-0 hover:border-border hover:shadow-none"
                )}
              >
                {best && (
                  <span className="absolute -top-2.5 left-4 rounded-full bg-sunset px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sunset-foreground shadow-sm">
                    {t("Best price")}
                  </span>
                )}
                <span className={cn("flex w-14 shrink-0 flex-col items-center rounded-xl py-1.5", selected ? "bg-primary text-primary-foreground" : "bg-secondary")}>
                  <span className="text-[11px] font-semibold uppercase">{format.weekday(date.startDate)}</span>
                  <span className="font-display text-2xl leading-none">{format.day(date.startDate)}</span>
                  <span className="mt-0.5 text-[11px] uppercase">{format.monthShort(date.startDate)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">
                      {format.dayMonth(date.startDate)} → {format.dayMonth(date.endDate)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {durationDays} {durationDays === 1 ? t("day") : t("days")}
                  </span>
                  <SeatsBadge date={date} className="mt-2" />
                </span>
                <span className="shrink-0 text-right">
                  {discounted && <span className="block text-xs text-muted-foreground line-through">{formatCurrency(basePrice)}</span>}
                  <span className={cn("block font-display text-xl", discounted && "text-sunset")}>{formatCurrency(price)}</span>
                  <span className={cn("mt-1 inline-flex items-center gap-1 text-xs font-medium", selected ? "text-primary" : "text-muted-foreground group-hover:text-foreground")}>
                    {selected ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> {t("Selected")}
                      </>
                    ) : left > 0 ? (
                      t("Select")
                    ) : null}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

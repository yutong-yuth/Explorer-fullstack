"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowRight, CalendarDays, ChevronDown, Headphones, Loader2, Lock, Minus, Plus, ShieldCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  DateOptionList,
  LOW_SEATS,
  seatsLeft,
  useDateFormat,
  useTourDateSelection,
  type TourDateOption,
} from "@/components/booking/tour-date-availability";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import { cn, formatCurrency } from "@/lib/utils";

type BookingProps = {
  tourSlug: string;
  basePrice: number;
  maxTravelers: number;
  dates: TourDateOption[];
};

function lowestPrice(dates: TourDateOption[], basePrice: number) {
  const open = dates.filter((date) => seatsLeft(date) > 0);
  const list = open.length ? open : dates;
  return list.length ? Math.min(...list.map((date) => date.specialPrice ?? basePrice)) : basePrice;
}

/* --------------------------------------------------------------- the panel */

/** Date, travelers, price and the Reserve button: shared by the desktop card and the phone sheet. */
function BookingPanel({ tourSlug, basePrice, maxTravelers, dates, inSheet }: BookingProps & { inSheet?: boolean }) {
  const router = useRouter();
  const { t } = useLanguage();
  const format = useDateFormat();
  const { selectedDateId, setSelectedDateId, travelers, setTravelers } = useTourDateSelection();
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = dates.find((date) => date.id === selectedDateId);
  const left = selected ? seatsLeft(selected) : 0;
  const limit = Math.max(1, Math.min(maxTravelers, left || maxTravelers));
  const perPerson = selected?.specialPrice ?? basePrice;
  const discountPerPerson = selected?.specialPrice !== null && selected?.specialPrice !== undefined && selected.specialPrice < basePrice
    ? basePrice - selected.specialPrice
    : 0;
  const total = perPerson * travelers;

  // Keep the travelers within the chosen date's seats.
  useEffect(() => {
    if (travelers > limit) setTravelers(limit);
  }, [limit, travelers, setTravelers]);

  // Close the date menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function reserve() {
    if (!selected) {
      toast.error(t("Select a departure date first."));
      return;
    }
    if (left <= 0) {
      toast.error(t("This departure is sold out. Please choose another date."));
      return;
    }
    setLeaving(true);
    const query = new URLSearchParams({ tour: tourSlug, date: selected.id, travelers: String(travelers) });
    router.push(`/checkout?${query.toString()}`);
  }

  if (!dates.length) {
    return (
      <div className="rounded-xl bg-secondary/70 p-4 text-sm text-muted-foreground">
        <CalendarDays className="mb-2 h-5 w-5" />
        {t("No upcoming dates yet. Save this tour to find it again when new dates are added.")}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* date */}
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Date")}</p>
        {inSheet ? (
          <DateOptionList dates={dates} basePrice={basePrice} selectedId={selectedDateId} onSelect={setSelectedDateId} />
        ) : (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-left transition hover:border-foreground/30",
                menuOpen ? "border-primary ring-4 ring-primary/10" : "border-input"
              )}
            >
              <CalendarDays className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                {selected ? (
                  <>
                    <span className="block truncate text-sm font-semibold">
                      {format.weekday(selected.startDate)}, {format.dayMonth(selected.startDate)} → {format.dayMonth(selected.endDate)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {left > 0 ? `${left} ${t("seats left")}` : t("Sold out")} · {dates.length} {dates.length === 1 ? t("date") : t("dates")} {t("available")}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">{t("Choose a date")}</span>
                )}
              </span>
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", menuOpen && "rotate-180")} />
            </button>
            {menuOpen && (
              <div className="absolute inset-x-0 top-full z-20 mt-2 max-h-[360px] overflow-y-auto rounded-2xl border border-border bg-card p-2 shadow-xl">
                <DateOptionList
                  dates={dates}
                  basePrice={basePrice}
                  selectedId={selectedDateId}
                  onSelect={(id) => {
                    setSelectedDateId(id);
                    setMenuOpen(false);
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* travelers */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-input bg-background px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{t("Travelers")}</p>
          <p className="text-xs text-muted-foreground">
            {left > 0 && left <= LOW_SEATS ? `${t("Only")} ${left} ${t("seats left on this date")}` : `${t("Up to")} ${limit} ${t("per booking")}`}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTravelers(Math.max(1, travelers - 1))}
            disabled={travelers <= 1}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border transition hover:border-foreground/40 disabled:opacity-30"
            aria-label={t("Decrease travelers")}
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center text-base font-semibold tabular-nums" aria-live="polite">{travelers}</span>
          <button
            type="button"
            onClick={() => setTravelers(Math.min(limit, travelers + 1))}
            disabled={travelers >= limit}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border transition hover:border-foreground/40 disabled:opacity-30"
            aria-label={t("Increase travelers")}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* price */}
      {selected && (
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <dt>
              {formatCurrency(basePrice)} × {travelers} {travelers === 1 ? t("traveler") : t("travelers")}
            </dt>
            <dd>{formatCurrency(basePrice * travelers)}</dd>
          </div>
          {discountPerPerson > 0 && (
            <div className="flex justify-between font-medium text-emerald-700 dark:text-emerald-400">
              <dt>{t("Departure discount")}</dt>
              <dd>−{formatCurrency(discountPerPerson * travelers)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-border pt-3">
            <dt className="font-semibold">{t("Total")}</dt>
            <dd className="font-display text-2xl">{formatCurrency(total)}</dd>
          </div>
        </dl>
      )}

      <Button
        variant="sunset"
        size="lg"
        className="h-12 w-full text-base shadow-lg shadow-sunset/20"
        onClick={reserve}
        disabled={!selected || left <= 0 || leaving}
      >
        {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {left <= 0 && selected ? t("Sold out") : t("Reserve now")}
        {!leaving && left > 0 && <ArrowRight className="h-4 w-4" />}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{t("You won't pay yet. You'll check your details first.")}</p>

      <ul className="space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" /> {t("Secure payment with KHQR, card or PayPal")}
        </li>
        <li className="flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-emerald-600" /> {t("Your seats are held while you pay")}
        </li>
        <li className="flex items-center gap-2">
          <Headphones className="h-4 w-4 shrink-0 text-emerald-600" /> {t("Questions? Our team answers on Telegram")}
        </li>
      </ul>
    </div>
  );
}

/* ------------------------------------------------------- desktop: the card */

export function BookingWidget(props: BookingProps & { tourId?: string }) {
  const { t } = useLanguage();
  const from = lowestPrice(props.dates, props.basePrice);
  const save = props.basePrice > from ? Math.round(((props.basePrice - from) / props.basePrice) * 100) : 0;

  return (
    <div className="rounded-3xl border border-border bg-card p-6 shadow-[0_12px_40px_-16px_rgba(15,58,58,0.25)]">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{t("From")}</p>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-3xl">{formatCurrency(from)}</span>
            {save > 0 && <span className="text-sm text-muted-foreground line-through">{formatCurrency(props.basePrice)}</span>}
            <span className="text-sm text-muted-foreground">/ {t("person")}</span>
          </p>
        </div>
        {save > 0 && (
          <span className="shrink-0 rounded-full bg-sunset/10 px-2.5 py-1 text-xs font-bold text-sunset">
            {t("Save")} {save}%
          </span>
        )}
      </div>
      <BookingPanel {...props} />
    </div>
  );
}

/* ------------------------------------- phones & tablets: bar + bottom sheet */

export function MobileBookingBar(props: BookingProps & { tourTitle: string }) {
  const { t } = useLanguage();
  const format = useDateFormat();
  const { selectedDateId, sheetOpen, setSheetOpen } = useTourDateSelection();
  const selected = props.dates.find((date) => date.id === selectedDateId);
  const from = lowestPrice(props.dates, props.basePrice);
  const [atFooter, setAtFooter] = useState(false);

  // Step aside at the footer so its last links aren't covered.
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) => setAtFooter(entry.isIntersecting));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.2)] backdrop-blur-xl transition-transform duration-300 lg:hidden print:hidden",
          atFooter && "pointer-events-none translate-y-full"
        )}
      >
        <div className="container flex items-center justify-between gap-3 py-3">
          <button type="button" onClick={() => setSheetOpen(true)} className="min-w-0 text-left">
            <p className="truncate font-display text-lg leading-tight">
              {formatCurrency(selected?.specialPrice ?? (selected ? props.basePrice : from))}
              <span className="font-sans text-sm text-muted-foreground"> / {t("person")}</span>
            </p>
            <p className="truncate text-xs text-muted-foreground underline decoration-dotted underline-offset-2">
              {selected
                ? `${format.dayMonth(selected.startDate)} → ${format.dayMonth(selected.endDate)} · ${seatsLeft(selected) > 0 ? `${seatsLeft(selected)} ${t("seats left")}` : t("Sold out")}`
                : props.dates.length
                  ? t("Choose a date")
                  : t("No dates yet")}
            </p>
          </button>
          <Button variant="sunset" className="h-11 shrink-0 px-6 shadow-md shadow-sunset/20" onClick={() => setSheetOpen(true)} disabled={!props.dates.length}>
            {props.dates.length ? t("Reserve") : t("No dates")}
          </Button>
        </div>
      </div>

      <DialogPrimitive.Root open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 lg:hidden" />
          <DialogPrimitive.Content
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-3xl bg-card shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-300 lg:hidden"
            aria-describedby={undefined}
          >
            <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-3">
              <div className="min-w-0">
                <DialogPrimitive.Title className="font-display text-xl">{t("Book your spot")}</DialogPrimitive.Title>
                <p className="truncate text-sm text-muted-foreground">{props.tourTitle}</p>
              </div>
              <DialogPrimitive.Close className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary transition hover:bg-secondary/70" aria-label={t("Close")}>
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <BookingPanel {...props} inSheet />
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}


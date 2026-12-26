"use client";

import { Loader2, SlidersHorizontal, Star, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { startNavigationProgress } from "@/components/navigation-progress";
import { useLanguage } from "@/lib/language";
import { FILTER_KEYS } from "@/lib/tour-filter-keys";
import { cn } from "@/lib/utils";

export interface FilterOptions {
  countries: { slug: string; name: string }[];
  destinations: { slug: string; name: string; countrySlug: string }[];
}

const PRICE_BANDS = [
  { label: "Any price", min: "", max: "" },
  { label: "Under $300", min: "", max: "300" },
  { label: "$300 – $600", min: "300", max: "600" },
  { label: "$600 – $1,000", min: "600", max: "1000" },
  { label: "$1,000 and up", min: "1000", max: "" },
];

const DURATIONS = [
  { label: "Any length", value: "" },
  { label: "1–3 days", value: "1-3" },
  { label: "4–7 days", value: "4-7" },
  { label: "8+ days", value: "8-" },
];

const RATINGS = [
  { label: "Any rating", value: "" },
  { label: "4.5 & up", value: "4.5" },
  { label: "4.0 & up", value: "4" },
  { label: "3.0 & up", value: "3" },
];


function useFilterNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    const qs = params.toString();
    startNavigationProgress();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return { get: (key: string) => searchParams.get(key) ?? "", update, pending };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-border py-5 first:border-t-0 first:pt-0">
      <legend className="float-left mb-3 w-full text-sm font-semibold text-foreground">{title}</legend>
      <div className="clear-both space-y-1">{children}</div>
    </fieldset>
  );
}

function Choice({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground",
        checked && "font-medium text-foreground"
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-4 w-4 accent-foreground" />
      <span className="flex items-center gap-1">{children}</span>
    </label>
  );
}

export function TourFilterPanel({ options, className, showTitle = true }: { options: FilterOptions; className?: string; showTitle?: boolean }) {
  const { t } = useLanguage();
  const { get, update, pending } = useFilterNavigation();

  const minPrice = get("minPrice");
  const maxPrice = get("maxPrice");
  const country = get("country");
  const bandIndex = PRICE_BANDS.findIndex((b) => b.min === minPrice && b.max === maxPrice);
  const [customMin, setCustomMin] = useState(minPrice);
  const [customMax, setCustomMax] = useState(maxPrice);
  useEffect(() => {
    setCustomMin(minPrice);
    setCustomMax(maxPrice);
  }, [minPrice, maxPrice]);

  const destinations = country ? options.destinations.filter((d) => d.countrySlug === country) : options.destinations;
  const activeCount = FILTER_KEYS.filter((key) => get(key)).length;

  function applyCustom(event: FormEvent) {
    event.preventDefault();
    update({ minPrice: customMin.trim() || null, maxPrice: customMax.trim() || null });
  }

  return (
    <div className={className}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-display text-lg">
          {showTitle && (
            <>
              <SlidersHorizontal className="h-4 w-4" /> {t("Filters")}
            </>
          )}
          {pending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </p>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => update(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])))}
            className="text-sm font-medium underline underline-offset-4"
          >
            {t("Clear all")}
          </button>
        )}
      </div>

      <Section title={t("Where")}>
        <div className="space-y-2">
          <select
            aria-label={t("Country")}
            value={country}
            onChange={(e) => update({ country: e.target.value || null, destination: null })}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">{t("All countries")}</option>
            {options.countries.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t("Destination")}
            value={get("destination")}
            onChange={(e) => update({ destination: e.target.value || null })}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">{t("All destinations")}</option>
            {destinations.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </Section>

      <Section title={t("Special offers")}>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 text-sm hover:bg-secondary/60">
          <input
            type="checkbox"
            checked={get("deals") === "1"}
            onChange={(e) => update({ deals: e.target.checked ? "1" : null })}
            className="h-4 w-4 accent-foreground"
          />
          {t("Discounted departures only")}
        </label>
      </Section>

      <Section title={t("Price per person")}>
        {PRICE_BANDS.map((band, i) => (
          <Choice key={band.label} name="price" checked={bandIndex === i} onChange={() => update({ minPrice: band.min || null, maxPrice: band.max || null })}>
            {t(band.label)}
          </Choice>
        ))}
        <form onSubmit={applyCustom} className="flex items-center gap-2 pt-2">
          <input
            inputMode="numeric"
            aria-label={t("Min price")}
            placeholder={t("Min $")}
            value={customMin}
            onChange={(e) => setCustomMin(e.target.value.replace(/\D/g, ""))}
            className="h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm"
          />
          <span className="text-muted-foreground">–</span>
          <input
            inputMode="numeric"
            aria-label={t("Max price")}
            placeholder={t("Max $")}
            value={customMax}
            onChange={(e) => setCustomMax(e.target.value.replace(/\D/g, ""))}
            className="h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm"
          />
          <button type="submit" className="h-9 shrink-0 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
            {t("Go")}
          </button>
        </form>
      </Section>

      <Section title={t("Duration")}>
        {DURATIONS.map((d) => (
          <Choice key={d.label} name="duration" checked={get("duration") === d.value} onChange={() => update({ duration: d.value || null })}>
            {t(d.label)}
          </Choice>
        ))}
      </Section>

      <Section title={t("Guest rating")}>
        {RATINGS.map((r) => (
          <Choice key={r.label} name="rating" checked={get("rating") === r.value} onChange={() => update({ rating: r.value || null })}>
            {r.value && <Star className="h-3.5 w-3.5 fill-sand text-sand" />}
            {t(r.label)}
          </Choice>
        ))}
      </Section>
    </div>
  );
}

/** Phone and tablet: a button that opens the same filters in a sheet. */
export function MobileFilters({ options, total, activeCount }: { options: FilterOptions; total: number; activeCount: number }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium lg:hidden"
      >
        <SlidersHorizontal className="h-4 w-4" />
        {t("Filters")}
        {activeCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-xs text-background">{activeCount}</span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("Filters")}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <p className="font-display text-lg">{t("Filters")}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("Close")} className="rounded-full p-2 hover:bg-secondary">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <TourFilterPanel options={options} showTitle={false} />
            </div>
            <div className="border-t border-border p-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={cn("h-12 w-full rounded-full bg-foreground text-sm font-semibold text-background")}
              >
                {t("Show")} {total} {t(total === 1 ? "tour" : "tours")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const SORTS = [
  { value: "recommended", label: "Recommended" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "rating", label: "Highest rated" },
  { value: "duration", label: "Shortest first" },
  { value: "newest", label: "Newest" },
];

export function ToursSort({ value }: { value: string }) {
  const { t } = useLanguage();
  const { update } = useFilterNavigation();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-muted-foreground sm:inline">{t("Sort by")}</span>
      <select
        value={value}
        onChange={(e) => update({ sort: e.target.value === "recommended" ? null : e.target.value })}
        className="h-10 rounded-full border border-border bg-card px-4 text-sm font-medium"
      >
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {t(s.label)}
          </option>
        ))}
      </select>
    </label>
  );
}

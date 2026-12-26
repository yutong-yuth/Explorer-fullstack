import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Footprints,
  Gem,
  Headphones,
  Landmark,
  Mountain,
  PawPrint,
  ShieldCheck,
  Ship,
  TreePalm,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { HeroSearch } from "@/components/home/hero-search";
import { TOUR_TYPE_LABEL, TourResultCard } from "@/components/tours/tour-result-card";
import { MobileFilters, TourFilterPanel, ToursSort } from "@/components/tours/tours-filters";
import { getCurrentUser } from "@/lib/authz";
import { LocalizedText } from "@/lib/language";
import { getFavoriteTourIds } from "@/lib/queries-account";
import { FILTER_KEYS } from "@/lib/tour-filter-keys";
import { getTourFilterOptions, PAGE_SIZE, searchTours, type TourSearchParams } from "@/lib/queries-tours";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Tours",
  description: "Compare guided tours around the world by price, length, rating and departure date, then book online.",
};

const TYPE_ICONS: Record<string, typeof Mountain> = {
  ADVENTURE: Mountain,
  CULTURAL: Landmark,
  BEACH: TreePalm,
  WILDLIFE: PawPrint,
  CITY: Building2,
  CRUISE: Ship,
  FOOD: UtensilsCrossed,
  LUXURY: Gem,
  FAMILY: Users,
  TREKKING: Footprints,
};

const DURATION_LABEL: Record<string, string> = { "1-3": "1–3 days", "4-7": "4–7 days", "8-": "8+ days" };

function hrefWith(current: TourSearchParams, changes: Record<string, string | null>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(current)) if (value) params.set(key, value);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  if (!("page" in changes)) params.delete("page");
  const qs = params.toString();
  return qs ? `/tours?${qs}` : "/tours";
}

function dayLabel(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${iso}T00:00:00`));
}

/** 1 … 4 5 6 … 9 */
function pageList(page: number, count: number) {
  const pages = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

export default async function ToursPage({ searchParams }: { searchParams: TourSearchParams }) {
  const [result, options, user] = await Promise.all([searchTours(searchParams), getTourFilterOptions(), getCurrentUser()]);
  const { tours, total, page, pageCount, sort, typeCounts, allTypesTotal } = result;
  const favoriteIds = user ? await getFavoriteTourIds(user.id, tours.map((t) => t.id)) : new Set<string>();

  const country = options.countries.find((c) => c.slug === searchParams.country);
  const destination = options.destinations.find((d) => d.slug === searchParams.destination);
  const typeLabel = searchParams.tourType ? TOUR_TYPE_LABEL[searchParams.tourType] : undefined;
  const q = searchParams.q?.trim();
  const place = destination?.name ?? country?.name;

  // Removable chips for everything that narrows the results.
  const chips: { label: React.ReactNode; href: string }[] = [];
  if (q) chips.push({ label: <>“{q}”</>, href: hrefWith(searchParams, { q: null }) });
  if (country) chips.push({ label: country.name, href: hrefWith(searchParams, { country: null, destination: null }) });
  if (destination) chips.push({ label: destination.name, href: hrefWith(searchParams, { destination: null }) });
  if (typeLabel) chips.push({ label: <LocalizedText text={typeLabel} />, href: hrefWith(searchParams, { tourType: null }) });
  if (result.fromDate) {
    chips.push({ label: <><LocalizedText text="From" /> {dayLabel(result.fromDate)}</>, href: hrefWith(searchParams, { date: null }) });
  }
  if (searchParams.minPrice || searchParams.maxPrice) {
    const label = searchParams.minPrice && searchParams.maxPrice
      ? `$${searchParams.minPrice} – $${searchParams.maxPrice}`
      : searchParams.minPrice
        ? `$${searchParams.minPrice}+`
        : `≤ $${searchParams.maxPrice}`;
    chips.push({ label, href: hrefWith(searchParams, { minPrice: null, maxPrice: null }) });
  }
  if (searchParams.duration && DURATION_LABEL[searchParams.duration]) {
    chips.push({ label: <LocalizedText text={DURATION_LABEL[searchParams.duration]} />, href: hrefWith(searchParams, { duration: null }) });
  }
  if (searchParams.rating) chips.push({ label: <>★ {searchParams.rating}+</>, href: hrefWith(searchParams, { rating: null }) });
  if (searchParams.deals === "1") chips.push({ label: <LocalizedText text="Special offers" />, href: hrefWith(searchParams, { deals: null }) });

  const activeFilterCount = FILTER_KEYS.filter((key) => searchParams[key]).length;
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, total);

  return (
    <>
      {/* Search header: brand teal band under the transparent header */}
      <section className="page-band relative isolate overflow-hidden pb-6 pt-28 sm:pt-36">

        <div className="container">
          <nav aria-label="Breadcrumb" className="text-sm text-white/60">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" className="hover:text-white"><LocalizedText text="Home" /></Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                {place || q || typeLabel ? (
                  <Link href="/tours" className="hover:text-white"><LocalizedText text="Tours" /></Link>
                ) : (
                  <span className="text-white"><LocalizedText text="Tours" /></span>
                )}
              </li>
              {place && (
                <>
                  <li aria-hidden="true">/</li>
                  <li className="text-white">{place}</li>
                </>
              )}
            </ol>
          </nav>

          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
            {q ? (
              <>
                <LocalizedText text="Tours matching" /> <span className="text-white/55">“{q}”</span>
              </>
            ) : place ? (
              <>
                {typeLabel ? <LocalizedText text={typeLabel} /> : null} <LocalizedText text="Tours in" />{" "}
                <span className="text-white/55">{place}</span>
              </>
            ) : typeLabel ? (
              <>
                <span className="text-white/55"><LocalizedText text={typeLabel} /></span> <LocalizedText text="tours" />
              </>
            ) : (
              <>
                <LocalizedText text="Find your next" /> <span className="text-white/55"><LocalizedText text="adventure" /></span>
              </>
            )}
          </h1>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/70">
            <li className="inline-flex items-center gap-2">
              <Compass className="h-4 w-4 text-white/50" /> <LocalizedText text="Small groups with local guides" />
            </li>
            <li className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-white/50" /> <LocalizedText text="Secure payment: KHQR, card or PayPal" />
            </li>
            <li className="inline-flex items-center gap-2">
              <Headphones className="h-4 w-4 text-white/50" /> <LocalizedText text="Help before and during your trip" />
            </li>
          </ul>

          <HeroSearch
            key={`${q ?? ""}|${searchParams.date ?? ""}|${searchParams.travelers ?? ""}`}
            className="mt-8"
            initialQuery={q ?? ""}
            initialDate={searchParams.date ?? ""}
            initialTravelers={searchParams.travelers ?? "2"}
          />

          {/* Categories */}
          <nav aria-label="Tour categories" className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
            <Link
              href={hrefWith(searchParams, { tourType: null })}
              aria-current={!searchParams.tourType ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition",
                !searchParams.tourType ? "bg-white text-neutral-900" : "text-white/80 ring-1 ring-white/15 hover:bg-white/10 hover:text-white"
              )}
            >
              <Compass className="h-4 w-4" />
              <LocalizedText text="All" />
              <span className={cn("text-xs tabular-nums", !searchParams.tourType ? "text-neutral-500" : "text-white/50")}>{allTypesTotal}</span>
            </Link>
            {Object.entries(TOUR_TYPE_LABEL).map(([type, label]) => {
              const Icon = TYPE_ICONS[type] ?? Compass;
              const count = typeCounts[type as keyof typeof typeCounts] ?? 0;
              const active = searchParams.tourType === type;
              if (!count && !active) return null;
              return (
                <Link
                  key={type}
                  href={hrefWith(searchParams, { tourType: active ? null : type })}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition",
                    active ? "bg-white text-neutral-900" : "text-white/80 ring-1 ring-white/15 hover:bg-white/10 hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <LocalizedText text={label} />
                  <span className={cn("text-xs tabular-nums", active ? "text-neutral-500" : "text-white/50")}>{count}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Results */}
      <div>
      <div className="container py-8 sm:py-12">
        <div className="grid gap-10 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2 [scrollbar-width:thin]">
              <TourFilterPanel options={options} />
            </div>
          </aside>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {total === 0 ? (
                  <LocalizedText text="No tours found" />
                ) : (
                  <>
                    <strong className="font-semibold text-foreground">{total}</strong>{" "}
                    <LocalizedText text={total === 1 ? "tour found" : "tours found"} />
                    {pageCount > 1 && (
                      <>
                        {" "}· <LocalizedText text="showing" /> {firstShown}–{lastShown}
                      </>
                    )}
                  </>
                )}
              </p>
              <div className="flex items-center gap-2">
                <MobileFilters options={options} total={total} activeCount={activeFilterCount} />
                <ToursSort value={sort} />
              </div>
            </div>

            {chips.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {chips.map((chip, i) => (
                  <Link
                    key={i}
                    href={chip.href}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-medium transition hover:border-foreground/40 hover:bg-secondary"
                  >
                    {chip.label}
                    <X className="h-3.5 w-3.5" aria-label="Remove" />
                  </Link>
                ))}
                {chips.length > 1 && (
                  <Link href="/tours" className="px-2 text-sm font-medium underline underline-offset-4">
                    <LocalizedText text="Clear all" />
                  </Link>
                )}
              </div>
            )}

            {tours.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-dashed border-border px-6 py-20 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-foreground">
                  <Compass className="h-8 w-8" />
                </span>
                <p className="mt-4 text-xl font-semibold"><LocalizedText text="No tours match your search" /></p>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                  <LocalizedText text="Try a different date, a wider price range or fewer filters." />
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link href="/tours" className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground">
                    <LocalizedText text="See all tours" />
                  </Link>
                  {q && (
                    <Link href={`/destinations?q=${encodeURIComponent(q)}#results`} className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-secondary">
                      <LocalizedText text="Search destinations instead" />
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                {tours.map((tour) => (
                  <TourResultCard key={tour.id} tour={tour} isFavorite={favoriteIds.has(tour.id)} />
                ))}
              </div>
            )}

            {pageCount > 1 && (
              <nav aria-label="Pages" className="mt-14 flex items-center justify-center gap-1.5">
                <Link
                  href={hrefWith(searchParams, { page: String(page - 1) })}
                  aria-disabled={page === 1}
                  className={cn(
                    "inline-flex h-10 items-center gap-1 rounded-full border border-border bg-card px-4 text-sm font-medium transition hover:bg-secondary",
                    page === 1 && "pointer-events-none opacity-40"
                  )}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline"><LocalizedText text="Previous" /></span>
                </Link>
                {pageList(page, pageCount).map((p, i) =>
                  p === "gap" ? (
                    <span key={`gap-${i}`} className="px-1 text-muted-foreground">…</span>
                  ) : (
                    <Link
                      key={p}
                      href={hrefWith(searchParams, { page: p === 1 ? null : String(p) })}
                      aria-current={p === page ? "page" : undefined}
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full text-sm font-medium",
                        p === page ? "bg-foreground text-background" : "hover:bg-secondary"
                      )}
                    >
                      {p}
                    </Link>
                  )
                )}
                <Link
                  href={hrefWith(searchParams, { page: String(page + 1) })}
                  aria-disabled={page === pageCount}
                  className={cn(
                    "inline-flex h-10 items-center gap-1 rounded-full border border-border bg-card px-4 text-sm font-medium transition hover:bg-secondary",
                    page === pageCount && "pointer-events-none opacity-40"
                  )}
                >
                  <span className="hidden sm:inline"><LocalizedText text="Next" /></span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </nav>
            )}
          </div>
        </div>
      </div>

      </div>

      {/* Plan-your-own band */}
      <section className="pb-16 sm:pb-24">
        <div className="container">
          <div className="rounded-3xl border border-border bg-secondary/60 px-6 py-10 sm:px-12 sm:py-12">
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl">
                <p className="text-2xl font-semibold sm:text-3xl"><LocalizedText text="Can't find the right tour?" /></p>
                <p className="mt-2 text-muted-foreground">
                  <LocalizedText text="Tell us where and when you'd like to travel. Our team can arrange a private departure for your group." />
                </p>
              </div>
              <Link
                href="/contact"
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-semibold text-background transition hover:bg-foreground/85"
              >
                <Headphones className="h-4 w-4" />
                <LocalizedText text="Plan a trip with us" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

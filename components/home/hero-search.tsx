"use client";

import {
  ArrowRight,
  CalendarDays,
  Loader2,
  MapPin,
  Search,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

import { startNavigationProgress } from "@/components/navigation-progress";
import { useLanguage } from "@/lib/language";
import type { SearchSuggestions } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface Option {
  key: string;
  href: string;
  title: string;
  subtitle: string;
  image: string | null;
  kind: "tour" | "destination" | "all";
}

const EMPTY: SearchSuggestions = { tours: [], destinations: [] };

function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

/** Homepage search: type a tour, place or country and get live suggestions for both. */
export function HeroSearch({
  initialQuery = "",
  initialDate = "",
  initialTravelers = "2",
  className = "mt-10",
}: {
  initialQuery?: string;
  initialDate?: string;
  initialTravelers?: string;
  className?: string;
} = {}) {
  const router = useRouter();
  const { t } = useLanguage();
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties | null>(null);

  const [query, setQuery] = useState(initialQuery);
  const [date, setDate] = useState(initialDate);
  const [travelers, setTravelers] = useState(initialTravelers);
  const [results, setResults] = useState<SearchSuggestions>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Fetch suggestions shortly after typing stops.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (response.ok)
          setResults((await response.json()) as SearchSuggestions);
      } catch {
        /* aborted or offline: keep the last results */
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Close when clicking outside.
  useEffect(() => {
    function onDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        !boxRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      )
        setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function resultsUrl(q = query.trim()) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (date) params.set("date", date);
    if (travelers) params.set("travelers", travelers);
    const qs = params.toString();
    return qs ? `/tours?${qs}` : "/tours";
  }

  const groups = useMemo(() => {
    const tourOptions: Option[] = results.tours.map((tour) => ({
      key: `t-${tour.slug}`,
      href: `/tours/${tour.slug}`,
      title: tour.title,
      subtitle: `${tour.place} · ${tour.days} ${t(tour.days === 1 ? "day" : "days")} · ${t("from")} ${money(tour.price)}`,
      image: tour.image,
      kind: "tour",
    }));
    const destinationOptions: Option[] = results.destinations.map((d) => ({
      key: `d-${d.slug}`,
      href: `/destinations/${d.slug}`,
      title: d.name,
      subtitle: `${d.country} · ${d.tourCount} ${t(d.tourCount === 1 ? "tour" : "tours")}`,
      image: d.image,
      kind: "destination",
    }));
    const tourGroup = { label: t("Tours"), options: tourOptions };
    const destinationGroup = {
      label: t("Destinations"),
      options: destinationOptions,
    };
    return [tourGroup, destinationGroup].filter((g) => g.options.length > 0);
  }, [results, t]);

  const q = query.trim();
  const allOption: Option | null = q
    ? {
        key: "all",
        href: resultsUrl(q),
        title: `${t("See all tours for")} “${q}”`,
        subtitle: "",
        image: null,
        kind: "all",
      }
    : null;
  const flat = [
    ...groups.flatMap((g) => g.options),
    ...(allOption ? [allOption] : []),
  ];
  const showPanel = open && q.length >= 2;

  function go(href: string) {
    setOpen(false);
    startNavigationProgress();
    router.push(href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (flat.length ? (i + 1) % flat.length : -1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (flat.length ? (i <= 0 ? flat.length - 1 : i - 1) : -1));
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (
      event.key === "Enter" &&
      showPanel &&
      active >= 0 &&
      flat[active]
    ) {
      event.preventDefault();
      go(flat[active].href);
    }
  }

  // The homepage hero sits under the next section, so the panel is drawn on top of the
  // whole page (a portal) and kept lined up with the search box.
  useLayoutEffect(() => {
    if (!showPanel) return;
    function place() {
      const rect = formRef.current?.getBoundingClientRect();
      if (!rect) return;
      const top = rect.bottom + 8;
      setPanelStyle({
        position: "fixed",
        top,
        left: rect.left,
        width: Math.min(rect.width, 576),
        maxHeight: Math.max(220, window.innerHeight - top - 16),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [showPanel]);

  let index = -1;

  const segment =
    "flex min-w-0 cursor-text items-center gap-3 rounded-xl px-4 py-2 transition-colors hover:bg-secondary lg:rounded-full";
  const caption = "text-[11px] font-semibold uppercase tracking-wide text-foreground";

  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          go(resultsUrl());
        }}
        className="surface-light grid gap-1 rounded-2xl bg-white p-2 text-ink shadow-[0_8px_40px_-12px_rgba(0,0,0,0.35)] sm:grid-cols-2 sm:items-center lg:grid-cols-[1.5fr_1fr_0.9fr_auto] lg:rounded-full lg:p-1.5"
      >
        <label className={segment}>
          {loading ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
          ) : (
            <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <span className="flex min-w-0 flex-1 flex-col">
          <span className={caption}>{t("Where")}</span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              active >= 0 ? `${listId}-${active}` : undefined
            }
            aria-label={t("Search tours and destinations")}
            placeholder={t("Where to? Try Bali, Kyoto...")}
            autoComplete="off"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          </span>
        </label>
        <label className={segment}>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-1 flex-col">
          <span className={caption}>{t("When")}</span>
          <input
            type="date"
            aria-label={t("Travel date")}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="w-full bg-transparent text-sm outline-none"
          />
          </span>
        </label>
        <label className={segment}>
          <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-1 flex-col">
          <span className={caption}>{t("Travelers")}</span>
          <select
            aria-label={t("Travelers")}
            value={travelers}
            onChange={(event) => setTravelers(event.target.value)}
            className="w-full bg-transparent text-sm outline-none"
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n} {t(n > 1 ? "travelers" : "traveler")}
              </option>
            ))}
          </select>
          </span>
        </label>
        <button
          type="submit"
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-sunset px-6 text-sm font-semibold text-sunset-foreground transition hover:brightness-110 active:scale-[0.98] lg:rounded-full"
        >
          <Search className="h-4 w-4" />
          {t("Search")}
        </button>
      </form>

      {showPanel &&
        panelStyle &&
        createPortal(
          <div
            ref={panelRef}
            id={listId}
            role="listbox"
            style={panelStyle}
            className="surface-light z-[45] overflow-y-auto rounded-2xl border border-border bg-white p-2 text-ink shadow-2xl"
          >
            {groups.length === 0 && !loading && (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                {t("No matches yet. Press Search to see all results.")}
              </p>
            )}
            {groups.map((group) => (
              <div key={group.label} className="py-1">
                <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                {group.options.map((option) => {
                  index += 1;
                  const i = index;
                  return (
                    <button
                      key={option.key}
                      id={`${listId}-${i}`}
                      type="button"
                      role="option"
                      aria-selected={active === i}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(option.href)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left",
                        active === i && "bg-secondary",
                      )}
                    >
                      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-secondary">
                        {option.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={option.image}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <MapPin className="m-auto h-full w-4 text-muted-foreground" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {option.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {option.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
            {allOption &&
              (() => {
                index += 1;
                const i = index;
                return (
                  <button
                    id={`${listId}-${i}`}
                    type="button"
                    role="option"
                    aria-selected={active === i}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(allOption.href)}
                    className={cn(
                      "mt-1 flex w-full items-center justify-between gap-3 rounded-xl border-t border-border px-3 py-3 text-left text-sm font-medium text-primary",
                      active === i && "bg-secondary",
                    )}
                  >
                    <span className="truncate">{allOption.title}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                );
              })()}
          </div>,
          document.body,
        )}
    </div>
  );
}

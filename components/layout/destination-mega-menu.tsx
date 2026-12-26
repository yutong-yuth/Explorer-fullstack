"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

type MenuCountry = {
  id: string;
  name: string;
  slug: string;
  badge: string | null;
};

type MenuRegion = {
  id: string;
  name: string;
  slug: string;
  countries: MenuCountry[];
};

// One shared copy for the desktop and mobile menus, kept for the whole visit.
let cachedRegions: MenuRegion[] | null = null;
let regionsRequest: Promise<MenuRegion[]> | null = null;

function loadRegions(): Promise<MenuRegion[]> {
  if (cachedRegions) return Promise.resolve(cachedRegions);
  regionsRequest ??= fetch("/api/destination-regions")
    .then(async (response) => {
      if (!response.ok) throw new Error("Could not load destinations.");
      const result = (await response.json()) as { regions: MenuRegion[] };
      cachedRegions = result.regions;
      return result.regions;
    })
    .catch((cause: unknown) => {
      regionsRequest = null; // allow a retry
      throw cause;
    });
  return regionsRequest;
}

type DestinationMegaMenuProps = {
  active?: boolean;
  transparent?: boolean;
  inverted?: boolean;
  mobile?: boolean;
  onNavigate?: () => void;
  onOpenChange?: (open: boolean) => void;
};

export function DestinationMegaMenu({
  active = false,
  transparent = false,
  inverted = false,
  mobile = false,
  onNavigate,
  onOpenChange,
}: DestinationMegaMenuProps) {
  const { t } = useLanguage();
  const rootRef = useRef<HTMLDivElement>(null);
  const desktopTriggerRef = useRef<HTMLAnchorElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const suppressFocusOpen = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [regions, setRegions] = useState<MenuRegion[] | null>(cachedRegions);
  const [selectedRegion, setSelectedRegion] = useState("asia");
  const [error, setError] = useState("");
  const [panelTop, setPanelTop] = useState(0);

  function showMenu() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (unmountTimer.current) clearTimeout(unmountTimer.current);
    if (!mobile) {
      const header = rootRef.current?.closest("header");
      if (header) setPanelTop(header.getBoundingClientRect().bottom);
    }
    setMounted(true);
    setOpen(true);
    onOpenChange?.(true);
  }

  function hideMenu() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(false);
    if (unmountTimer.current) clearTimeout(unmountTimer.current);
    unmountTimer.current = setTimeout(() => {
      setMounted(false);
      onOpenChange?.(false);
    }, 180);
  }

  function scheduleClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(hideMenu, 500);
  }

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      if (unmountTimer.current) clearTimeout(unmountTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) hideMenu();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        hideMenu();
        if (mobile) {
          mobileTriggerRef.current?.focus();
        } else {
          suppressFocusOpen.current = true;
          desktopTriggerRef.current?.focus();
          requestAnimationFrame(() => {
            suppressFocusOpen.current = false;
          });
        }
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, mobile]);

  // Measure after the header has re-rendered for the open menu but before paint,
  // so the panel's first frame already sits flush under the header.
  useLayoutEffect(() => {
    if (!open || mobile) return;
    const header = rootRef.current?.closest("header");
    if (header) setPanelTop(header.getBoundingClientRect().bottom);
  }, [open, mobile]);

  useEffect(() => {
    if (!open || mobile) return;

    function updatePanelPosition() {
      const header = rootRef.current?.closest("header");
      if (header) setPanelTop(header.getBoundingClientRect().bottom);
    }

    // The header shrinks when the menu opens over a hero; keep the panel attached to it.
    const header = rootRef.current?.closest("header");
    const observer = header ? new ResizeObserver(updatePanelPosition) : null;
    if (header) observer?.observe(header);
    window.addEventListener("resize", updatePanelPosition);
    window.addEventListener("scroll", updatePanelPosition);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updatePanelPosition);
      window.removeEventListener("scroll", updatePanelPosition);
    };
  }, [open, mobile]);

  function fetchRegions(showError: boolean) {
    let cancelled = false;
    loadRegions()
      .then((loaded) => {
        if (cancelled) return;
        setError("");
        setRegions(loaded);
        setSelectedRegion((current) => (loaded.some((region) => region.slug === current) ? current : (loaded[0]?.slug ?? "")));
      })
      .catch((cause: unknown) => {
        if (!cancelled && showError) setError(cause instanceof Error ? cause.message : "Could not load destinations.");
      });
    return () => {
      cancelled = true;
    };
  }

  // Load the country list in the background as soon as the page is idle,
  // so the menu is already filled when the visitor hovers over it.
  useEffect(() => {
    if (regions) return;
    let cancel = () => {};
    const start = () => {
      cancel = fetchRegions(false);
    };
    const idle = typeof window.requestIdleCallback === "function";
    const handle = idle ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 300);
    return () => {
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      cancel();
    };
  }, []);

  // Opened before the background load finished (or it failed): load now and show errors.
  useEffect(() => {
    if (!open || regions) return;
    return fetchRegions(true);
  }, [open, regions]);

  function retryLoad() {
    setError("");
    fetchRegions(true);
  }

  const currentRegion = regions?.find((region) => region.slug === selectedRegion) ?? regions?.[0];
  const triggerClass = cn(
    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none",
    transparent
      ? active
        ? "bg-white/15 text-white"
        : "text-white/85 hover:bg-white/10 hover:text-white"
      : active || inverted
        ? "bg-secondary text-foreground"
        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
  );

  const countryList = (
    <>
      {currentRegion?.countries.length ? (
        <div className={cn("grid gap-x-6 gap-y-1", mobile ? "grid-cols-1" : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4")}>
          {currentRegion.countries.map((country) => (
            <Link
              key={country.id}
              href={`/countries/${country.slug}`}
              onClick={onNavigate}
              className={cn(
                "group flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none",
                mobile
                  ? "text-foreground hover:bg-primary/5 hover:text-primary"
                  : "text-destination-menu-foreground hover:bg-destination-menu-foreground/10"
              )}
            >
              <span>{country.name}</span>
              {country.badge && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4",
                    country.badge === "Popular" && "bg-sunset/10 text-sunset",
                    country.badge === "New" && "bg-primary/10 text-primary",
                    country.badge === "Top Seller" && "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-sunset"
                  )}
                >
                  {country.badge}
                </span>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <p className="px-3 py-6 text-sm text-muted-foreground">
          {regions ? "No countries are listed in this region yet." : "Loading destinations…"}
        </p>
      )}
    </>
  );

  if (mobile) {
    return (
      <div ref={rootRef}>
        <div className={cn("flex items-center rounded-lg", active ? "bg-secondary font-semibold" : "hover:bg-secondary")}>
          <Link
            href="/destinations"
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className="flex-1 rounded-l-lg px-3 py-3 text-base font-medium"
          >
            {t("Destinations")}
          </Link>
          <button
            ref={mobileTriggerRef}
            type="button"
            aria-label={open ? "Close country menu" : "Browse destinations by country"}
            aria-expanded={open}
            aria-controls="mobile-destination-menu"
            onClick={() => (open ? hideMenu() : showMenu())}
            className="rounded-r-lg px-3 py-3"
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
          </button>
        </div>
        {mounted && (
          <div
            id="mobile-destination-menu"
            aria-hidden={!open}
            className={cn(
              "mx-3 mb-2 overflow-hidden rounded-xl border border-border bg-card transition-all duration-200",
              open ? "max-h-[32rem] p-3 opacity-100" : "pointer-events-none max-h-0 border-transparent p-0 opacity-0"
            )}
          >
            {error ? (
              <button
                type="button"
                onClick={retryLoad}
                className="mb-3 text-sm font-medium text-primary underline"
              >
                {error} Try again
              </button>
            ) : null}
            <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto pb-2">
              {regions?.map((region) => (
                <button
                  key={region.id}
                  type="button"
                  aria-pressed={currentRegion?.id === region.id}
                  onClick={() => setSelectedRegion(region.slug)}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                    currentRegion?.id === region.id ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
                  )}
                >
                  {region.name}
                </button>
              ))}
            </div>
            <div className="max-h-64 overflow-y-auto">{countryList}</div>
            <Link
              href="/destinations"
              onClick={onNavigate}
              className="mt-3 flex items-center justify-between border-t border-border pt-3 text-sm font-semibold text-primary"
            >
              View All Destinations <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onMouseEnter={showMenu}
      onMouseLeave={scheduleClose}
    >
      <Link
        ref={desktopTriggerRef}
        href="/destinations"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="desktop-destination-menu"
        aria-current={active ? "page" : undefined}
        onFocus={() => {
          if (!suppressFocusOpen.current) showMenu();
        }}
        className={triggerClass}
      >
        {t("Destinations")}
      </Link>
      {mounted && (
        <div
          id="desktop-destination-menu"
          aria-hidden={!open}
          style={{ top: panelTop }}
          onMouseEnter={showMenu}
          className={cn(
            "fixed inset-x-0 z-50 overflow-hidden border-b border-border bg-destination-menu text-destination-menu-foreground shadow-2xl shadow-black/10 transition-opacity duration-150",
            open ? "opacity-100" : "pointer-events-none opacity-0"
          )}
        >
          <div className="container grid min-h-[390px] grid-cols-[220px_1fr] px-0">
            <aside className="p-5">
              <p className="px-3 pb-3 text-xs font-semibold uppercase tracking-[0.16em] text-destination-menu-foreground/70">
                Explore by region
              </p>
              <nav aria-label="World regions" className="space-y-1">
                {regions?.map((region) => (
                  <button
                    key={region.id}
                    type="button"
                    aria-pressed={currentRegion?.id === region.id}
                    onClick={() => setSelectedRegion(region.slug)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
                      currentRegion?.id === region.id
                        ? "bg-secondary font-semibold text-destination-menu-foreground"
                        : "text-destination-menu-foreground/70 hover:bg-destination-menu-foreground/10 hover:text-destination-menu-foreground"
                    )}
                  >
                    {region.name}
                    <span className="text-xs opacity-70">{region.countries.length}</span>
                  </button>
                ))}
              </nav>
            </aside>
            <section className="flex min-w-0 flex-col p-7">
              <div className="mb-5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-destination-menu-foreground/70">Choose your next journey</p>
                <h2 className="mt-1 font-display text-2xl">{currentRegion?.name ?? "Destinations"}</h2>
              </div>
              {error ? (
                <div className="flex flex-1 items-center gap-3 text-sm text-destination-menu-foreground/75">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={retryLoad}
                    className="font-semibold text-primary underline"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="min-h-0 flex-1 overflow-y-auto pr-1">{countryList}</div>
              )}
              <Link
                href="/destinations"
                className="mt-5 flex items-center justify-between border-t border-border pt-4 text-sm font-semibold text-destination-menu-foreground transition-colors hover:opacity-70"
              >
                View All Destinations <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

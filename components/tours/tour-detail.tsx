"use client";

import { Check, ChevronDown, Share2, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------------- section tabs */

/** Sticky tabs under the header; highlights the section you're reading. */
export function TourSectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  const { t } = useLanguage();
  const [active, setActive] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const elements = sections.map((section) => document.getElementById(section.id)).filter(Boolean) as HTMLElement[];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-140px 0px -55% 0px" }
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label={t("Tour sections")}
      className="sticky top-16 z-30 -mx-6 border-b border-border bg-background/90 px-6 backdrop-blur-xl sm:mx-0 sm:px-0"
    >
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sections.map((section) => (
          <li key={section.id} className="shrink-0">
            <a
              href={`#${section.id}`}
              onClick={() => setActive(section.id)}
              aria-current={active === section.id ? "location" : undefined}
              className={cn(
                "relative block px-3 py-3.5 text-sm font-medium transition-colors",
                active === section.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t(section.label)}
              <span
                className={cn(
                  "absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-foreground transition-opacity",
                  active === section.id ? "opacity-100" : "opacity-0"
                )}
              />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* --------------------------------------------------------- read more text */

export function ExpandableText({ text }: { text: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const long = text.length > 420;
  return (
    <div>
      <p
        className={cn("whitespace-pre-line leading-relaxed text-muted-foreground", long && !open && "line-clamp-5")}
      >
        {t(text)}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="mt-2 inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4 hover:text-primary"
        >
          {open ? t("Show less") : t("Read more")}
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- itinerary */

export function TourItinerary({ days }: { days: { id: string; dayNumber: number; title: string; description: string }[] }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState<Set<string>>(() => new Set(days.slice(0, 1).map((day) => day.id)));
  const allOpen = open.size === days.length;

  function toggle(id: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl">{t("Itinerary")}</h2>
        {days.length > 1 && (
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(days.map((day) => day.id)))}
            className="text-sm font-semibold underline underline-offset-4 hover:text-primary"
          >
            {allOpen ? t("Collapse all") : t("Expand all")}
          </button>
        )}
      </div>
      <ol className="mt-5">
        {days.map((day, index) => {
          const expanded = open.has(day.id);
          const last = index === days.length - 1;
          return (
            <li key={day.id} className="relative flex gap-4">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    "z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors",
                    expanded ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
                  )}
                >
                  {day.dayNumber}
                </span>
                {!last && <span className="w-0.5 flex-1 bg-border" aria-hidden="true" />}
              </div>
              <div className={cn("min-w-0 flex-1", !last && "pb-4")}>
                <button
                  type="button"
                  onClick={() => toggle(day.id)}
                  aria-expanded={expanded}
                  className="flex w-full items-start justify-between gap-3 rounded-lg py-1.5 text-left"
                >
                  <span>
                    <span className="block text-xs font-semibold uppercase tracking-wide text-primary">
                      {t("Day")} {day.dayNumber}
                    </span>
                    <span className="mt-0.5 block font-display text-lg leading-snug">{day.title}</span>
                  </span>
                  <ChevronDown className={cn("mt-4 h-5 w-5 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                </button>
                <div className={cn("grid transition-all duration-300", expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                  <p className="overflow-hidden text-sm leading-relaxed text-muted-foreground">
                    <span className="block pb-2 pt-1">{t(day.description)}</span>
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ----------------------------------------------------------------- reviews */

export type PublicReview = {
  id: string;
  name: string;
  country: string | null;
  rating: number;
  title: string;
  comment: string;
  date: string;
};

function Stars({ rating, size = "h-3.5 w-3.5" }: { rating: number; size?: string }) {
  return (
    <span className="flex gap-0.5" aria-label={`${rating} / 5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={cn(size, i < Math.round(rating) ? "fill-sand text-sand" : "fill-border text-border")} aria-hidden="true" />
      ))}
    </span>
  );
}

export function TourReviews({ reviews, average }: { reviews: PublicReview[]; average: number }) {
  const { t, locale } = useLanguage();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? reviews : reviews.slice(0, 4);
  const counts = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: reviews.filter((review) => review.rating === stars).length }));
  const dateFormat = new Intl.DateTimeFormat(locale === "km" ? "km-KH" : "en-US", { month: "long", year: "numeric" });

  return (
    <section id="reviews" className="scroll-mt-32">
      <h2 className="font-display text-2xl">{t("Traveler reviews")}</h2>

      {reviews.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center">
          <Star className="mx-auto h-7 w-7 text-sand" />
          <p className="mt-2 font-medium">{t("No reviews yet")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("Be the first to book and share your experience.")}</p>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-6 rounded-2xl border border-border bg-card p-5 sm:grid-cols-[auto_1fr] sm:items-center sm:p-6">
            <div className="text-center sm:border-r sm:border-border sm:pr-8">
              <p className="font-display text-5xl leading-none">{average.toFixed(1)}</p>
              <div className="mt-2 flex justify-center">
                <Stars rating={average} size="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {reviews.length} {reviews.length === 1 ? t("review") : t("reviews")}
              </p>
            </div>
            <ul className="space-y-1.5">
              {counts.map(({ stars, count }) => (
                <li key={stars} className="flex items-center gap-3 text-xs">
                  <span className="w-3 text-right font-medium">{stars}</span>
                  <Star className="h-3 w-3 fill-sand text-sand" aria-hidden="true" />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                    <span className="block h-full rounded-full bg-sand" style={{ width: `${(count / reviews.length) * 100}%` }} />
                  </span>
                  <span className="w-6 text-right tabular-nums text-muted-foreground">{count}</span>
                </li>
              ))}
            </ul>
          </div>

          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {shown.map((review) => (
              <li key={review.id} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {review.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{review.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[review.country, dateFormat.format(new Date(review.date))].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <Stars rating={review.rating} />
                </div>
                {review.title && <p className="mt-2 font-medium">{review.title}</p>}
                <p className="mt-1.5 line-clamp-6 text-sm leading-relaxed text-muted-foreground">{t(review.comment)}</p>
              </li>
            ))}
          </ul>
          {reviews.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="mt-5 rounded-full border border-foreground px-5 py-2.5 text-sm font-semibold transition hover:bg-foreground hover:text-background"
            >
              {showAll ? t("Show fewer reviews") : `${t("Show all")} ${reviews.length} ${t("reviews")}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------- share */

export function ShareButton({ title }: { title: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href.split("#")[0];
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(t("Link copied"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("Could not copy the link."));
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium underline-offset-4 transition hover:bg-secondary"
    >
      {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
      <span className="hidden sm:inline">{t("Share")}</span>
    </button>
  );
}

"use client";

import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useLanguage } from "@/lib/language";
import { formatCurrency } from "@/lib/utils";

export type SpotlightSlide = {
  slug: string;
  name: string;
  country: string;
  image: string;
  description: string;
  attractions: string[];
  tourCount: number;
  fromPrice: number | null;
};

const INTERVAL_MS = 6500;

/**
 * Full-width cinematic slideshow: each photo slowly zooms (Ken Burns) and the
 * slides advance on their own. Pauses on hover/focus, honours reduced motion,
 * and has visible pause, previous/next and dot controls.
 */
export function SpotlightCarousel({ slides }: { slides: SpotlightSlide[] }) {
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);

  const go = useCallback((next: number) => setIndex((next + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
  }, []);

  useEffect(() => {
    if (paused || hovering || slides.length < 2) return;
    const timer = window.setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, hovering, go, slides.length]);

  if (slides.length === 0) return null;
  const slide = slides[index];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("Destination spotlight")}
      className="relative isolate h-[34rem] overflow-hidden rounded-[2rem] bg-ink text-white sm:h-[38rem]"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={() => setHovering(false)}
    >
      {slides.map((s, i) => (
        <div
          key={s.slug}
          aria-hidden={i !== index}
          className={`absolute inset-0 -z-10 transition-opacity duration-1000 ${i === index ? "opacity-100" : "opacity-0"}`}
        >
          <Image
            src={s.image}
            alt=""
            fill
            sizes="(min-width: 1280px) 1200px, 100vw"
            priority={i === 0}
            className={`object-cover ${i === index && !paused ? "animate-ken-burns" : ""}`}
          />
        </div>
      ))}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-black/60 to-transparent" />

      <div className="flex h-full flex-col justify-end p-7 sm:p-12 lg:max-w-2xl" aria-live="polite">
        <p className="text-sm font-medium text-white/70">{t("Destination spotlight")}</p>
        <p className="mt-4 flex items-center gap-1.5 text-sm text-white/80">
          <MapPin className="h-4 w-4" /> {slide.country}
        </p>
        <h2 className="mt-1 font-display text-4xl font-semibold sm:text-6xl">{slide.name}</h2>
        <p className="mt-4 line-clamp-2 max-w-xl text-white/85 sm:text-lg">{slide.description}</p>
        {slide.attractions.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {slide.attractions.map((attraction) => (
              <li key={attraction} className="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs backdrop-blur">
                {attraction}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <Link
            href={`/destinations/${slide.slug}`}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-sunset px-7 text-sm font-semibold text-sunset-foreground transition hover:-translate-y-0.5"
          >
            {t("Explore")} {slide.name} <ArrowRight className="h-4 w-4" />
          </Link>
          {slide.fromPrice != null && (
            <p className="text-sm text-white/80">
              {t("From")} <span className="font-semibold text-white">{formatCurrency(slide.fromPrice)}</span> · {slide.tourCount}{" "}
              {t(slide.tourCount === 1 ? "tour" : "tours")}
            </p>
          )}
        </div>
      </div>

      {slides.length > 1 && (
        <div className="absolute bottom-7 right-7 flex items-center gap-2 sm:bottom-12 sm:right-12">
          <div className="mr-2 hidden items-center gap-1.5 sm:flex">
            {slides.map((s, i) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => go(i)}
                aria-label={`${t("Show")} ${s.name}`}
                aria-current={i === index}
                className="flex h-11 items-center px-0.5"
              >
                <span className={`block h-1.5 rounded-full transition-all ${i === index ? "w-8 bg-white" : "w-3 bg-white/40 hover:bg-white/70"}`} />
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(index - 1)} aria-label={t("Previous destination")} className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/20 backdrop-blur transition hover:bg-white/20">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={t(paused ? "Play slideshow" : "Pause slideshow")} className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/20 backdrop-blur transition hover:bg-white/20">
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button type="button" onClick={() => go(index + 1)} aria-label={t("Next destination")} className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/20 backdrop-blur transition hover:bg-white/20">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </section>
  );
}

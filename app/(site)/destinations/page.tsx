import {
  ArrowRight,
  Building2,
  Footprints,
  Gem,
  Landmark,
  Mountain,
  PawPrint,
  Search,
  Ship,
  TreePalm,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { DestinationGrid } from "@/components/destinations/destination-grid";
import { HeroVideoReel } from "@/components/destinations/hero-video-reel";
import { SpotlightCarousel } from "@/components/destinations/spotlight-carousel";
import { Reveal, StaggerCard, StaggerGrid } from "@/components/motion/reveal";
import { NewsletterForm } from "@/components/travel-guides/newsletter-form";
import { LocalizedText } from "@/lib/language";
import { getAllCountries, getFilteredDestinations } from "@/lib/queries";
import { getDestinationsPageExtras } from "@/lib/queries-destinations-page";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Destinations",
  description: "Explore destinations around the world by region, travel style, price and trip length.",
};

const heroClips = [
  "/videos/destinations/clip-1.mp4",
  "/videos/destinations/clip-2.mp4",
  "/videos/destinations/clip-3.mp4",
  "/videos/destinations/clip-4.mp4",
];

const styleMeta:Record<string, { label: string; icon: typeof Mountain }> = {
  ADVENTURE: { label: "Adventure", icon: Mountain },
  CULTURAL: { label: "Culture", icon: Landmark },
  BEACH: { label: "Beach", icon: TreePalm },
  WILDLIFE: { label: "Wildlife", icon: PawPrint },
  CITY: { label: "City breaks", icon: Building2 },
  CRUISE: { label: "Cruises", icon: Ship },
  FOOD: { label: "Food", icon: UtensilsCrossed },
  LUXURY: { label: "Luxury", icon: Gem },
  FAMILY: { label: "Family", icon: Users },
  TREKKING: { label: "Trekking", icon: Footprints },
};

type SearchParams = { q?: string; country?: string; region?: string; minPrice?: string; maxPrice?: string; duration?: string };

export default async function DestinationsPage({ searchParams }: { searchParams: SearchParams }) {
  const [destinations, countries, extras] = await Promise.all([
    getFilteredDestinations({
      q: searchParams.q,
      country: searchParams.country,
      region: searchParams.region,
      minPrice: searchParams.minPrice ? Number(searchParams.minPrice) : undefined,
      maxPrice: searchParams.maxPrice ? Number(searchParams.maxPrice) : undefined,
      duration: searchParams.duration,
    }),
    getAllCountries(),
    getDestinationsPageExtras(),
  ]);

  const activeRegion = extras.regions.find((r) => r.slug === searchParams.region);
  const filtered = Boolean(searchParams.q || searchParams.country || searchParams.region || searchParams.minPrice || searchParams.maxPrice || searchParams.duration);
  const gridItems = destinations.map((d) => ({
    id: d.id,
    slug: d.slug,
    name: d.name,
    countryName: d.country.name,
    image: d.heroImage,
    tourCount: d._count.tours,
  }));

  return (
    <>
      {/* 1. Video hero */}
      <section className="relative isolate flex min-h-[92vh] items-end overflow-hidden bg-ink pb-16 pt-40 text-white">
        <HeroVideoReel sources={heroClips} clipSeconds={5} poster="/images/about-hero.png" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/40 to-black/20" />
        <div className="container">
          <Reveal className="max-w-3xl">
            <p className="text-sm font-medium text-white/70">
              <LocalizedText text="Destinations" />
            </p>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.05] sm:text-7xl">
              <LocalizedText text="Where will you go next?" />
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">
              <LocalizedText text="Glaciers, rainforests, ancient cities and island lagoons — every destination comes with tours led by people who know it best." />
            </p>
          </Reveal>

          <form action="/destinations#results" method="get" className="surface-light mt-9 flex max-w-xl flex-col gap-2 rounded-2xl bg-white/95 p-2 shadow-2xl sm:flex-row">
            <label htmlFor="hero-country" className="sr-only">
              <LocalizedText text="Choose a country" />
            </label>
            <select
              id="hero-country"
              name="country"
              defaultValue={searchParams.country ?? ""}
              className="h-12 shrink-0 rounded-xl bg-transparent px-4 text-sm text-ink outline-none sm:flex-1"
            >
              <option value="">
                <LocalizedText text="All countries" />
              </option>
              {countries.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-sunset px-6 text-sm font-semibold text-sunset-foreground">
              <Search className="h-4 w-4" /> <LocalizedText text="Find destinations" />
            </button>
          </form>

          <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <dd className="font-display text-3xl font-semibold">{extras.destinationTotal}</dd>
              <dt className="text-sm text-white/70"><LocalizedText text="Destinations" /></dt>
            </div>
            <div>
              <dd className="font-display text-3xl font-semibold">{extras.countryTotal}</dd>
              <dt className="text-sm text-white/70"><LocalizedText text="Countries with tours" /></dt>
            </div>
            <div>
              <dd className="font-display text-3xl font-semibold">{extras.regions.length}</dd>
              <dt className="text-sm text-white/70"><LocalizedText text="Regions" /></dt>
            </div>
          </dl>
        </div>
      </section>

      {/* 2. Regions */}
      {extras.regions.length > 0 && (
        <section className="container py-20">
          <Reveal className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl"><LocalizedText text="Explore by region" /></h2>
              <p className="mt-2 text-muted-foreground"><LocalizedText text="Pick a part of the world to see its destinations." /></p>
            </div>
          </Reveal>
          <StaggerGrid className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
            {extras.regions.map((region) => (
              <StaggerCard key={region.slug}>
                <Link
                  href={`/destinations?region=${region.slug}#results`}
                  aria-current={region.slug === searchParams.region ? "page" : undefined}
                  className={cn(
                    "group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-secondary shadow-md transition hover:-translate-y-1 hover:shadow-xl",
                    region.slug === searchParams.region && "ring-4 ring-sunset ring-offset-2 ring-offset-background"
                  )}
                >
                  {region.image && (
                    <Image src={region.image} alt="" fill sizes="(min-width: 1024px) 20vw, 50vw" className="object-cover transition duration-700 group-hover:scale-110" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <h3 className="font-display text-lg leading-tight">{region.name}</h3>
                    <p className="mt-0.5 text-xs text-white/80">
                      {region.destinationCount} <LocalizedText text={region.destinationCount === 1 ? "destination" : "destinations"} />
                    </p>
                  </div>
                </Link>
              </StaggerCard>
            ))}
          </StaggerGrid>
        </section>
      )}

      {/* 3. Spotlight slideshow */}
      {extras.spotlight.length > 0 && (
        <div className="container">
          <Reveal>
            <SpotlightCarousel slides={extras.spotlight} />
          </Reveal>
        </div>
      )}

      {/* 4. Travel styles */}
      {extras.styles.length > 0 && (
        <section className="container py-20">
          <Reveal className="text-center">
            <h2 className="font-display text-3xl sm:text-4xl"><LocalizedText text="Travel your way" /></h2>
            <p className="mt-2 text-muted-foreground"><LocalizedText text="Choose the kind of trip that suits you." /></p>
          </Reveal>
          <StaggerGrid className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-3">
            {extras.styles.map(({ type, count }) => {
              const meta = styleMeta[type];
              if (!meta) return null;
              const Icon = meta.icon;
              return (
                <StaggerCard key={type}>
                  <Link
                    href={`/tours?tourType=${type}`}
                    className="group flex items-center gap-3 rounded-full border border-border bg-card py-2 pl-2 pr-5 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-sm font-semibold"><LocalizedText text={meta.label} /></span>
                    <span className="text-xs text-muted-foreground">{count}</span>
                  </Link>
                </StaggerCard>
              );
            })}
          </StaggerGrid>
        </section>
      )}

      {/* 5. All destinations with filters */}
      <section id="results" className="scroll-mt-24 bg-secondary/40 py-20">
        <div className="container">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl">
                {searchParams.q ? (
                  <>
                    <LocalizedText text="Results for" /> “{searchParams.q}”
                  </>
                ) : activeRegion ? (
                  activeRegion.name
                ) : (
                  <LocalizedText text="All destinations" />
                )}
              </h2>
              <p className="mt-2 text-muted-foreground">
                {destinations.length} <LocalizedText text={destinations.length === 1 ? "destination" : "destinations"} />
              </p>
            </div>
            {filtered && (
              <Link href="/destinations#results" className="text-sm font-medium text-primary hover:underline">
                <LocalizedText text="Clear filters" />
              </Link>
            )}
          </div>

          <form action="/destinations#results" method="get" className="mt-8 grid grid-cols-2 gap-3 rounded-2xl border border-border bg-card p-4 lg:flex lg:flex-wrap">
            {searchParams.region && <input type="hidden" name="region" value={searchParams.region} />}
            <label className="col-span-2 flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-input bg-background px-3 lg:h-10">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                name="q"
                type="search"
                aria-label="Search destinations"
                placeholder="Search by name or country"
                defaultValue={searchParams.q ?? ""}
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>
            <select name="country" aria-label="Country" defaultValue={searchParams.country ?? ""} className="col-span-2 h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm min-[400px]:col-span-1 lg:h-10 lg:w-auto">
              <option value=""><LocalizedText text="All countries" /></option>
              {countries.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select name="duration" aria-label="Duration" defaultValue={searchParams.duration ?? ""} className="col-span-2 h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm min-[400px]:col-span-1 lg:h-10 lg:w-auto">
              <option value=""><LocalizedText text="Any duration" /></option>
              <option value="1-3"><LocalizedText text="1–3 days" /></option>
              <option value="4-7"><LocalizedText text="4–7 days" /></option>
              <option value="8-"><LocalizedText text="8+ days" /></option>
            </select>
            <label className="col-span-2 flex h-11 items-center gap-2 rounded-lg border border-input bg-background px-3 text-xs text-muted-foreground min-[400px]:col-span-1 lg:h-10">
              <LocalizedText text="Min price ($)" />
              <input name="minPrice" type="number" min={0} defaultValue={searchParams.minPrice ?? ""} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none lg:w-16 lg:flex-none" />
            </label>
            <label className="col-span-2 flex h-11 items-center gap-2 rounded-lg border border-input bg-background px-3 text-xs text-muted-foreground min-[400px]:col-span-1 lg:h-10">
              <LocalizedText text="Max price ($)" />
              <input name="maxPrice" type="number" min={0} defaultValue={searchParams.maxPrice ?? ""} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none lg:w-16 lg:flex-none" />
            </label>
            <button type="submit" className="col-span-2 h-11 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground lg:h-10">
              <LocalizedText text="Apply filters" />
            </button>
          </form>

          <div className="mt-10">
            {gridItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card py-20 text-center">
                <p className="font-display text-xl"><LocalizedText text="No destinations match those filters" /></p>
                <p className="mt-2 text-sm text-muted-foreground">
                  <LocalizedText text={searchParams.q ? "Check the spelling, or search tours instead." : "Try widening your price range or duration."} />
                </p>
                {searchParams.q && (
                  <Link href={`/tours?q=${encodeURIComponent(searchParams.q)}`} className="mt-4 inline-flex text-sm font-medium text-primary hover:underline">
                    <LocalizedText text="Search tours for" /> “{searchParams.q}” →
                  </Link>
                )}
              </div>
            ) : (
              <DestinationGrid key={JSON.stringify(searchParams)} destinations={gridItems} />
            )}
          </div>
        </div>
      </section>

      {/* 6. Newsletter */}
      <section className="container py-20">
        <Reveal>
          <div className="grid gap-8 rounded-3xl bg-ink px-8 py-12 text-white dark:ring-1 dark:ring-white/10 sm:px-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <p className="text-sm font-medium text-white/70"><LocalizedText text="Travel inspiration" /></p>
              <h2 className="mt-2 font-display text-3xl"><LocalizedText text="New destinations, straight to your inbox." /></h2>
              <p className="mt-2 text-white/75"><LocalizedText text="Seasonal ideas and special offers. No spam, unsubscribe any time." /></p>
            </div>
            <NewsletterForm />
          </div>
        </Reveal>
        <p className="mt-6 text-center">
          <Link href="/tours" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            <LocalizedText text="Or browse all tours" /> <ArrowRight className="h-4 w-4" />
          </Link>
        </p>
      </section>
    </>
  );
}

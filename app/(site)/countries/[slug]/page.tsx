import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DestinationCard } from "@/components/destinations/destination-card";
import { TourCard } from "@/components/tours/tour-card";
import { getCurrentUser } from "@/lib/authz";
import { getCountryBySlug, withRating } from "@/lib/queries";
import { getFavoriteTourIds } from "@/lib/queries-account";
import { LocalizedText } from "@/lib/language";
import { getTourCardPricing } from "@/lib/tour-pricing";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const country = await getCountryBySlug(params.slug);
  if (!country) return {};
  return {
    title: country.name,
    description: country.description.slice(0, 155),
    openGraph: { images: [country.heroImage] },
  };
}

export default async function CountryDetailPage({ params }: { params: { slug: string } }) {
  const country = await getCountryBySlug(params.slug);
  if (!country) notFound();
  const user = await getCurrentUser();
  const favoriteIds = user ? await getFavoriteTourIds(user.id, country.tours.map((tour) => tour.id)) : new Set<string>();

  return (
    <div>
      <section className="relative isolate flex h-[64vh] min-h-[460px] items-end overflow-hidden">
        <Image src={country.heroImage} alt={country.name} fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(180_62%_10%)] via-[hsl(180_62%_10%)]/35 to-black/20" />
        <div className="container relative z-10 pb-14 text-white">
          <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-sm text-white/70">
            <Link href="/" className="hover:text-white"><LocalizedText text="Home" /></Link>
            <span aria-hidden="true">/</span>
            <Link href="/destinations" className="hover:text-white"><LocalizedText text="Destinations" /></Link>
          </nav>
          <p className="text-sm font-medium text-white/70">{country.continent}</p>
          <h1 className="mt-3 font-display text-5xl leading-none sm:text-7xl">{country.name}</h1>
        </div>
      </section>

      <div className="container grid gap-16 py-16 lg:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="font-display text-2xl"><LocalizedText text="About" /> {country.name}</h2>
          <p className="container-prose mt-4 leading-relaxed text-muted-foreground"><LocalizedText text={country.description} /></p>

          {country.destinations.length > 0 && (
            <div className="mt-16">
              <h2 className="font-display text-2xl"><LocalizedText text="Popular destinations" /></h2>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {country.destinations.map((d) => (
                  <DestinationCard
                    key={d.id}
                    slug={d.slug}
                    name={d.name}
                    countryName={country.name}
                    image={d.heroImage}
                    tourCount={d._count.tours}
                  />
                ))}
              </div>
            </div>
          )}

          {country.tours.length > 0 && (
            <div className="mt-16">
              <h2 className="font-display text-2xl"><LocalizedText text="Available tours" /></h2>
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {country.tours.map((t) => {
                  const { rating, reviewCount } = withRating(t);
                  return (
                    <TourCard
                      key={t.id}
                      slug={t.slug}
                      title={t.title}
                      image={t.images[0]?.url}
                      destinationName={t.destination.name}
                      countryName={country.name}
                      durationDays={t.durationDays}
                      {...getTourCardPricing(t.price, t.tourDates)}
                      rating={rating}
                      reviewCount={reviewCount}
                      isFavorite={favoriteIds.has(t.id)}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <aside className="h-fit rounded-2xl border border-border bg-card p-6">
          <h3 className="font-display text-lg"><LocalizedText text="Travel information" /></h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between border-b border-border pb-3">
              <dt className="text-muted-foreground"><LocalizedText text="Currency" /></dt>
              <dd className="font-medium">{country.currency ?? "—"}</dd>
            </div>
            <div className="flex justify-between border-b border-border pb-3">
              <dt className="text-muted-foreground"><LocalizedText text="Language" /></dt>
              <dd className="font-medium">{country.language ?? "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground"><LocalizedText text="Best time to visit" /></dt>
              <dd className="text-right font-medium">{country.bestTimeToVisit ?? "—"}</dd>
            </div>
          </dl>
          <Link href="/tours" className="mt-6 block text-center text-sm font-medium text-primary hover:underline">
            <LocalizedText text="Browse all tours" /> →
          </Link>
        </aside>
      </div>
    </div>
  );
}

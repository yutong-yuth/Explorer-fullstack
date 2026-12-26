import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TourCard } from "@/components/tours/tour-card";
import { getCurrentUser } from "@/lib/authz";
import { getDestinationBySlug, withRating } from "@/lib/queries";
import { getFavoriteTourIds } from "@/lib/queries-account";
import { LocalizedText } from "@/lib/language";
import { getTourCardPricing } from "@/lib/tour-pricing";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const destination = await getDestinationBySlug(params.slug);
  if (!destination) return {};
  return {
    title: destination.name,
    description: destination.description.slice(0, 155),
    openGraph: { images: [destination.heroImage] },
  };
}

export default async function DestinationDetailPage({ params }: { params: { slug: string } }) {
  const destination = await getDestinationBySlug(params.slug);
  if (!destination) notFound();
  const user = await getCurrentUser();
  const favoriteIds = user ? await getFavoriteTourIds(user.id, destination.tours.map((tour) => tour.id)) : new Set<string>();

  // Attractions are names; skip anything pasted in by mistake, like image links.
  const attractionNames = destination.attractions.filter((a) => a.trim() && !/^(https?:)?\/\//i.test(a.trim()));

  return (
    <div>
      <section className="relative isolate flex h-[64vh] min-h-[460px] items-end overflow-hidden">
        <Image src={destination.heroImage} alt={destination.name} fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(180_62%_10%)] via-[hsl(180_62%_10%)]/35 to-black/20" />
        <div className="container relative z-10 pb-14 text-white">
          <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-sm text-white/70">
            <Link href="/" className="hover:text-white"><LocalizedText text="Home" /></Link>
            <span aria-hidden="true">/</span>
            <Link href="/destinations" className="hover:text-white"><LocalizedText text="Destinations" /></Link>
            <span aria-hidden="true">/</span>
            <Link href={`/countries/${destination.country.slug}`} className="hover:text-white">{destination.country.name}</Link>
          </nav>
          <p className="flex items-center gap-1.5 text-sm font-medium text-white/70">
            <MapPin className="h-4 w-4" /> {destination.country.name}
          </p>
          <h1 className="mt-3 font-display text-5xl leading-none sm:text-7xl">{destination.name}</h1>
        </div>
      </section>

      <div className="container grid gap-16 py-16 lg:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="font-display text-2xl"><LocalizedText text="About" /> {destination.name}</h2>
          <p className="container-prose mt-4 leading-relaxed text-muted-foreground"><LocalizedText text={destination.description} /></p>

          {destination.tours.length > 0 && (
            <div className="mt-16">
              <h2 className="font-display text-2xl"><LocalizedText text="Available tours" /></h2>
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {destination.tours.map((t) => {
                  const { rating, reviewCount } = withRating(t);
                  return (
                    <TourCard
                      key={t.id}
                      slug={t.slug}
                      title={t.title}
                      image={t.images[0]?.url}
                      destinationName={destination.name}
                      countryName={destination.country.name}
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

        {attractionNames.length > 0 && (
          <aside className="h-fit rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-lg"><LocalizedText text="Popular attractions" /></h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {attractionNames.map((a) => (
                <li key={a} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  {a}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}

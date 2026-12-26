import { CalendarDays, Check, ChevronRight, Clock, Compass, ExternalLink, MapPin, Star, Users, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BookingWidget, MobileBookingBar } from "@/components/booking/booking-widget";
import { TourDateAvailability, TourDateSelectionProvider, type TourDateOption } from "@/components/booking/tour-date-availability";
import { FavoriteButton } from "@/components/tours/favorite-button";
import { TourCard } from "@/components/tours/tour-card";
import {
  ExpandableText,
  ShareButton,
  TourItinerary,
  TourReviews,
  TourSectionNav,
  type PublicReview,
} from "@/components/tours/tour-detail";
import { TourGallery } from "@/components/tours/tour-gallery";
import { getCurrentUser } from "@/lib/authz";
import { LocalizedText } from "@/lib/language";
import { getRelatedTours, getTourBySlug } from "@/lib/queries";
import { getFavoriteTourIds } from "@/lib/queries-account";
import { activeSpecialPrice, getTourCardPricing } from "@/lib/tour-pricing";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const tour = await getTourBySlug(params.slug);
  if (!tour) return {};
  return {
    title: tour.title,
    description: tour.summary,
    openGraph: { images: tour.images.map((i) => i.url) },
  };
}

const typeLabel = (type: string) => type.charAt(0) + type.slice(1).toLowerCase();

export default async function TourDetailPage({ params }: { params: { slug: string } }) {
  const tour = await getTourBySlug(params.slug);
  if (!tour) notFound();

  const related = await getRelatedTours(tour.id, tour.destinationId);
  const user = await getCurrentUser();
  const favoriteIds = user
    ? await getFavoriteTourIds(user.id, [tour.id, ...related.map((relatedTour) => relatedTour.id)])
    : new Set<string>();

  const tourDates: TourDateOption[] = tour.tourDates.map((date) => ({
    id: date.id,
    startDate: date.startDate.toISOString(),
    endDate: date.endDate.toISOString(),
    availableSlots: date.availableSlots,
    bookedSlots: date.bookedSlots,
    specialPrice: activeSpecialPrice(date),
  }));
  const nextOpen = tourDates.find((date) => date.availableSlots > date.bookedSlots);
  const initialDate = nextOpen ?? tourDates[0];

  // Reviewers choose the name shown and whether their country appears.
  const reviews: PublicReview[] = tour.reviews.map((review) => ({
    id: review.id,
    name: review.displayName?.trim() || "Explore traveler",
    country: review.showCountry ? review.user.nationality : null,
    rating: review.rating,
    title: review.title,
    comment: review.comment,
    date: (review.reviewedAt ?? review.createdAt).toISOString(),
  }));

  const sections = [
    { id: "overview", label: "Overview" },
    ...(tour.itinerary.length ? [{ id: "itinerary", label: "Itinerary" }] : []),
    ...(tour.included.length || tour.excluded.length ? [{ id: "included", label: "What's included" }] : []),
    { id: "meeting-point", label: "Meeting point" },
    { id: "dates", label: "Dates" },
    { id: "reviews", label: "Reviews" },
  ];

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${tour.meetingPoint}, ${tour.destination.name}, ${tour.country.name}`
  )}`;
  const nextDateLabel = nextOpen
    ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(nextOpen.startDate))
    : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: tour.title,
    description: tour.summary,
    touristType: tour.tourType,
    offers: { "@type": "Offer", priceCurrency: "USD", price: (tour.price / 100).toFixed(2) },
    aggregateRating: tour.reviewCount > 0 ? { "@type": "AggregateRating", ratingValue: tour.rating, reviewCount: tour.reviewCount } : undefined,
  };

  const facts = [
    { icon: Clock, label: "Duration", value: `${tour.durationDays} ${tour.durationDays === 1 ? "day" : "days"}` },
    { icon: Users, label: "Group size", value: `Up to ${tour.maxTravelers}` },
    { icon: CalendarDays, label: "Next departure", value: nextDateLabel ?? "To be announced" },
    { icon: Compass, label: "Tour style", value: typeLabel(tour.tourType) },
  ];

  return (
    <div className="container pb-28 pt-16 md:pt-24 lg:pb-16">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-4 hidden text-sm text-muted-foreground md:block">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link href="/" className="hover:text-foreground hover:underline"><LocalizedText text="Home" /></Link></li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li><Link href="/tours" className="hover:text-foreground hover:underline"><LocalizedText text="Tours" /></Link></li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li><Link href={`/countries/${tour.country.slug}`} className="hover:text-foreground hover:underline">{tour.country.name}</Link></li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li><Link href={`/destinations/${tour.destination.slug}`} className="hover:text-foreground hover:underline">{tour.destination.name}</Link></li>
        </ol>
      </nav>

      <TourDateSelectionProvider initialDateId={initialDate?.id ?? ""}>
        {/* title (above the photos on desktop, below on phones) */}
        <header className="hidden md:block">
          <TitleBlock tour={tour} favorited={favoriteIds.has(tour.id)} />
        </header>

        <div className="mt-0 md:mt-5">
          <TourGallery images={tour.images.map((i) => ({ url: i.url, alt: i.alt }))} title={tour.title} />
        </div>

        <div className="mt-5 md:hidden">
          <TitleBlock tour={tour} favorited={favoriteIds.has(tour.id)} />
        </div>

        <div className="mt-6 grid gap-10 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_380px] xl:gap-14">
          <div className="min-w-0">
            {/* key facts */}
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground"><LocalizedText text={label} /></dt>
                    <dd className="truncate text-sm font-semibold"><LocalizedText text={value} /></dd>
                  </div>
                </div>
              ))}
            </dl>

            <div className="mt-8">
              <TourSectionNav sections={sections} />
            </div>

            <div className="space-y-12 pt-8">
              <section id="overview" className="scroll-mt-32">
                <h2 className="font-display text-2xl"><LocalizedText text="About this tour" /></h2>
                {/* The summary is often just the description's first sentence; don't say it twice. */}
                {tour.summary && !tour.description.trim().startsWith(tour.summary.trim().slice(0, 40)) && (
                  <p className="mt-3 text-lg leading-relaxed text-foreground/90"><LocalizedText text={tour.summary} /></p>
                )}
                <div className="mt-3">
                  <ExpandableText text={tour.description} />
                </div>
              </section>

              {tour.itinerary.length > 0 && (
                <section id="itinerary" className="scroll-mt-32">
                  <TourItinerary
                    days={tour.itinerary.map((item) => ({
                      id: item.id,
                      dayNumber: item.dayNumber,
                      title: item.title,
                      description: item.description,
                    }))}
                  />
                </section>
              )}

              {(tour.included.length > 0 || tour.excluded.length > 0) && (
                <section id="included" className="scroll-mt-32">
                  <h2 className="font-display text-2xl"><LocalizedText text="What's included" /></h2>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-emerald-600/20 bg-emerald-500/[0.04] p-5">
                      <h3 className="font-semibold"><LocalizedText text="Included" /></h3>
                      <ul className="mt-3 space-y-2.5 text-sm">
                        {tour.included.map((item) => (
                          <li key={item} className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                            <LocalizedText text={item} />
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-2xl border border-border bg-card p-5">
                      <h3 className="font-semibold"><LocalizedText text="Not included" /></h3>
                      <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
                        {tour.excluded.map((item) => (
                          <li key={item} className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                              <X className="h-3 w-3" strokeWidth={3} />
                            </span>
                            <LocalizedText text={item} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              )}

              <section id="meeting-point" className="scroll-mt-32">
                <h2 className="font-display text-2xl"><LocalizedText text="Meeting point" /></h2>
                <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sunset/10 text-sunset">
                    <MapPin className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-relaxed"><LocalizedText text={tour.meetingPoint} /></p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tour.destination.name}, {tour.country.name}
                    </p>
                  </div>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-medium transition hover:bg-secondary"
                  >
                    <LocalizedText text="Open in Maps" /> <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </section>

              <TourDateAvailability dates={tourDates} basePrice={tour.price} durationDays={tour.durationDays} />

              <TourReviews reviews={reviews} average={tour.rating} />
            </div>
          </div>

          {/* booking card: beside the content on desktop; phones use the bar + sheet */}
          <aside id="booking-widget" className="hidden lg:block">
            <div className="sticky top-24">
              <BookingWidget tourSlug={tour.slug} basePrice={tour.price} maxTravelers={tour.maxTravelers} dates={tourDates} />
            </div>
          </aside>
        </div>

        <MobileBookingBar tourTitle={tour.title} tourSlug={tour.slug} basePrice={tour.price} maxTravelers={tour.maxTravelers} dates={tourDates} />
      </TourDateSelectionProvider>

      {related.length > 0 && (
        <section className="mt-20 border-t border-border pt-12">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl"><LocalizedText text="You might also like" /></h2>
            <Link href={`/destinations/${tour.destination.slug}`} className="hidden text-sm font-semibold underline underline-offset-4 hover:text-primary sm:inline">
              <LocalizedText text="More in" /> {tour.destination.name}
            </Link>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((t) => (
              <TourCard
                key={t.id}
                slug={t.slug}
                title={t.title}
                image={t.images[0]?.url}
                destinationName={t.destination.name}
                countryName={t.country.name}
                durationDays={t.durationDays}
                {...getTourCardPricing(t.price, t.tourDates)}
                rating={t.rating}
                reviewCount={t.reviewCount}
                isFavorite={favoriteIds.has(t.id)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TitleBlock({
  tour,
  favorited,
}: {
  tour: NonNullable<Awaited<ReturnType<typeof getTourBySlug>>>;
  favorited: boolean;
}) {
  return (
    <div>
      <h1 className="font-display text-[1.75rem] leading-tight sm:text-4xl">{tour.title}</h1>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <a href="#reviews" className="inline-flex items-center gap-1 font-medium hover:underline">
            <Star className="h-4 w-4 fill-sand text-sand" aria-hidden="true" />
            {tour.rating > 0 ? tour.rating.toFixed(1) : <LocalizedText text="New" />}
            {tour.reviewCount > 0 && (
              <span className="font-normal text-muted-foreground underline underline-offset-2">
                ({tour.reviewCount} <LocalizedText text={tour.reviewCount === 1 ? "review" : "reviews"} />)
              </span>
            )}
          </a>
          <span className="text-muted-foreground" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <MapPin className="h-4 w-4" aria-hidden="true" /> {tour.destination.name}, {tour.country.name}
          </span>
          <span className="text-muted-foreground" aria-hidden="true">·</span>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">
            <LocalizedText text={typeLabel(tour.tourType)} />
          </span>
        </div>
        <div className="-mr-2 flex items-center gap-1">
          <ShareButton title={tour.title} />
          <FavoriteButton tourSlug={tour.slug} tourTitle={tour.title} initialFavorited={favorited} placement="inline" className="h-10 w-10 border-0 bg-transparent hover:bg-secondary" />
        </div>
      </div>
    </div>
  );
}

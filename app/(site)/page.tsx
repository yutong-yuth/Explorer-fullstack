import { BadgePercent } from "lucide-react";

import { CountryCard } from "@/components/countries/country-card";
import { DestinationCard } from "@/components/destinations/destination-card";
import { Cta } from "@/components/home/cta";
import { Hero } from "@/components/home/hero";
import { CardRail, RailItem, SectionHeader } from "@/components/home/section-header";
import { Testimonials } from "@/components/home/testimonials";
import { WhyChoose } from "@/components/home/why-choose";
import { Reveal } from "@/components/motion/reveal";
import { DealTourCard } from "@/components/tours/deal-tour-card";
import { TourCard } from "@/components/tours/tour-card";
import { LocalizedText } from "@/lib/language";
import { getCurrentUser } from "@/lib/authz";
import { getFavoriteTourIds } from "@/lib/queries-account";
import { getFeaturedCountries, getFeaturedDestinations, getFeaturedTours, getHomepageTestimonials } from "@/lib/queries";
import { getDiscountedTours } from "@/lib/queries-deals";
import { getTourCardPricing } from "@/lib/tour-pricing";
import { cn } from "@/lib/utils";

export default async function HomePage() {
  const user = await getCurrentUser();
  const [tours, destinations, countries, deals, testimonials] = await Promise.all([
    getFeaturedTours(8),
    getFeaturedDestinations(12),
    getFeaturedCountries(6),
    getDiscountedTours(),
    getHomepageTestimonials(),
  ]);
  const dealTours = deals.tours;
  const favoriteIds = user
    ? await getFavoriteTourIds(
        user.id,
        tours.map((tour) => tour.id)
      )
    : new Set<string>();

  const [leadDestination, ...otherDestinations] = destinations;
  // Repeat a short list so one pass of the scrolling row is always wider than the screen.
  const marqueeTours = tours.length > 0 ? Array.from({ length: Math.ceil(6 / tours.length) }, () => tours).flat() : [];

  return (
    <>
      <Hero />

      {dealTours.length > 0 && (
        <section className="container pt-16 sm:pt-24">
          <Reveal>
            <SectionHeader
              eyebrow={
                <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-sunset/10 px-2.5 py-1 text-xs font-semibold text-sunset">
                  <BadgePercent className="h-3.5 w-3.5" aria-hidden="true" />
                  <LocalizedText text="Special prices" />
                </span>
              }
              title="Save Your Budget"
              description="Get more from your trip with discounted upcoming departures."
              href="/tours?deals=1"
              linkLabel="View all tours"
            />
          </Reveal>
          <CardRail className="mt-8 sm:grid-cols-2 lg:grid-cols-4">
            {dealTours.slice(0, 4).map((t) => (
              <RailItem key={t.id}>
                <DealTourCard
                  slug={t.slug}
                  title={t.title}
                  image={t.images[0]?.url}
                  destinationName={t.destination.name}
                  countryName={t.country.name}
                  durationDays={t.durationDays}
                  originalPrice={t.price}
                  dealPrice={t.dealPrice}
                  discountPercent={t.discountPercent}
                  dealEndsAt={t.dealEndsAt}
                />
              </RailItem>
            ))}
          </CardRail>
        </section>
      )}

      {leadDestination && (
        <section className="container pt-16 sm:pt-24">
          <Reveal>
            <SectionHeader
              title="Popular destinations"
              description="Where travelers are heading this season."
              href="/destinations"
              linkLabel="View all destinations"
            />
          </Reveal>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:grid-rows-[16rem_16rem]">
            <DestinationCard
              slug={leadDestination.slug}
              name={leadDestination.name}
              countryName={leadDestination.country.name}
              image={leadDestination.heroImage}
              tourCount={leadDestination._count.tours}
              className="col-span-2 h-72 sm:h-96 lg:row-span-2 lg:h-auto"
            />
            {otherDestinations.slice(0, 4).map((d) => (
              <DestinationCard
                key={d.id}
                slug={d.slug}
                name={d.name}
                countryName={d.country.name}
                image={d.heroImage}
                tourCount={d._count.tours}
                className="h-48 sm:h-60 lg:h-auto"
              />
            ))}
          </div>
        </section>
      )}

      <section className="pt-16 sm:pt-24">
        <div className="container">
          <Reveal>
            <SectionHeader
              title="Popular tours"
              description="Hand-picked experiences travelers keep coming back for."
              href="/tours"
              linkLabel="View all tours"
            />
          </Reveal>
        </div>
        {/* Endless right-to-left row; hover or keyboard focus pauses it. */}
        <Reveal className="popular-destinations-marquee mt-8 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
          <div className="popular-tours-track flex w-max py-2" style={{ animationDuration: `${marqueeTours.length * 6}s` }}>
            {[false, true].map((isDuplicate) => (
              <div
                key={isDuplicate ? "copy" : "tours"}
                aria-hidden={isDuplicate || undefined}
                className={cn("flex", isDuplicate && "marquee-copy")}
              >
                {marqueeTours.map((t, i) => (
                  <div key={`${t.id}-${i}`} className="w-[17rem] shrink-0 pr-5 sm:w-[19rem] sm:pr-6">
                    <TourCard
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
                      isDuplicate={isDuplicate || i >= tours.length}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <WhyChoose />

      {countries.length > 0 && (
        <section className="container pt-16 sm:pt-24">
          <Reveal>
            <SectionHeader
              title="Featured countries"
              description="Start with a country, then narrow down to a destination."
              href="/destinations"
              linkLabel="View all destinations"
            />
          </Reveal>
          <CardRail className="mt-8 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map((c) => (
              <RailItem key={c.id}>
                <CountryCard
                  slug={c.slug}
                  name={c.name}
                  description={c.description}
                  image={c.heroImage}
                  destinationCount={c._count.destinations}
                  tourCount={c._count.tours}
                />
              </RailItem>
            ))}
          </CardRail>
        </section>
      )}

      <Testimonials reviews={testimonials} />
      <Cta />
    </>
  );
}

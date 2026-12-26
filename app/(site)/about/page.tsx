import {
  ArrowRight,
  BadgeCheck,
  ClipboardCheck,
  CreditCard,
  MapPin,
  MessageCircle,
  Search,
  Star,
  Tag,
  Plane,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { TeamSection } from "@/components/about/team-section";
import { Testimonials } from "@/components/home/testimonials";
import { Reveal, StaggerCard, StaggerGrid } from "@/components/motion/reveal";
import { LocalizedText } from "@/lib/language";
import { getHomepageTestimonials } from "@/lib/queries";
import { getAboutPageData } from "@/lib/queries-about";

export const metadata = {
  title: "About Explorer",
  description:
    "Explorer connects travelers with verified local guides and carefully reviewed tours, with secure booking and support that is easy to reach.",
};

export const revalidate = 3600;

const values = [
  {
    icon: ClipboardCheck,
    title: "Reviewed itineraries",
    text: "Every itinerary is checked by our team before it goes live.",
  },
  {
    icon: BadgeCheck,
    title: "Verified local guides",
    text: "Guides are checked and verified before they lead a trip.",
  },
  {
    icon: Tag,
    title: "Clear, upfront prices",
    text: "See the price per person before you book, special offers included.",
  },
  {
    icon: MessageCircle,
    title: "Help when you need it",
    text: "Reach our team on Telegram or through the contact form, before and during your trip.",
  },
];

const steps = [
  {
    icon: Search,
    title: "Find your trip",
    text: "Browse tours by destination, dates and budget, and compare what each day includes.",
  },
  {
    icon: CreditCard,
    title: "Book securely",
    text: "Pay with ABA PayWay, PayPal or Bakong in a few simple steps.",
  },
  {
    icon: Plane,
    title: "Travel with confidence",
    text: "A verified guide leads the way, and our team is only a message away.",
  },
];

export default async function AboutPage() {
  const [data, testimonials] = await Promise.all([getAboutPageData(), getHomepageTestimonials()]);

  const stats = [
    { value: String(data.tourCount), label: "Published tours" },
    { value: String(data.destinationCount), label: "Destinations" },
    { value: String(data.countryCount), label: "Countries with tours" },
    ...(data.averageRating
      ? [{ value: `${data.averageRating.toFixed(1)}/5`, label: "Average traveler rating" }]
      : []),
  ];

  return (
    <>
      {/* Hero: headline and intro, then one wide photo */}
      <section className="container pt-28 sm:pt-36">
        <Reveal>
          <p className="text-sm font-medium text-muted-foreground">
            <LocalizedText text="About Explorer" />
          </p>
          <div className="mt-4 grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
            <h1 className="text-5xl font-semibold leading-[1.02] sm:text-6xl lg:text-7xl">
              <LocalizedText text="Travel that feels local." />
            </h1>
            <div>
              <p className="text-lg leading-relaxed text-muted-foreground">
                <LocalizedText text="Explorer connects travelers with verified local guides and carefully reviewed tours, so you spend less time planning and more time discovering." />
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/tours"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:bg-foreground/85"
                >
                  <LocalizedText text="Browse tours" /> <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {data.guides.length > 0 && (
                  <a
                    href="#guides"
                    className="inline-flex h-11 items-center rounded-full border border-input px-6 text-sm font-semibold transition hover:bg-secondary"
                  >
                    <LocalizedText text="Meet our guides" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal className="relative mt-12 aspect-[4/3] overflow-hidden rounded-3xl bg-secondary sm:aspect-[16/9] lg:aspect-[21/9]">
          <Image
            src="/images/about-angkor-wat.png"
            alt="Angkor Wat at sunrise, seen from the tree-lined path beside its stone causeway"
            fill
            priority
            sizes="(min-width: 1320px) 1272px, 100vw"
            className="object-cover object-[60%_55%]"
          />
        </Reveal>

        {/* Live figures from the database */}
        <dl className={`mt-10 grid grid-cols-2 gap-x-6 gap-y-8 ${stats.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col border-l border-border pl-5">
              <dt className="order-2 mt-1 text-sm text-muted-foreground">
                <LocalizedText text={stat.label} />
              </dt>
              <dd className="order-1 text-4xl font-semibold tracking-tight sm:text-5xl">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Story */}
      <section className="container py-20 sm:py-28">
        <Reveal className="grid gap-8 border-t border-border pt-12 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              <LocalizedText text="Our story" />
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
              <LocalizedText text="Booking a tour should feel as good as taking one." />
            </h2>
          </div>
          <div className="space-y-5 text-lg leading-relaxed text-muted-foreground">
            <p>
              <LocalizedText text="Explorer started with a simple idea: travelers deserve transparent prices, real local guides, and support that is actually reachable when they need it. So we built a place where every tour is easy to understand and easy to book." />
            </p>
            <p>
              <LocalizedText text="Every itinerary on Explorer is reviewed before it is published, and every booking is backed by our team from confirmation until you are back home." />
            </p>
            {data.averageRating && (
              <p className="flex items-center gap-2 pt-2 text-base text-foreground">
                <Star className="h-5 w-5 fill-sand text-sand" aria-hidden="true" />
                <span className="font-semibold">{data.averageRating.toFixed(1)} / 5</span>
                <span className="text-muted-foreground">
                  · {data.reviewCount} <LocalizedText text="reviews" />
                </span>
              </p>
            )}
          </div>
        </Reveal>
      </section>

      {/* Values */}
      <section className="border-y border-border bg-secondary/50 py-20 sm:py-24">
        <div className="container">
          <Reveal className="max-w-2xl">
            <h2 className="text-3xl font-semibold sm:text-4xl">
              <LocalizedText text="What we stand for" />
            </h2>
            <p className="mt-2 text-muted-foreground">
              <LocalizedText text="Four promises behind every trip we offer." />
            </p>
          </Reveal>
          <StaggerGrid className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {values.map(({ icon: Icon, title, text }) => (
              <StaggerCard key={title}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold">
                  <LocalizedText text={title} />
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  <LocalizedText text={text} />
                </p>
              </StaggerCard>
            ))}
          </StaggerGrid>
        </div>
      </section>

      {/* How it works */}
      <section className="container py-20 sm:py-28">
        <Reveal className="max-w-2xl">
          <h2 className="text-3xl font-semibold sm:text-4xl">
            <LocalizedText text="How it works" />
          </h2>
          <p className="mt-2 text-muted-foreground">
            <LocalizedText text="From idea to adventure in three steps." />
          </p>
        </Reveal>
        <StaggerGrid className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <StaggerCard key={title}>
              <div className="border-t-2 border-foreground pt-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold tabular-nums text-muted-foreground">0{index + 1}</span>
                  <Icon className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-xl font-semibold">
                  <LocalizedText text={title} />
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                  <LocalizedText text={text} />
                </p>
              </div>
            </StaggerCard>
          ))}
        </StaggerGrid>
      </section>

      {/* Guides, mentors and team (team is managed in /admin/team) */}
      <TeamSection guides={data.guides} mentors={data.mentors} team={data.team} />

      {/* Real traveler reviews */}
      {testimonials.length > 0 && <Testimonials reviews={testimonials} />}

      {/* Closing call to action */}
      <section className="container py-20 sm:py-28">
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-3xl bg-ink px-6 py-14 text-white sm:px-14 sm:py-16">
            <Image src="/images/about-hero.png" alt="" fill sizes="(min-width: 1320px) 1272px, 100vw" className="-z-10 object-cover object-[44%_35%] opacity-30" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/85 to-ink/40" />
            <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
              <div className="max-w-xl">
                <h2 className="text-3xl font-semibold sm:text-4xl">
                  <LocalizedText text="Ready to start exploring?" />
                </h2>
                <p className="mt-3 text-white/75">
                  <LocalizedText text="Find a tour you'll love, or ask our team anything." />
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/tours"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-neutral-900 transition hover:bg-white/90"
                >
                  <LocalizedText text="Browse tours" /> <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex h-12 items-center rounded-full border border-white/30 px-6 text-sm font-semibold transition hover:bg-white/10"
                >
                  <LocalizedText text="Contact us" />
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}

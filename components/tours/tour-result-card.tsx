import { Star } from "lucide-react";
import Link from "next/link";

import { FavoriteButton } from "@/components/tours/favorite-button";
import { SafeImage } from "@/components/ui/safe-image";
import { LocalizedText } from "@/lib/language";
import type { TourResult } from "@/lib/queries-tours";
import { formatCurrency } from "@/lib/utils";

export const TOUR_TYPE_LABEL: Record<string, string> = {
  ADVENTURE: "Adventure",
  CULTURAL: "Cultural",
  BEACH: "Beach",
  WILDLIFE: "Wildlife",
  CITY: "City",
  CRUISE: "Cruise",
  FOOD: "Food",
  LUXURY: "Luxury",
  FAMILY: "Family",
  TREKKING: "Trekking",
};

function departureLabel(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

/** Listing card for the Tours page: the whole card opens the tour. */
export function TourResultCard({
  tour,
  isFavorite,
}: {
  tour: TourResult;
  isFavorite: boolean;
}) {
  const href = `/tours/${tour.slug}`;
  const fewSeats = tour.nextDeparture && tour.nextDeparture.seatsLeft <= 5;

  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-secondary">
        <SafeImage
          src={tour.image ?? ""}
          alt={tour.imageAlt}
          fill
          sizes="(min-width: 1280px) 22vw, (min-width: 640px) 45vw, 100vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        {tour.discountPercent ? (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-sunset shadow-sm">
            −{tour.discountPercent}% <LocalizedText text="off" />
          </span>
        ) : tour.isFeatured ? (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-neutral-900 shadow-sm">
            <LocalizedText text="Top pick" />
          </span>
        ) : null}
        <FavoriteButton tourSlug={tour.slug} tourTitle={tour.title} initialFavorited={isFavorite} />
      </div>

      <div className="flex flex-1 flex-col pt-3">
        <div className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <span className="truncate">
            {tour.destinationName}, {tour.countryName}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-foreground">
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {tour.reviewCount > 0 ? (
              <>
                <span className="font-medium">{tour.rating.toFixed(1)}</span>
                <span className="text-muted-foreground">({tour.reviewCount})</span>
              </>
            ) : (
              <span className="font-medium"><LocalizedText text="New" /></span>
            )}
          </span>
        </div>

        <h3 className="mt-1 line-clamp-2 text-base font-semibold leading-snug text-foreground">
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {tour.title}
          </Link>
        </h3>

        <p className="mt-1 text-sm text-muted-foreground">
          {tour.durationDays} <LocalizedText text={tour.durationDays === 1 ? "day" : "days"} />
          {" · "}
          <LocalizedText text={TOUR_TYPE_LABEL[tour.tourType] ?? tour.tourType} />
          {" · "}
          <LocalizedText text="Max" /> {tour.maxTravelers}
        </p>

        <p className="mt-auto pt-2 text-sm text-muted-foreground">
          {tour.nextDeparture ? (
            <>
              <LocalizedText text="Next departure" /> {departureLabel(tour.nextDeparture.date)}
              {fewSeats && (
                <span className="font-medium text-sunset">
                  {" · "}
                  <LocalizedText text="Only" /> {tour.nextDeparture.seatsLeft}{" "}
                  <LocalizedText text={tour.nextDeparture.seatsLeft === 1 ? "seat left" : "seats left"} />
                </span>
              )}
            </>
          ) : (
            <LocalizedText text="Dates on request" />
          )}
        </p>
        <p className="mt-0.5 text-sm">
          <LocalizedText text="From" />{" "}
          {tour.originalPrice ? (
            <span className="text-muted-foreground line-through">{formatCurrency(tour.originalPrice)}</span>
          ) : null}{" "}
          <span className={`text-base font-semibold ${tour.originalPrice ? "text-sunset" : "text-foreground"}`}>
            {formatCurrency(tour.price)}
          </span>{" "}
          <span className="text-muted-foreground">/ <LocalizedText text="person" /></span>
        </p>
      </div>
    </article>
  );
}

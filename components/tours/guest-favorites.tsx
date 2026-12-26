"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { getPublicFavoriteTours } from "@/lib/actions/account";
import { GUEST_FAVORITES_UPDATED_EVENT, getGuestFavoriteSlugs } from "@/lib/guest-favorites";
import { TourCard } from "@/components/tours/tour-card";
import { useLanguage } from "@/lib/language";
import { getTourCardPricing } from "@/lib/tour-pricing";

type FavoriteTours = Awaited<ReturnType<typeof getPublicFavoriteTours>>;

export function GuestFavorites() {
  const { t } = useLanguage();
  const [tours, setTours] = useState<FavoriteTours>([]);
  const [loading, setLoading] = useState(true);

  const refreshFavorites = useCallback(async () => {
    try {
      const slugs = getGuestFavoriteSlugs();
      const savedTours = await getPublicFavoriteTours(slugs);
      setTours(savedTours);
    } catch {
      toast.error(t("Could not load your saved favorites."));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void refreshFavorites();
    window.addEventListener(GUEST_FAVORITES_UPDATED_EVENT, refreshFavorites);
    return () => window.removeEventListener(GUEST_FAVORITES_UPDATED_EVENT, refreshFavorites);
  }, [refreshFavorites]);

  if (loading) {
    return     <p className="mt-8 text-sm text-muted-foreground">{t("Loading your favorites...")}</p>;
  }

  return tours.length === 0 ? (
    <div className="mt-8 rounded-2xl border border-dashed border-border py-16 text-center">
      <p className="text-sm text-muted-foreground">{t("You haven't saved any tours yet.")}</p>
      <Link href="/tours" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
        {t("Browse tours")} →
      </Link>
    </div>
  ) : (
    <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5">
      {tours.map((tour) => (
        <TourCard
          key={tour.id}
          slug={tour.slug}
          title={tour.title}
          image={tour.images[0]?.url}
          destinationName={tour.destination.name}
          countryName={tour.country.name}
          durationDays={tour.durationDays}
          {...getTourCardPricing(tour.price, tour.tourDates)}
          rating={tour.rating}
          reviewCount={tour.reviewCount}
          isFavorite
          favoriteMode="remove"
          compact
        />
      ))}
    </div>
  );
}

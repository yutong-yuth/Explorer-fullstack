import { Heart } from "lucide-react";
import Link from "next/link";

import { GuestFavorites } from "@/components/tours/guest-favorites";
import { TourCard } from "@/components/tours/tour-card";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { withRating } from "@/lib/queries";
import { getTourCardPricing } from "@/lib/tour-pricing";
import { PageHero } from "@/components/layout/page-hero";
import { LocalizedText } from "@/lib/language";

export const metadata = { title: "Favorites" };

export default async function FavoritesPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <>
        <PageHero
          breadcrumb={[{ label: "Home", href: "/" }, { label: "Favorites" }]}
          eyebrow="Saved for later"
          title="My favorite"
          highlight="tours"
          description="Tap the heart on any tour to keep it here while you plan."
        />
        <div className="container py-12 sm:py-16">
          <GuestFavorites />
        </div>
      </>
    );
  }

  const favorites = await prisma.favorite.findMany({
    where: { userId: user.id },
    include: {
      tour: {
        include: {
          images: { orderBy: { position: "asc" } },
          destination: true,
          country: true,
          reviews: { where: { status: "APPROVED", consentToPublish: true }, select: { rating: true } },
          tourDates: {
            where: { isDisabled: false, specialPrice: { not: null }, startDate: { gte: new Date() } },
            orderBy: { startDate: "asc" },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
    <PageHero
      breadcrumb={[{ label: "Home", href: "/" }, { label: "Favorites" }]}
      eyebrow="Saved for later"
      title="My favorite"
      highlight="tours"
      description={favorites.length ? `${favorites.length} saved ${favorites.length === 1 ? "tour" : "tours"}, ready when you are.` : "Tap the heart on any tour to keep it here while you plan."}
    />
    <div className="container py-12 sm:py-16">
      {favorites.length === 0 ? (
        <div className="rounded-3xl border border-border bg-card px-6 py-16 text-center shadow-sm">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sunset/10">
            <Heart className="h-8 w-8 fill-sunset text-sunset" />
          </span>
          <p className="mt-4 font-display text-2xl"><LocalizedText text="No favorites yet" /></p>
          <p className="mt-2 text-sm text-muted-foreground"><LocalizedText text="You haven't saved any tours yet." /></p>
          <Link href="/tours" className="mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground">
            <LocalizedText text="Browse tours" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5">
          {favorites.map((favorite) => {
            const { rating, reviewCount } = withRating(favorite.tour);
            return (
              <TourCard
                key={favorite.id}
                slug={favorite.tour.slug}
                title={favorite.tour.title}
                image={favorite.tour.images[0]?.url}
                destinationName={favorite.tour.destination.name}
                countryName={favorite.tour.country.name}
                durationDays={favorite.tour.durationDays}
                {...getTourCardPricing(favorite.tour.price, favorite.tour.tourDates)}
                rating={rating}
                reviewCount={reviewCount}
                isFavorite
                favoriteMode="remove"
                compact
              />
            );
          })}
        </div>
      )}
    </div>
    </>
  );
}

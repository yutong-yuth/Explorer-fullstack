import { TourStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { withRating } from "@/lib/queries";
import { expireEndedDiscounts } from "@/lib/discounts";
import { getBestTourDiscount } from "@/lib/tour-pricing";

export const DEFAULT_DEAL_SETTINGS = {
  dealsEnabled: true,
  dealsMinDiscount: 25,
  dealsMaxDiscount: 50,
  dealsLimit: 8,
};

export async function getDealSettings() {
  const settings = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  return settings ?? { id: "default", ...DEFAULT_DEAL_SETTINGS, updatedAt: null };
}

/**
 * Published tours with an upcoming, bookable discounted departure.
 * For each tour the date with the biggest discount is used.
 * Discounts whose end date has passed are cleared first, so they disappear on their own.
 */
export async function getDiscountedTours() {
  const settings = await getDealSettings();
  if (!settings.dealsEnabled) return { settings, tours: [] };

  await expireEndedDiscounts();
  const now = new Date();
  const liveDeal = {
    isDisabled: false,
    specialPrice: { not: null },
    startDate: { gte: now },
    OR: [{ discountEndsAt: null }, { discountEndsAt: { gt: now } }],
  };

  const tours = await prisma.tour.findMany({
    where: {
      status: TourStatus.PUBLISHED,
      tourDates: { some: liveDeal },
    },
    include: {
      images: { orderBy: { position: "asc" } },
      destination: true,
      country: true,
      reviews: { where: { status: "APPROVED", consentToPublish: true }, select: { rating: true } },
      tourDates: {
        where: liveDeal,
        orderBy: { startDate: "asc" },
      },
    },
  });

  const deals = tours.flatMap((tour) => {
    const best = getBestTourDiscount(tour.price, tour.tourDates);
    if (!best) return [];
    return [{ ...tour, ...withRating(tour), dealPrice: best.price, discountPercent: best.discountPercent, dealStartDate: best.startDate, dealEndsAt: best.endsAt }];
  });

  deals.sort((a, b) => b.discountPercent - a.discountPercent);
  return { settings, tours: deals.slice(0, settings.dealsLimit) };
}

import { Prisma, TourStatus, type TourType } from "@prisma/client";

import { prisma } from "@/lib/db";
import { average } from "@/lib/utils";
import { getBestTourDiscount } from "@/lib/tour-pricing";

/** Everything the Tours page reads from the URL. */
export interface TourSearchParams {
  q?: string;
  country?: string;
  destination?: string;
  tourType?: string;
  minPrice?: string;
  maxPrice?: string;
  duration?: string;
  rating?: string;
  deals?: string;
  date?: string;
  travelers?: string;
  sort?: string;
  page?: string;
}

export const TOUR_SORTS = ["recommended", "price-asc", "price-desc", "rating", "duration", "newest"] as const;
export type TourSort = (typeof TOUR_SORTS)[number];

export const PAGE_SIZE = 12;

function num(value: string | undefined) {
  if (value === undefined || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function parseDay(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export interface TourResult {
  id: string;
  slug: string;
  title: string;
  summary: string;
  image: string | null;
  imageAlt: string;
  destinationName: string;
  countryName: string;
  durationDays: number;
  tourType: TourType;
  maxTravelers: number;
  /** Price shown on the card, in cents: the best special price if there is one. */
  price: number;
  originalPrice: number | null;
  discountPercent: number | null;
  rating: number;
  reviewCount: number;
  nextDeparture: { date: string; seatsLeft: number } | null;
  isFeatured: boolean;
}

export async function searchTours(params: TourSearchParams) {
  const q = params.q?.trim().slice(0, 80);
  const minPrice = num(params.minPrice);
  const maxPrice = num(params.maxPrice);
  const minRating = num(params.rating);
  const travelers = Math.min(Math.max(Math.round(num(params.travelers) ?? 0), 0), 20);
  const fromDate = parseDay(params.date);
  const now = new Date();
  const departuresFrom = fromDate && fromDate > now ? fromDate : now;
  const sort: TourSort = (TOUR_SORTS as readonly string[]).includes(params.sort ?? "") ? (params.sort as TourSort) : "recommended";

  const where: Prisma.TourWhereInput = { status: TourStatus.PUBLISHED };
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
      { destination: { name: { contains: q, mode: "insensitive" } } },
      { country: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (params.country) where.country = { slug: params.country };
  if (params.destination) where.destination = { slug: params.destination };
  if (params.duration) {
    const [min, max] = params.duration.split("-");
    where.durationDays = { gte: Number(min) || 1, ...(max ? { lte: Number(max) } : {}) };
  }

  // The catalogue is small (around a hundred tours), so price, rating, availability,
  // sorting and paging are done here, over the whole result, rather than per page.
  const rows = await prisma.tour.findMany({
    where,
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      durationDays: true,
      tourType: true,
      maxTravelers: true,
      price: true,
      isFeatured: true,
      createdAt: true,
      destination: { select: { name: true } },
      country: { select: { name: true } },
      images: { orderBy: { position: "asc" }, take: 1, select: { url: true, alt: true } },
      reviews: { where: { status: "APPROVED", consentToPublish: true }, select: { rating: true } },
      tourDates: {
        where: { isDisabled: false, startDate: { gte: now } },
        orderBy: { startDate: "asc" },
        select: { startDate: true, specialPrice: true, discountEndsAt: true, availableSlots: true, bookedSlots: true, isDisabled: true },
      },
    },
  });

  let tours: (TourResult & { createdAt: Date })[] = rows.map((t) => {
    const discount = getBestTourDiscount(t.price, t.tourDates);
    const ratings = t.reviews.map((r) => r.rating);
    const next = t.tourDates.find(
      (d) => d.startDate >= departuresFrom && d.availableSlots - d.bookedSlots >= Math.max(travelers, 1)
    );
    return {
      id: t.id,
      slug: t.slug,
      title: t.title,
      summary: t.summary,
      image: t.images[0]?.url ?? null,
      imageAlt: t.images[0]?.alt || t.title,
      destinationName: t.destination.name,
      countryName: t.country.name,
      durationDays: t.durationDays,
      tourType: t.tourType,
      maxTravelers: t.maxTravelers,
      price: discount?.price ?? t.price,
      originalPrice: discount ? t.price : null,
      discountPercent: discount?.discountPercent ?? null,
      rating: ratings.length ? Math.round(average(ratings) * 10) / 10 : 0,
      reviewCount: ratings.length,
      nextDeparture: next ? { date: next.startDate.toISOString(), seatsLeft: next.availableSlots - next.bookedSlots } : null,
      isFeatured: t.isFeatured,
      createdAt: t.createdAt,
    };
  });

  if (fromDate || travelers > 0) tours = tours.filter((t) => t.nextDeparture);
  if (minPrice !== undefined) tours = tours.filter((t) => t.price >= minPrice * 100);
  if (maxPrice !== undefined) tours = tours.filter((t) => t.price <= maxPrice * 100);
  if (minRating) tours = tours.filter((t) => t.rating >= minRating);
  if (params.deals === "1") tours = tours.filter((t) => t.discountPercent);

  // Counts for the category chips ignore the category filter itself.
  const typeCounts: Partial<Record<TourType, number>> = {};
  for (const t of tours) typeCounts[t.tourType] = (typeCounts[t.tourType] ?? 0) + 1;
  const allTypesTotal = tours.length;
  if (params.tourType) tours = tours.filter((t) => t.tourType === params.tourType);

  const byRecommended = (a: TourResult, b: TourResult) =>
    Number(b.isFeatured) - Number(a.isFeatured) ||
    Number(Boolean(b.discountPercent)) - Number(Boolean(a.discountPercent)) ||
    b.rating - a.rating ||
    b.reviewCount - a.reviewCount ||
    a.title.localeCompare(b.title);

  tours.sort((a, b) => {
    switch (sort) {
      case "price-asc":
        return a.price - b.price;
      case "price-desc":
        return b.price - a.price;
      case "rating":
        return b.rating - a.rating || b.reviewCount - a.reviewCount || byRecommended(a, b);
      case "duration":
        return a.durationDays - b.durationDays || a.price - b.price;
      case "newest":
        return b.createdAt.getTime() - a.createdAt.getTime();
      default:
        return byRecommended(a, b);
    }
  });

  const total = tours.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(Math.round(num(params.page) ?? 1), 1), pageCount);
  const pageTours = tours.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ createdAt: _createdAt, ...t }) => t);

  return { tours: pageTours, total, page, pageCount, sort, typeCounts, allTypesTotal, travelers, fromDate: fromDate ? params.date! : null };
}

/** Countries and destinations that have published tours, for the filter lists. */
export async function getTourFilterOptions() {
  const [countries, destinations] = await Promise.all([
    prisma.country.findMany({
      where: { tours: { some: { status: TourStatus.PUBLISHED } } },
      select: { slug: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.destination.findMany({
      where: { isActive: true, tours: { some: { status: TourStatus.PUBLISHED } } },
      select: { slug: true, name: true, country: { select: { slug: true } } },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    countries,
    destinations: destinations.map((d) => ({ slug: d.slug, name: d.name, countrySlug: d.country.slug })),
  };
}

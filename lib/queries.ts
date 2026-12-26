import { Prisma, TourStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { average } from "@/lib/utils";
import type { tourFilterSchema } from "@/lib/validations";
import type { z } from "zod";

const tourCardInclude = {
  images: { orderBy: { position: "asc" as const } },
  destination: true,
  country: true,
  reviews: { where: { status: "APPROVED" as const, consentToPublish: true }, select: { rating: true } },
  tourDates: {
    where: { isDisabled: false, specialPrice: { not: null }, startDate: { gte: new Date() } },
    orderBy: { startDate: "asc" as const },
  },
};

export type TourCardData = Prisma.TourGetPayload<{ include: typeof tourCardInclude }>;

export function withRating<T extends { reviews: { rating: number }[] }>(tour: T) {
  const ratings = tour.reviews.map((r) => r.rating);
  return { rating: Math.round(average(ratings) * 10) / 10, reviewCount: ratings.length };
}

export async function getFeaturedTours(take = 6) {
  const tours = await prisma.tour.findMany({
    where: { status: TourStatus.PUBLISHED, isFeatured: true },
    include: tourCardInclude,
    take: 20,
    orderBy: { createdAt: "desc" },
  });

  const preferredOrder = [
    "seoul-palace-culture-tour",
    "sydney-harbour-bondi-tour",
    "tokyo-city-explorer",
    "hanoi-old-quarter-food-tour",
    "da-nang-coastal-food-tour",
    "temples-tonl-sap-adventure",
    "banff-lakes-rockies-tour",
    "koh-rong-island-escape",
  ];

  const ordered = [...tours].sort((a, b) => {
    const aIndex = preferredOrder.indexOf(a.slug);
    const bIndex = preferredOrder.indexOf(b.slug);
    if (aIndex === -1 && bIndex === -1) return 0;
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });

  return ordered.slice(0, take).map((t) => ({ ...t, ...withRating(t) }));
}

export async function getFeaturedCountries(take = 6) {
  return prisma.country.findMany({
    where: { isActive: true },
    include: { _count: { select: { destinations: true, tours: true } } },
    take,
    orderBy: { createdAt: "asc" },
  });
}

export async function getAllCountries() {
  return prisma.country.findMany({
    where: { isActive: true },
    include: { _count: { select: { destinations: true, tours: true } } },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
  });
}

export async function getDestinationRegions() {
  return prisma.region.findMany({
    orderBy: { displayOrder: "asc" },
    include: {
      countries: {
        where: { isActive: true },
        select: { id: true, name: true, slug: true, badge: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      },
    },
  });
}

export async function getCountryBySlug(slug: string) {
  return prisma.country.findUnique({
    where: { slug },
    include: {
      destinations: { where: { isActive: true }, include: { _count: { select: { tours: true } } } },
      tours: { where: { status: TourStatus.PUBLISHED }, include: tourCardInclude },
    },
  });
}

export async function getFeaturedDestinations(take = 8) {
  const destinations = await prisma.destination.findMany({
    where: { isActive: true },
    include: { country: true, _count: { select: { tours: true } } },
    take: 20,
    orderBy: { createdAt: "asc" },
  });

  const preferredOrder = ["koh-rong", "phnom-penh", "chong-qing", "bali"];

  const ordered = [...destinations].sort((a, b) => {
    const aIndex = preferredOrder.indexOf(a.slug);
    const bIndex = preferredOrder.indexOf(b.slug);
    if (aIndex === -1 && bIndex === -1) return 0;
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });

  return ordered.slice(0, take);
}

export async function getAllDestinations() {
  return prisma.destination.findMany({
    where: { isActive: true },
    include: { country: true, _count: { select: { tours: { where: { status: TourStatus.PUBLISHED } } } } },
    orderBy: { name: "asc" },
  });
}

export async function getDestinationBySlug(slug: string) {
  return prisma.destination.findUnique({
    where: { slug },
    include: {
      country: true,
      tours: { where: { status: TourStatus.PUBLISHED }, include: tourCardInclude },
    },
  });
}

type TourFilters = z.infer<typeof tourFilterSchema>;

export async function getTours(filters: Partial<TourFilters>) {
  const where: Prisma.TourWhereInput = { status: TourStatus.PUBLISHED };

  const q = filters.q?.trim();
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
      { destination: { name: { contains: q, mode: "insensitive" } } },
      { country: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (filters.country) where.country = { slug: filters.country };
  if (filters.destination) where.destination = { slug: filters.destination };
  if (filters.tourType) where.tourType = filters.tourType as any;
  if (filters.minPrice || filters.maxPrice) {
    where.price = {
      ...(filters.minPrice ? { gte: filters.minPrice * 100 } : {}),
      ...(filters.maxPrice ? { lte: filters.maxPrice * 100 } : {}),
    };
  }
  if (filters.duration) {
    const [min, max] = filters.duration.split("-");
    where.durationDays = {
      gte: Number(min),
      ...(max && max !== "+" ? { lte: Number(max) } : {}),
    };
  }

  const orderBy: Prisma.TourOrderByWithRelationInput =
    filters.sort === "price-asc"
      ? { price: "asc" }
      : filters.sort === "price-desc"
        ? { price: "desc" }
        : filters.sort === "newest"
          ? { createdAt: "desc" }
          : { isFeatured: "desc" };

  const page = filters.page ?? 1;
  const pageSize = 12;

  const [tours, total] = await Promise.all([
    prisma.tour.findMany({
      where,
      include: tourCardInclude,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.tour.count({ where }),
  ]);

  let results = tours.map((t) => ({ ...t, ...withRating(t) }));

  if (filters.rating) {
    results = results.filter((t) => t.rating >= filters.rating!);
  }
  if (filters.sort === "rating") {
    results = results.sort((a, b) => b.rating - a.rating);
  }

  return { tours: results, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getTourBySlug(slug: string) {
  const tour = await prisma.tour.findUnique({
    where: { slug },
    include: {
      images: { orderBy: { position: "asc" } },
      itinerary: { orderBy: { dayNumber: "asc" } },
      tourDates: { where: { isDisabled: false, startDate: { gte: new Date() } }, orderBy: { startDate: "asc" } },
      destination: true,
      country: true,
      reviews: {
        include: { user: { select: { name: true, image: true, nationality: true } } },
        where: { status: "APPROVED", consentToPublish: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!tour) return null;
  const { rating, reviewCount } = withRating({ reviews: tour.reviews.map((r) => ({ rating: r.rating })) });
  return { ...tour, rating, reviewCount };
}

export async function getHomepageTestimonials() {
  return prisma.review.findMany({
    where: { status: "APPROVED", consentToPublish: true },
    select: {
      id: true,
      title: true,
      comment: true,
      rating: true,
      displayName: true,
      showCountry: true,
      user: { select: { nationality: true } },
      tour: { select: { title: true } },
    },
    orderBy: [{ reviewedAt: "desc" }, { createdAt: "desc" }],
    take: 8,
  });
}

export async function getRelatedTours(tourId: string, destinationId: string, take = 3) {
  const tours = await prisma.tour.findMany({
    where: { id: { not: tourId }, destinationId, status: TourStatus.PUBLISHED },
    include: tourCardInclude,
    take,
  });
  return tours.map((t) => ({ ...t, ...withRating(t) }));
}

export interface DestinationFilters {
  /** Matches the destination's name, its country, or its attractions. */
  q?: string;
  country?: string;
  region?: string;
  minPrice?: number;
  maxPrice?: number;
  duration?: string;
  rating?: number;
}

export async function getFilteredDestinations(filters: DestinationFilters) {
  const tourWhere: Prisma.TourWhereInput = { status: TourStatus.PUBLISHED };
  if (filters.minPrice || filters.maxPrice) {
    tourWhere.price = {
      ...(filters.minPrice ? { gte: filters.minPrice * 100 } : {}),
      ...(filters.maxPrice ? { lte: filters.maxPrice * 100 } : {}),
    };
  }
  if (filters.duration) {
    const [min, max] = filters.duration.split("-");
    tourWhere.durationDays = { gte: Number(min), ...(max && max !== "+" ? { lte: Number(max) } : {}) };
  }

  const hasTourFilter = Boolean(filters.minPrice || filters.maxPrice || filters.duration);
  const q = filters.q?.trim();

  return prisma.destination.findMany({
    where: {
      isActive: true,
      ...(filters.country
        ? { country: { slug: filters.country } }
        : filters.region
          ? { country: { region: { slug: filters.region } } }
          : {}),
      ...(hasTourFilter ? { tours: { some: tourWhere } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { country: { name: { contains: q, mode: "insensitive" as const } } },
              { attractions: { has: q } },
            ],
          }
        : {}),
    },
    include: { country: true, _count: { select: { tours: true } } },
    orderBy: { name: "asc" },
  });
}

/** Quick suggestions for the search box: a few tours and destinations matching the text. */
export async function searchSuggestions(rawQuery: string) {
  const q = rawQuery.trim().slice(0, 80);
  if (q.length < 2) return { tours: [], destinations: [] };
  const text = { contains: q, mode: "insensitive" as const };

  const [tours, destinations] = await Promise.all([
    prisma.tour.findMany({
      where: {
        status: TourStatus.PUBLISHED,
        OR: [{ title: text }, { destination: { name: text } }, { country: { name: text } }],
      },
      select: {
        slug: true,
        title: true,
        price: true,
        durationDays: true,
        destination: { select: { name: true } },
        country: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
      },
      orderBy: [{ isFeatured: "desc" }, { title: "asc" }],
      take: 5,
    }),
    prisma.destination.findMany({
      where: { isActive: true, OR: [{ name: text }, { country: { name: text } }] },
      select: {
        slug: true,
        name: true,
        heroImage: true,
        country: { select: { name: true } },
        _count: { select: { tours: { where: { status: TourStatus.PUBLISHED } } } },
      },
      orderBy: { name: "asc" },
      take: 5,
    }),
  ]);

  return {
    tours: tours.map((t) => ({
      slug: t.slug,
      title: t.title,
      place: [t.destination.name, t.country.name].join(", "),
      image: t.images[0]?.url ?? null,
      price: t.price,
      days: t.durationDays,
    })),
    destinations: destinations.map((d) => ({
      slug: d.slug,
      name: d.name,
      country: d.country.name,
      image: d.heroImage,
      tourCount: d._count.tours,
    })),
  };
}

export type SearchSuggestions = Awaited<ReturnType<typeof searchSuggestions>>;

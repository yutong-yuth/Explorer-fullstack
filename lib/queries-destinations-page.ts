import { TourStatus } from "@prisma/client";

import { prisma } from "@/lib/db";

const published = { status: TourStatus.PUBLISHED };
const isPlaceholder = (url: string) => url.includes("picsum.photos");

/** Extra content for the Destinations page: regions, spotlight slides and tour styles. */
export async function getDestinationsPageExtras() {
  const [regions, spotlight, styles, totals] = await Promise.all([
    prisma.region.findMany({
      orderBy: { displayOrder: "asc" },
      select: {
        name: true,
        slug: true,
        countries: {
          where: { isActive: true },
          select: {
            destinations: {
              where: { isActive: true, tours: { some: published } },
              select: { heroImage: true },
            },
          },
        },
      },
    }),
    prisma.destination.findMany({
      where: { isActive: true, tours: { some: published } },
      include: {
        country: { select: { name: true } },
        _count: { select: { tours: { where: published } } },
        tours: { where: published, select: { price: true }, orderBy: { price: "asc" }, take: 1 },
      },
      orderBy: [{ tours: { _count: "desc" } }, { updatedAt: "desc" }],
      take: 24,
    }),
    prisma.tour.groupBy({ by: ["tourType"], where: published, _count: true }),
    Promise.all([
      prisma.destination.count({ where: { isActive: true, tours: { some: published } } }),
      prisma.country.count({ where: { isActive: true, tours: { some: published } } }),
    ]),
  ]);

  return {
    regions: regions
      .map((region) => {
        const destinations = region.countries.flatMap((country) => country.destinations);
        return {
          name: region.name,
          slug: region.slug,
          destinationCount: destinations.length,
          image: destinations.find((d) => !isPlaceholder(d.heroImage))?.heroImage ?? destinations[0]?.heroImage ?? null,
        };
      })
      .filter((region) => region.destinationCount > 0),
    spotlight: spotlight
      .filter((d) => !isPlaceholder(d.heroImage))
      .slice(0, 6)
      .map((d) => ({
        slug: d.slug,
        name: d.name,
        country: d.country.name,
        image: d.heroImage,
        description: d.description,
        attractions: d.attractions.slice(0, 4),
        tourCount: d._count.tours,
        fromPrice: d.tours[0]?.price ?? null,
      })),
    styles: styles
      .map((style) => ({ type: style.tourType, count: style._count }))
      .sort((a, b) => b.count - a.count),
    destinationTotal: totals[0],
    countryTotal: totals[1],
  };
}

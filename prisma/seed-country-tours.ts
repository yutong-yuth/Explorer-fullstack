/**
 * Creates one published tour (with destination, photos, itinerary and three
 * upcoming departures) for every country in country-tours-data.ts that has no
 * tour yet, and replaces random placeholder country photos with the tour's photo.
 *
 * Needs prisma/country-tour-images.json from resolve-country-tour-images.ts.
 * Run: npx tsx prisma/seed-country-tours.ts
 * Safe to re-run: countries that already have this tour are skipped.
 */
import { PrismaClient, type TourType } from "@prisma/client";
import { addDays } from "date-fns";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { countryTours } from "./country-tours-data";
import type { ResolvedImage } from "./resolve-country-tour-images";

const prisma = new PrismaClient();

const slugify = (input: string) =>
  input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const inclusions: Record<TourType, { included: string[]; excluded: string[] }> = {
  ADVENTURE: {
    included: ["Accommodation", "Daily breakfast", "Local guide", "Activities listed in the itinerary", "Ground transport"],
    excluded: ["International flights", "Travel insurance", "Lunches and dinners unless stated", "Tips"],
  },
  CULTURAL: {
    included: ["Accommodation", "Daily breakfast", "Licensed local guide", "Entrance fees for listed sites", "Ground transport"],
    excluded: ["International flights", "Travel insurance", "Most lunches and dinners", "Tips"],
  },
  BEACH: {
    included: ["Beachfront or island accommodation", "Daily breakfast", "Boat excursions listed", "Snorkel gear", "Airport transfers"],
    excluded: ["International flights", "Travel insurance", "Lunches and dinners", "Spa treatments"],
  },
  WILDLIFE: {
    included: ["Lodges and camps", "Full board on safari days", "Game drives with a specialist guide", "Park fees", "Transfers"],
    excluded: ["International flights", "Visas", "Travel insurance", "Tips for guides and staff"],
  },
  CITY: {
    included: ["Central hotel", "Daily breakfast", "Walking tours with a local guide", "Entrance fees listed", "Public transport pass"],
    excluded: ["International flights", "Travel insurance", "Lunches and dinners", "Optional activities"],
  },
  CRUISE: {
    included: ["Cabin on board", "All meals on board", "Shore excursions and Zodiac landings", "Expert guides and lectures"],
    excluded: ["Flights to the port", "Travel insurance", "Drinks", "Gratuities"],
  },
  FOOD: {
    included: ["Accommodation", "Daily breakfast", "Food tours and tastings", "Cooking class", "Local guide"],
    excluded: ["International flights", "Travel insurance", "Meals not listed", "Tips"],
  },
  LUXURY: {
    included: ["Villa or 5-star accommodation", "Daily breakfast and selected dinners", "Private transfers", "Listed excursions"],
    excluded: ["International flights", "Travel insurance", "Spa treatments", "Premium drinks"],
  },
  FAMILY: {
    included: ["Family rooms", "Daily breakfast", "Kid-friendly activities", "Local guide", "Transfers"],
    excluded: ["International flights", "Travel insurance", "Lunches and dinners", "Tips"],
  },
  TREKKING: {
    included: ["Hotels and mountain lodges", "Meals on trekking days", "Licensed trekking guide", "Permits and park fees", "Transfers"],
    excluded: ["International flights", "Travel insurance with high-altitude cover", "Personal gear", "Tips"],
  },
};

function buildItinerary(destination: string, days: number, stops: [string, string][]) {
  const items = [
    { title: `Arrive in ${destination}`, description: `Arrive and transfer to your hotel. Meet your guide and group for a welcome briefing and dinner.` },
    ...stops.map(([title, description]) => ({ title, description })),
  ];
  while (items.length < days - 1) {
    items.push({
      title: "Free day",
      description: `A free day to relax or explore ${destination} at your own pace. Your guide can suggest optional activities.`,
    });
  }
  items.push({ title: "Departure", description: "Breakfast, then transfer to the airport or continue your travels." });
  return items.slice(0, days).map((item, index) => ({ dayNumber: index + 1, ...item }));
}

async function main() {
  const images: Record<string, ResolvedImage | null> = JSON.parse(
    readFileSync(join(process.cwd(), "prisma", "country-tour-images.json"), "utf8")
  );

  let created = 0;
  let skipped = 0;
  const problems: string[] = [];

  for (const [index, seed] of countryTours.entries()) {
    const country = await prisma.country.findFirst({ where: { name: seed.country } });
    if (!country) {
      problems.push(`${seed.country}: country not found`);
      continue;
    }

    const tourSlug = slugify(seed.title);
    if (await prisma.tour.findUnique({ where: { slug: tourSlug } })) {
      skipped++;
      continue;
    }

    const photos = seed.images
      .map((title) => images[title])
      .filter((image): image is ResolvedImage => Boolean(image))
      .slice(0, 3);
    if (photos.length === 0) {
      problems.push(`${seed.country}: no photo found, tour not created`);
      continue;
    }

    const destinationSlug = slugify(`${seed.destination}-${seed.country}`);
    const destination = await prisma.destination.upsert({
      where: { slug: destinationSlug },
      update: {},
      create: {
        name: seed.destination,
        slug: destinationSlug,
        description: seed.summary,
        heroImage: photos[0].url,
        attractions: seed.stops.map(([title]) => title),
        countryId: country.id,
      },
    });

    const tour = await prisma.tour.create({
      data: {
        title: seed.title,
        slug: tourSlug,
        summary: seed.summary,
        description: `${seed.summary} Over ${seed.days} days you will visit ${seed.stops
          .map(([title]) => title)
          .join(", ")}, with a local guide who knows ${seed.destination} well and small-group service from start to finish.`,
        durationDays: seed.days,
        price: seed.price * 100,
        maxTravelers: 14,
        tourType: seed.type,
        status: "PUBLISHED",
        meetingPoint: `Your hotel lobby in ${seed.destination}. The exact address is sent with your booking confirmation.`,
        included: inclusions[seed.type].included,
        excluded: inclusions[seed.type].excluded,
        isFeatured: false,
        countryId: country.id,
        destinationId: destination.id,
        images: {
          create: photos.map((photo, position) => ({
            url: photo.url,
            alt: `${seed.title} — ${photo.file.replace(/\.[a-z]+$/i, "").replace(/_/g, " ")}`,
            isMain: position === 0,
            position,
          })),
        },
        itinerary: { create: buildItinerary(seed.destination, seed.days, seed.stops) },
      },
    });

    // Three upcoming departures, staggered so the calendar isn't identical for every tour.
    for (const offset of [21, 63, 112]) {
      const startDate = addDays(new Date(), offset + (index % 7) * 2);
      await prisma.tourDate.create({
        data: { tourId: tour.id, startDate, endDate: addDays(startDate, seed.days - 1), availableSlots: 14 },
      });
    }

    // Replace a random placeholder country photo with a real one.
    if (country.heroImage.includes("picsum.photos")) {
      await prisma.country.update({ where: { id: country.id }, data: { heroImage: photos[0].url } });
    }

    created++;
  }

  console.log(`Created ${created} tours, skipped ${skipped} that already existed.`);
  if (problems.length) console.log(`Problems:\n  ${problems.join("\n  ")}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

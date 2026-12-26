import type { PrismaClient } from "@prisma/client";

export const destinationRegions = [
  {
    name: "Asia",
    slug: "asia",
    countries: [
      "Cambodia", "Thailand", "Vietnam", "Singapore", "Malaysia", "Indonesia", "Philippines",
      "Japan", "South Korea", "China", "India", "Nepal", "Sri Lanka", "Maldives", "Laos",
      "Myanmar", "Bhutan", "Mongolia", "Pakistan", "Bangladesh", "Taiwan",
    ],
  },
  {
    name: "Europe",
    slug: "europe",
    countries: [
      "France", "Italy", "Germany", "Spain", "Switzerland", "United Kingdom", "Netherlands",
      "Belgium", "Portugal", "Greece", "Austria", "Norway", "Sweden", "Denmark", "Finland",
      "Iceland", "Ireland", "Czech Republic", "Poland", "Croatia", "Hungary", "Turkey",
    ],
  },
  {
    name: "Africa",
    slug: "africa",
    countries: [
      "Egypt", "Morocco", "South Africa", "Kenya", "Tanzania", "Ethiopia", "Madagascar",
      "Mauritius", "Seychelles", "Namibia", "Botswana", "Tunisia", "Ghana",
    ],
  },
  {
    name: "North America",
    slug: "north-america",
    countries: ["United States", "Canada", "Mexico"],
  },
  {
    name: "South America",
    slug: "south-america",
    countries: ["Brazil", "Argentina", "Peru", "Chile", "Colombia", "Ecuador", "Bolivia", "Uruguay"],
  },
  {
    name: "Central America",
    slug: "central-america",
    countries: ["Costa Rica", "Panama", "Guatemala", "Belize", "Honduras", "El Salvador", "Nicaragua"],
  },
  {
    name: "Middle East",
    slug: "middle-east",
    countries: ["United Arab Emirates", "Saudi Arabia", "Qatar", "Oman", "Jordan", "Israel", "Lebanon", "Bahrain"],
  },
  {
    name: "Australia & Pacific",
    slug: "australia-pacific",
    countries: ["Australia", "New Zealand", "Fiji", "Papua New Guinea", "Samoa", "Vanuatu"],
  },
  {
    name: "Caribbean",
    slug: "caribbean",
    countries: ["Jamaica", "Bahamas", "Barbados", "Dominican Republic", "Cuba", "Saint Lucia", "Antigua and Barbuda"],
  },
  {
    name: "Polar Regions",
    slug: "polar-regions",
    countries: ["Antarctica"],
  },
] as const;

export const destinationCountryBadges: Record<string, string> = {
  Thailand: "Popular",
  Japan: "Top Seller",
  Vietnam: "New",
  France: "Top Seller",
  Italy: "Popular",
  Kenya: "Popular",
  "Costa Rica": "New",
};

export function destinationContinent(regionName: string) {
  if (regionName === "Middle East") return "Asia";
  if (regionName === "Australia & Pacific") return "Oceania";
  if (regionName === "Polar Regions") return "Antarctica";
  if (regionName === "Central America" || regionName === "Caribbean") return "North America";
  return regionName;
}

export async function seedDestinationCatalog(prisma: PrismaClient) {
  const isInitialCatalogSeed = (await prisma.region.count()) === 0;

  for (const [regionIndex, regionSeed] of destinationRegions.entries()) {
    const region = await prisma.region.upsert({
      where: { slug: regionSeed.slug },
      update: { name: regionSeed.name, displayOrder: regionIndex },
      create: { name: regionSeed.name, slug: regionSeed.slug, displayOrder: regionIndex },
    });

    for (const [countryIndex, name] of regionSeed.countries.entries()) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      await prisma.country.upsert({
        where: { slug },
        update: isInitialCatalogSeed
          ? {
              regionId: region.id,
              displayOrder: countryIndex,
              ...(destinationCountryBadges[name] ? { badge: destinationCountryBadges[name] } : {}),
            }
          : {},
        create: {
          name,
          slug,
          description: `Discover the culture, landscapes, and local experiences that make ${name} a memorable place to explore.`,
          heroImage: `https://picsum.photos/seed/${encodeURIComponent(`country-${name}`)}/1200/800`,
          continent: destinationContinent(regionSeed.name),
          regionId: region.id,
          badge: destinationCountryBadges[name] ?? null,
          displayOrder: countryIndex,
        },
      });
    }
  }
}

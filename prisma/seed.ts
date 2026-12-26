/* eslint-disable no-console */
import { PrismaClient, TourType } from "@prisma/client";
import bcrypt from "bcryptjs";

import { seedTravelGuideContent } from "./travel-guides-seed";
import { destinationRegions, seedDestinationCatalog } from "./destination-catalog";

const prisma = new PrismaClient();

function img(seed: string, w = 1200, h = 800) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

interface TourSeed {
  title: string;
  summary: string;
  description: string;
  durationDays: number;
  price: number; // dollars
  tourType: TourType;
  itinerary: { title: string; description: string }[];
  included: string[];
  excluded: string[];
  meetingPoint: string;
}

interface DestinationSeed {
  name: string;
  description: string;
  attractions: string[];
  tours: TourSeed[];
}

interface CountrySeed {
  name: string;
  continent: string;
  currency: string;
  language: string;
  bestTimeToVisit: string;
  description: string;
  destinations: DestinationSeed[];
}

const standardIncluded = ["Hotel accommodation", "Transportation", "Daily breakfast", "Professional tour guide", "Entrance fees"];
const standardExcluded = ["International flights", "Personal expenses", "Travel insurance", "Gratuities"];

function tour(
  title: string,
  summary: string,
  durationDays: number,
  price: number,
  tourType: TourType,
  dayTitles: string[]
): TourSeed {
  return {
    title,
    summary,
    description: `${summary} Led by experienced local guides, this ${durationDays}-day journey balances must-see landmarks with time to explore at your own pace, staying in carefully chosen accommodations throughout.`,
    durationDays,
    price,
    tourType,
    itinerary: dayTitles.map((t, i) => ({
      title: t,
      description:
        i === 0
          ? "Arrive and settle in, with a welcome briefing from your guide and an easy first evening to get oriented."
          : i === dayTitles.length - 1
            ? "Enjoy a final morning at leisure before transferring to the airport for your departure."
            : `A full day exploring ${t.toLowerCase()}, with plenty of time for photos and questions along the way.`,
    })),
    included: standardIncluded,
    excluded: standardExcluded,
    meetingPoint: "Meet your guide in the lobby of the group hotel, or arrange an airport pickup at booking.",
  };
}

const countries: CountrySeed[] = [
  {
    name: "Cambodia",
    continent: "Asia",
    currency: "Cambodian Riel (KHR)",
    language: "Khmer",
    bestTimeToVisit: "November to March",
    description:
      "Home to the temples of Angkor and a coastline of quiet islands, Cambodia rewards travelers with ancient history, warm hospitality, and some of Southeast Asia's best-value travel.",
    destinations: [
      {
        name: "Siem Reap",
        description: "Gateway to Angkor Wat and a growing food and arts scene set among rice paddies and lily ponds.",
        attractions: ["Angkor Wat", "Angkor Thom", "Ta Prohm", "Tonlé Sap Lake", "Old Market"],
        tours: [
          tour("Angkor Wat Sunrise Tour", "Watch dawn break over the largest religious monument on Earth.", 3, 249, "CULTURAL", [
            "Arrival in Siem Reap",
            "Sunrise at Angkor Wat & Angkor Thom",
            "Departure",
          ]),
          tour("Temples & Tonlé Sap Adventure", "Explore jungle-swallowed temples and a floating village on Southeast Asia's largest lake.", 4, 329, "ADVENTURE", [
            "Arrival & welcome dinner",
            "Ta Prohm and Banteay Srei",
            "Tonlé Sap floating village",
            "Departure",
          ]),
        ],
      },
      {
        name: "Phnom Penh",
        description: "Cambodia's riverside capital, layered with colonial architecture, royal palaces, and a resilient modern spirit.",
        attractions: ["Royal Palace", "National Museum", "Riverside promenade", "Central Market"],
        tours: [
          tour("Phnom Penh Heritage Walk", "A guided walk through the capital's royal and colonial landmarks.", 2, 149, "CULTURAL", [
            "City orientation & Royal Palace",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "Thailand",
    continent: "Asia",
    currency: "Thai Baht (THB)",
    language: "Thai",
    bestTimeToVisit: "November to April",
    description: "From Bangkok's temples and street food to the limestone cliffs of the south, Thailand pairs effortlessly with any pace of travel.",
    destinations: [
      {
        name: "Bangkok",
        description: "A city of gilded temples, floating markets, and some of the world's best street food, running late into the night.",
        attractions: ["Grand Palace", "Wat Arun", "Chatuchak Market", "Chao Phraya River"],
        tours: [
          tour("Bangkok Temples & Street Food Tour", "Sample the city's best dishes between visits to its most sacred sites.", 3, 279, "FOOD", [
            "Grand Palace & Wat Pho",
            "Street food crawl in Chinatown",
            "Departure",
          ]),
        ],
      },
      {
        name: "Phuket",
        description: "Thailand's largest island, known for turquoise bays, limestone karsts, and a lively beach town center.",
        attractions: ["Phi Phi Islands", "Old Phuket Town", "Big Buddha", "Patong Beach"],
        tours: [
          tour("Phi Phi Islands Boat Tour", "Cruise between the Andaman's most iconic islands and snorkeling spots.", 1, 89, "BEACH", ["Full-day island hopping"]),
          tour("Phuket Beach Escape", "A relaxed beach-and-culture week based in Old Phuket Town.", 5, 599, "BEACH", [
            "Arrival & Old Town orientation",
            "Big Buddha & viewpoints",
            "Phi Phi Islands day trip",
            "Free beach day",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "Vietnam",
    continent: "Asia",
    currency: "Vietnamese Dong (VND)",
    language: "Vietnamese",
    bestTimeToVisit: "February to April",
    description: "A country of dramatic limestone bays, terraced rice fields, and cities that never quite go quiet.",
    destinations: [
      {
        name: "Hanoi",
        description: "Vietnam's capital, tangled with Old Quarter alleys, lakeside cafés, and a fierce food culture.",
        attractions: ["Old Quarter", "Hoan Kiem Lake", "Temple of Literature", "Train Street"],
        tours: [
          tour("Hanoi Old Quarter Food Tour", "A three-hour crawl through the capital's best street food stalls.", 1, 55, "FOOD", ["Evening food crawl"]),
        ],
      },
      {
        name: "Ha Long Bay",
        description: "Thousands of limestone islands rising from emerald water, best seen from the deck of an overnight boat.",
        attractions: ["Sung Sot Cave", "Ti Top Island", "Floating villages"],
        tours: [
          tour("Ha Long Bay Overnight Cruise", "Sail past limestone karsts and kayak through hidden lagoons.", 2, 219, "CRUISE", [
            "Board & cruise the bay",
            "Kayaking & departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "Japan",
    continent: "Asia",
    currency: "Japanese Yen (JPY)",
    language: "Japanese",
    bestTimeToVisit: "March to May, September to November",
    description: "Ancient temples sit blocks from neon skylines in a country built on precision, seasonality, and quiet hospitality.",
    destinations: [
      {
        name: "Kyoto",
        description: "Japan's former capital, home to thousands of temples, geisha districts, and bamboo groves.",
        attractions: ["Fushimi Inari Shrine", "Arashiyama Bamboo Grove", "Kinkaku-ji", "Gion District"],
        tours: [
          tour("Kyoto Temples & Gardens Tour", "Visit the city's most iconic shrines, temples, and gardens with a local guide.", 4, 799, "CULTURAL", [
            "Fushimi Inari & Gion",
            "Kinkaku-ji & Ryoan-ji",
            "Arashiyama Bamboo Grove",
            "Departure",
          ]),
        ],
      },
      {
        name: "Tokyo",
        description: "A city of contrasts — quiet shrines beside neon crossings, centuries-old markets beside robot cafés.",
        attractions: ["Senso-ji Temple", "Shibuya Crossing", "Tsukiji Outer Market", "Meiji Shrine"],
        tours: [
          tour("Tokyo City Explorer", "Cover Tokyo's essential neighborhoods in a well-paced five days.", 5, 999, "CITY", [
            "Asakusa & Senso-ji",
            "Shibuya & Harajuku",
            "Tsukiji Market & Ginza",
            "Day trip to Mt. Fuji",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "South Korea",
    continent: "Asia",
    currency: "South Korean Won (KRW)",
    language: "Korean",
    bestTimeToVisit: "March to May, September to November",
    description: "Palaces and hanok villages sit alongside K-pop studios and the world's most efficient subway system.",
    destinations: [
      {
        name: "Seoul",
        description: "A capital that moves fast, wrapped around royal palaces and mountain hiking trails.",
        attractions: ["Gyeongbokgung Palace", "Bukchon Hanok Village", "Myeongdong", "N Seoul Tower"],
        tours: [
          tour("Seoul Palace & Culture Tour", "Trace five centuries of Korean royal history through the city's grand palaces.", 3, 389, "CULTURAL", [
            "Gyeongbokgung & Bukchon Hanok Village",
            "Myeongdong & N Seoul Tower",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "France",
    continent: "Europe",
    currency: "Euro (EUR)",
    language: "French",
    bestTimeToVisit: "April to June, September to October",
    description: "From Parisian boulevards to Provençal lavender fields, France remains a benchmark for food, art, and design.",
    destinations: [
      {
        name: "Paris",
        description: "The City of Light, built for slow mornings in cafés and long afternoons in museums.",
        attractions: ["Eiffel Tower", "Louvre Museum", "Montmartre", "Notre-Dame"],
        tours: [
          tour("Paris Highlights Tour", "See the Louvre, Eiffel Tower, and Montmartre with skip-the-line access.", 4, 899, "CITY", [
            "Eiffel Tower & Seine cruise",
            "Louvre Museum",
            "Montmartre & Sacré-Cœur",
            "Departure",
          ]),
        ],
      },
      {
        name: "Provence",
        description: "Lavender fields, hilltop villages, and vineyards across the south of France.",
        attractions: ["Lavender fields of Valensole", "Gordes", "Avignon", "Luberon villages"],
        tours: [
          tour("Provence Lavender & Wine Tour", "Drive through lavender fields and taste your way across the Luberon.", 5, 1199, "FOOD", [
            "Arrival in Avignon",
            "Gordes & Luberon villages",
            "Valensole lavender fields",
            "Wine tasting in Châteauneuf-du-Pape",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "Italy",
    continent: "Europe",
    currency: "Euro (EUR)",
    language: "Italian",
    bestTimeToVisit: "April to June, September to October",
    description: "Two thousand years of art and architecture, a coastline of pastel villages, and food worth planning a trip around.",
    destinations: [
      {
        name: "Rome",
        description: "The Eternal City, where ruins, fountains, and trattorias share the same cobblestone streets.",
        attractions: ["Colosseum", "Roman Forum", "Trevi Fountain", "Vatican Museums"],
        tours: [
          tour("Ancient Rome & Vatican Tour", "Skip the line into the Colosseum, Forum, and Vatican Museums.", 4, 949, "CULTURAL", [
            "Colosseum & Roman Forum",
            "Vatican Museums & Sistine Chapel",
            "Trevi Fountain & Pantheon",
            "Departure",
          ]),
        ],
      },
      {
        name: "Amalfi Coast",
        description: "Cliffside towns in pastel color, connected by one of the world's most scenic coastal drives.",
        attractions: ["Positano", "Ravello", "Path of the Gods", "Amalfi Cathedral"],
        tours: [
          tour("Amalfi Coast Road Trip", "Wind along the coast from Positano to Ravello with stops for lemon granita.", 5, 1349, "LUXURY", [
            "Arrival in Positano",
            "Path of the Gods hike",
            "Ravello & Amalfi",
            "Free day in Positano",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "Switzerland",
    continent: "Europe",
    currency: "Swiss Franc (CHF)",
    language: "German, French, Italian",
    bestTimeToVisit: "June to September, December to March",
    description: "Alpine peaks, glacial lakes, and train journeys engineered to be as scenic as the destinations themselves.",
    destinations: [
      {
        name: "Interlaken",
        description: "Base camp for the Bernese Alps, set between two turquoise lakes.",
        attractions: ["Jungfraujoch", "Lake Thun", "Harder Kulm", "Trümmelbach Falls"],
        tours: [
          tour("Jungfraujoch: Top of Europe Tour", "Ride the highest railway in Europe to a glacier plateau above the clouds.", 3, 1099, "ADVENTURE", [
            "Arrival in Interlaken",
            "Jungfraujoch excursion",
            "Departure",
          ]),
        ],
      },
    ],
  },
  {
    name: "Australia",
    continent: "Oceania",
    currency: "Australian Dollar (AUD)",
    language: "English",
    bestTimeToVisit: "September to November, March to May",
    description: "A continent of reef, outback, and coastline, with cities that rank among the world's most livable.",
    destinations: [
      {
        name: "Sydney",
        description: "Harbourside icons, ocean pools, and beaches minutes from the city center.",
        attractions: ["Sydney Opera House", "Harbour Bridge", "Bondi Beach", "The Rocks"],
        tours: [
          tour("Sydney Harbour & Bondi Tour", "See the Opera House, climb the Harbour Bridge, and walk the Bondi coastal path.", 3, 749, "CITY", [
            "Opera House & Harbour Bridge",
            "Bondi to Coogee coastal walk",
            "Departure",
          ]),
        ],
      },
      {
        name: "Great Barrier Reef",
        description: "The world's largest coral reef system, best explored by boat, snorkel, or glass-bottom tour.",
        attractions: ["Outer reef dive sites", "Green Island", "Whitsunday Islands"],
        tours: [
          tour("Great Barrier Reef Snorkeling Tour", "A full day snorkeling three reef sites with marine biologists on board.", 1, 199, "ADVENTURE", ["Full-day reef excursion"]),
        ],
      },
    ],
  },
  {
    name: "Indonesia",
    continent: "Asia",
    currency: "Indonesian Rupiah (IDR)",
    language: "Indonesian",
    bestTimeToVisit: "April to October",
    description: "Volcanic landscapes, rice terraces, and thousands of islands stretching from Sumatra to Papua.",
    destinations: [
      {
        name: "Bali",
        description: "Temples, rice terraces, and surf breaks packed into a single island, with a strong wellness and arts scene.",
        attractions: ["Tegalalang Rice Terraces", "Uluwatu Temple", "Ubud Monkey Forest", "Tanah Lot"],
        tours: [
          tour("Ubud & Rice Terrace Tour", "Explore Bali's cultural heart, from rice terraces to sacred monkey forests.", 4, 469, "CULTURAL", [
            "Ubud Monkey Forest & Palace",
            "Tegalalang Rice Terraces",
            "Tirta Empul & Mount Batur sunrise",
            "Departure",
          ]),
          tour("Bali Beaches & Temples", "Surf breaks, cliffside temples, and beach clubs across the south coast.", 5, 549, "BEACH", [
            "Uluwatu Temple & sunset",
            "Kuta & Seminyak beaches",
            "Nusa Penida day trip",
            "Free beach day",
            "Departure",
          ]),
        ],
      },
    ],
  },
];

async function main() {
  console.log("Seeding Explore database...");

  const adminPassword = await bcrypt.hash("Admin123!", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@explore.dev" },
    update: {},
    create: {
      name: "Explore Admin",
      email: "admin@explore.dev",
      password: adminPassword,
      role: "BOSS",
    },
  });
  console.log(`Admin user ready: ${admin.email} (password: Admin123!)`);

  const demoPassword = await bcrypt.hash("Traveler123!", 12);
  const demoUser = await prisma.user.upsert({
    where: { email: "traveler@explore.dev" },
    update: {},
    create: {
      name: "Alex Traveler",
      email: "traveler@explore.dev",
      password: demoPassword,
      role: "USER",
    },
  });
  console.log(`Demo customer ready: ${demoUser.email} (password: Traveler123!)`);

  let tourCount = 0;

  for (const c of countries) {
    const country = await prisma.country.upsert({
      where: { slug: slugify(c.name) },
      update: {},
      create: {
        name: c.name,
        slug: slugify(c.name),
        description: c.description,
        heroImage: img(`country-${c.name}`),
        continent: c.continent,
        currency: c.currency,
        language: c.language,
        bestTimeToVisit: c.bestTimeToVisit,
      },
    });

    for (const d of c.destinations) {
      const destination = await prisma.destination.upsert({
        where: { slug: slugify(d.name) },
        update: {},
        create: {
          name: d.name,
          slug: slugify(d.name),
          description: d.description,
          heroImage: img(`destination-${d.name}`),
          attractions: d.attractions,
          countryId: country.id,
        },
      });

      for (const t of d.tours) {
        const slug = slugify(t.title);
        const tourRecord = await prisma.tour.upsert({
          where: { slug },
          update: {},
          create: {
            title: t.title,
            slug,
            summary: t.summary,
            description: t.description,
            durationDays: t.durationDays,
            price: t.price * 100,
            maxTravelers: 16,
            tourType: t.tourType,
            status: "PUBLISHED",
            meetingPoint: t.meetingPoint,
            included: t.included,
            excluded: t.excluded,
            isFeatured: tourCount % 3 === 0,
            countryId: country.id,
            destinationId: destination.id,
            images: {
              create: [0, 1, 2].map((i) => ({ url: img(`${slug}-${i}`), alt: t.title, isMain: i === 0, position: i })),
            },
            itinerary: {
              create: t.itinerary.map((it, i) => ({ dayNumber: i + 1, title: it.title, description: it.description })),
            },
          },
        });

        // Two upcoming departures per tour.
        for (const offset of [30, 75]) {
          const start = addDays(new Date(), offset);
          const end = addDays(start, t.durationDays - 1);
          await prisma.tourDate.create({
            data: {
              tourId: tourRecord.id,
              startDate: start,
              endDate: end,
              availableSlots: 16,
              bookedSlots: 0,
            },
          });
        }

        // A sample review from the demo traveler so ratings render on the site.
        await prisma.review.upsert({
          where: { userId_tourId: { userId: demoUser.id, tourId: tourRecord.id } },
          update: {},
          create: {
            userId: demoUser.id,
            tourId: tourRecord.id,
            rating: 4 + (tourCount % 2),
            comment: "A brilliantly organized trip — our guide was knowledgeable and the pace never felt rushed. Would book again.",
          },
        });

        tourCount++;
      }
    }
  }

  await seedDestinationCatalog(prisma);

  await seedTravelGuideContent(prisma);

  console.log(`Seed complete: ${destinationRegions.reduce((count, region) => count + region.countries.length, 0)} countries, ${tourCount} tours.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import type { PrismaClient } from "@prisma/client";

function image(seed: string, width: number, height: number) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${width}/${height}`;
}

const categories = [
  {
    name: "Destination Guides",
    slug: "destination-guides",
    description: "Practical, place-by-place guides for planning a richer trip.",
    imageUrl: image("travel-guide-category-destinations", 1200, 800),
  },
  {
    name: "Travel Tips",
    slug: "travel-tips",
    description: "Simple advice for smoother, more thoughtful travel.",
    imageUrl: image("travel-guide-category-tips", 1200, 800),
  },
  {
    name: "Food & Culture",
    slug: "food-culture",
    description: "Local customs, regional flavors, and ways to travel respectfully.",
    imageUrl: image("travel-guide-category-culture", 1200, 800),
  },
  {
    name: "Travel on a Budget",
    slug: "travel-on-a-budget",
    description: "Make your travel budget go further without missing the experience.",
    imageUrl: image("travel-guide-category-budget", 1200, 800),
  },
  {
    name: "When to Go",
    slug: "when-to-go",
    description: "Seasonal advice to help you choose the right time to visit.",
    imageUrl: image("travel-guide-category-seasons", 1200, 800),
  },
  {
    name: "Travel Essentials",
    slug: "travel-essentials",
    description: "Packing lists and useful checklists for the road.",
    imageUrl: image("travel-guide-category-essentials", 1200, 800),
  },
];

const articles = [
  {
    title: "A First-Timer's Guide to Japan",
    slug: "first-timers-guide-to-japan",
    summary: "Build a thoughtful first Japan itinerary with time for the big sights, neighborhood discoveries, and the practical details in between.",
    categorySlug: "destination-guides",
    coverImage: image("travel-article-first-japan-trip", 1600, 1000),
    readingMinutes: 8,
    isFeatured: true,
    content: [
      "Japan rewards a little preparation, but it does not need a minute-by-minute itinerary. Choose two or three bases, leave room for neighborhood walks, and let the pace of each place shape your days.",
      "For a first visit, Tokyo and Kyoto make a natural pairing. Add a night in a smaller city or a hot-spring town if you have more than a week. Keep travel days light, and check train connections before committing to a day trip.",
      "A rechargeable transit card makes local journeys easier, while a few polite phrases and awareness of quiet public spaces go a long way. Carry a small amount of cash for independent shops and local eateries.",
      "Most of all, balance landmark visits with ordinary moments: a morning market, a neighborhood bakery, or a quiet shrine along the way. Those pauses often become the memories you carry home.",
    ].join("\n\n"),
  },
  {
    title: "How to Travel Respectfully in Local Communities",
    slug: "travel-respectfully-in-local-communities",
    summary: "Small choices around photography, dress, customs, and local businesses can make a meaningful difference during your trip.",
    categorySlug: "food-culture",
    coverImage: image("travel-article-respectful-travel", 1600, 1000),
    readingMinutes: 6,
    isFeatured: true,
    content: [
      "Good travel begins with curiosity and humility. Learn a few local greetings, read about customs before you arrive, and follow the lead of people who live there.",
      "Ask permission before photographing people, especially children, ceremonies, or private spaces. At religious and cultural sites, check expectations for clothing, footwear, and behavior before entering.",
      "Whenever possible, support locally owned businesses and choose guides who share knowledge responsibly. A fair price, a patient question, and a genuine thank-you help turn a visit into a respectful exchange.",
      "There is no single rulebook for every destination. Listen, observe, and be willing to adjust when someone explains how to be considerate in their community.",
    ].join("\n\n"),
  },
  {
    title: "A Practical Checklist for Your Next Trip",
    slug: "practical-checklist-for-your-next-trip",
    summary: "A simple planning routine for documents, connectivity, packing, and the small details that make departure day easier.",
    categorySlug: "travel-essentials",
    coverImage: image("travel-article-trip-checklist", 1600, 1000),
    readingMinutes: 5,
    isFeatured: false,
    content: [
      "Start with the essentials: confirm passport validity, entry requirements, transport reservations, and the address of your first night's stay. Keep digital copies of important documents somewhere secure and accessible offline.",
      "Pack for the activities and weather you actually expect, not every possible scenario. Comfortable walking shoes, a reusable water bottle, a compact day bag, and any personal medication are useful starting points.",
      "Before leaving, check how you will get from the airport, whether your phone plan works abroad, and how you can access money. Share your itinerary with someone you trust.",
      "The goal is not to plan away every surprise. A short checklist simply gives you more room to enjoy the journey once it begins.",
    ].join("\n\n"),
  },
  {
    title: "Finding Memorable Meals While Traveling",
    slug: "finding-memorable-meals-while-traveling",
    summary: "Use markets, seasonal ingredients, and local recommendations to discover the stories behind a destination's food.",
    categorySlug: "food-culture",
    coverImage: image("travel-article-local-food", 1600, 1000),
    readingMinutes: 6,
    isFeatured: false,
    content: [
      "Food is one of the most welcoming ways to learn about a place. Begin with what is in season, visit a neighborhood market, and notice where residents gather for an everyday meal.",
      "Ask a local host or guide what they like to eat on an ordinary day. Their recommendations may lead you to a family-run cafe, a regional specialty, or a dish you would not have found in a guidebook.",
      "Be considerate of dietary needs and local dining customs. A little research before ordering helps you communicate clearly and appreciate the meal in context.",
      "You do not need a reservation at the most famous restaurant to eat well. Often the best discovery is a simple dish made with care and shared at an unhurried table.",
    ].join("\n\n"),
  },
  {
    title: "Choosing the Best Season for Your Destination",
    slug: "choosing-the-best-season-for-your-destination",
    summary: "Think beyond peak season by weighing weather, local events, crowd levels, and the kind of trip you want.",
    categorySlug: "when-to-go",
    coverImage: image("travel-article-best-season", 1600, 1000),
    readingMinutes: 7,
    isFeatured: false,
    content: [
      "The best time to visit depends on what you want from the trip. Weather is one factor, but local festivals, school holidays, daylight hours, and seasonal closures can matter just as much.",
      "Shoulder seasons can offer a calmer atmosphere and good value, though some attractions may have shorter hours. Check the calendar for major events and book transport early if your dates overlap with a popular celebration.",
      "For outdoor activities, compare typical conditions with the specific route or region you plan to visit. A country's climate can vary widely from coast to mountains.",
      "A flexible itinerary gives you options if the weather changes. Plan one or two indoor alternatives and ask local hosts for current advice when you arrive.",
    ].join("\n\n"),
  },
];

export async function seedTravelGuideContent(prisma: PrismaClient) {
  for (const category of categories) {
    await prisma.travelCategory.upsert({
      where: { slug: category.slug },
      update: {},
      create: category,
    });
  }

  for (const article of articles) {
    const category = await prisma.travelCategory.findUniqueOrThrow({ where: { slug: article.categorySlug } });
    await prisma.travelArticle.upsert({
      where: { slug: article.slug },
      update: {},
      create: {
        title: article.title,
        slug: article.slug,
        summary: article.summary,
        content: article.content,
        coverImage: article.coverImage,
        readingMinutes: article.readingMinutes,
        isFeatured: article.isFeatured,
        categoryId: category.id,
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });
  }
}

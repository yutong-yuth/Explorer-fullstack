import type { MetadataRoute } from "next";

import { prisma } from "@/lib/db";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const [countries, destinations, tours, articles, guides] = await Promise.all([
    prisma.country.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    prisma.destination.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    prisma.tour.findMany({ where: { status: "PUBLISHED" }, select: { slug: true, updatedAt: true } }),
    prisma.travelArticle.findMany({
      where: { status: "PUBLISHED", publishedAt: { not: null }, category: { isActive: true } },
      select: { slug: true, updatedAt: true },
    }),
    prisma.tourGuide.findMany({
      where: { status: "ACTIVE", isVerified: true },
      select: { slug: true, updatedAt: true },
    }),
  ]);

  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/destinations`, changeFrequency: "daily", priority: 0.8 },
    { url: `${base}/tours`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/travel-guides`, changeFrequency: "daily", priority: 0.8 },
    ...countries.map((c) => ({ url: `${base}/countries/${c.slug}`, lastModified: c.updatedAt, priority: 0.6 })),
    ...destinations.map((d) => ({ url: `${base}/destinations/${d.slug}`, lastModified: d.updatedAt, priority: 0.6 })),
    ...tours.map((t) => ({ url: `${base}/tours/${t.slug}`, lastModified: t.updatedAt, priority: 0.7 })),
    ...articles.map((article) => ({ url: `${base}/travel-guides/${article.slug}`, lastModified: article.updatedAt, priority: 0.7 })),
    ...guides.map((guide) => ({ url: `${base}/tour-guides/${guide.slug}`, lastModified: guide.updatedAt, priority: 0.5 })),
  ];
}

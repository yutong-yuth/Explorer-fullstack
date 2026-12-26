import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

const publishedArticleWhere: Prisma.TravelArticleWhereInput = {
  status: "PUBLISHED",
  publishedAt: { not: null },
};

export async function getTravelGuideLandingData({
  query,
  category,
  page = 1,
}: {
  query?: string;
  category?: string;
  page?: number;
}) {
  const pageSize = 9;
  const currentPage = Math.max(1, Math.floor(page));
  const where: Prisma.TravelArticleWhereInput = { ...publishedArticleWhere, category: { isActive: true } };

  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
      { content: { contains: query, mode: "insensitive" } },
    ];
  }
  if (category) where.category = { slug: category, isActive: true };

  const [categories, articles, total, featuredArticles, guides] = await Promise.all([
    prisma.travelCategory.findMany({
      where: { isActive: true, articles: { some: publishedArticleWhere } },
      include: { _count: { select: { articles: { where: publishedArticleWhere } } } },
      orderBy: { name: "asc" },
    }),
    prisma.travelArticle.findMany({
      where,
      include: { category: { select: { name: true, slug: true } } },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    }),
    prisma.travelArticle.count({ where }),
    query || category
      ? Promise.resolve([])
      : prisma.travelArticle.findMany({
          where: { ...publishedArticleWhere, category: { isActive: true }, isFeatured: true },
          include: { category: { select: { name: true, slug: true } } },
          orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
          take: 3,
        }),
    prisma.tourGuide.findMany({
          where: { status: "ACTIVE", isVerified: true, country: { isActive: true } },
      select: {
        slug: true,
        name: true,
        profileImage: true,
        guideType: true,
        city: true,
        yearsExperience: true,
        specialization: true,
        country: { select: { name: true } },
      },
      orderBy: [{ yearsExperience: "desc" }, { name: "asc" }],
      take: 4,
    }),
  ]);

  return {
    categories,
    articles,
    featuredArticles,
    guides,
    total,
    page: currentPage,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function getPublishedTravelArticle(slug: string) {
  return prisma.travelArticle.findFirst({
    where: { slug, ...publishedArticleWhere, category: { isActive: true } },
    include: { category: { select: { name: true, slug: true } } },
  });
}

export function getPublicTourGuide(slug: string) {
  return prisma.tourGuide.findFirst({
    where: { slug, status: "ACTIVE", isVerified: true, country: { isActive: true } },
    select: {
      slug: true,
      name: true,
      profileImage: true,
      guideType: true,
      nationality: true,
      city: true,
      languages: true,
      yearsExperience: true,
      specialization: true,
      biography: true,
      country: { select: { name: true, slug: true } },
    },
  });
}

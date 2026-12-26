import { TourStatus } from "@prisma/client";

import { prisma } from "@/lib/db";

/** Live figures for the About page — all counted from the database, nothing hard-coded. */
export async function getAboutPageData() {
  const publishedTour = { status: TourStatus.PUBLISHED };

  const [tourCount, destinationCount, countryCount, rating, guides, teamMembers] = await Promise.all([
    prisma.tour.count({ where: publishedTour }),
    prisma.destination.count({ where: { tours: { some: publishedTour } } }),
    prisma.country.count({ where: { isActive: true, tours: { some: publishedTour } } }),
    prisma.review.aggregate({ where: { status: "APPROVED" }, _avg: { rating: true }, _count: true }),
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
    prisma.teamMember.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    }),
  ]);

  return {
    tourCount,
    destinationCount,
    countryCount,
    averageRating: rating._avg.rating ? Math.round(rating._avg.rating * 10) / 10 : null,
    reviewCount: rating._count,
    guides,
    mentors: teamMembers.filter((member) => member.group === "MENTOR"),
    team: teamMembers.filter((member) => member.group === "TEAM"),
  };
}

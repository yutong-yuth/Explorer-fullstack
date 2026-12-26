"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser, requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { withRating } from "@/lib/queries";
import { getTourCardPricing } from "@/lib/tour-pricing";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(30).optional(),
  nationality: z.string().trim().max(60).optional(),
  city: z.string().trim().max(80).optional(),
  dateOfBirth: z.string().refine((value) => {
    if (!value) return true;
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value &&
      date < new Date()
    );
  }, "Enter a valid date of birth in the past."),
  gender: z.enum(["", "female", "male", "non-binary", "prefer-not-to-say"]).optional(),
  preferredLanguage: z.enum(["en", "km"]),
  bio: z.string().trim().max(240),
});

const favoriteSlugsSchema = z.array(z.string().min(1).max(200)).max(50);

export async function getFavoriteCount() {
  const user = await getCurrentUser();
  if (!user) return 0;
  return prisma.favorite.count({ where: { userId: user.id } });
}

export async function getPublicFavoriteTours(slugs: string[]) {
  const parsed = favoriteSlugsSchema.safeParse(slugs);
  if (!parsed.success) throw new Error("Invalid favorite list.");
  if (parsed.data.length === 0) return [];

  const tours = await prisma.tour.findMany({
    where: { slug: { in: parsed.data }, status: "PUBLISHED" },
    include: {
      images: { take: 1, orderBy: { position: "asc" } },
      destination: { select: { name: true } },
      country: { select: { name: true } },
      reviews: { where: { status: "APPROVED", consentToPublish: true }, select: { rating: true } },
      tourDates: {
        where: { isDisabled: false, specialPrice: { not: null }, startDate: { gte: new Date() } },
        orderBy: { startDate: "asc" },
      },
    },
  });
  const toursBySlug = new Map(tours.map((tour) => [tour.slug, tour]));

  return parsed.data.flatMap((slug) => {
    const tour = toursBySlug.get(slug);
    if (!tour) return [];
    return [{ ...tour, ...withRating(tour), ...getTourCardPricing(tour.price, tour.tourDates) }];
  });
}

export async function updateProfile(input: unknown) {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const { dateOfBirth, ...profile } = parsed.data;
  await prisma.user.update({
    where: { id: user.id },
    data: {
      ...profile,
      phone: profile.phone || null,
      nationality: profile.nationality || null,
      city: profile.city || null,
      gender: profile.gender || null,
      bio: profile.bio || null,
      dateOfBirth: dateOfBirth ? new Date(`${dateOfBirth}T00:00:00.000Z`) : null,
    },
  });
  revalidatePath("/account");
  revalidatePath("/account/profile");
  revalidatePath("/account/settings");
  return { success: true };
}

export async function toggleFavorite(tourSlug: string) {
  const user = await getCurrentUser();
  if (!user) return { success: false as const, requiresLogin: true as const };

  const parsedTourSlug = z.string().min(1).max(200).safeParse(tourSlug);
  if (!parsedTourSlug.success) return { success: false as const, requiresLogin: false as const, error: "Invalid tour." };

  const tour = await prisma.tour.findUnique({
    where: { slug: parsedTourSlug.data },
    select: { id: true, status: true },
  });
  if (!tour || tour.status !== "PUBLISHED") {
    return { success: false as const, requiresLogin: false as const, error: "This tour is unavailable." };
  }

  const existing = await prisma.favorite.findUnique({
    where: { userId_tourId: { userId: user.id, tourId: tour.id } },
  });
  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
  } else {
    await prisma.favorite.create({ data: { userId: user.id, tourId: tour.id } });
  }

  revalidatePath("/account/favorites");
  revalidatePath("/favorites");
  return { success: true as const, requiresLogin: false as const, favorited: !existing };
}

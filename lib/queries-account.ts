import { prisma } from "@/lib/db";

const bookingInclude = {
  tour: { include: { images: { take: 1, orderBy: { position: "asc" as const } }, destination: true, country: true } },
  tourDate: true,
};

export async function getUserBookings(userId: string) {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    include: bookingInclude,
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();
  return {
    upcoming: bookings.filter((b) => b.tourDate.startDate >= now && b.status !== "CANCELLED"),
    past: bookings.filter((b) => b.tourDate.startDate < now || b.status === "CANCELLED"),
    all: bookings,
  };
}

export async function getUserBookingById(userId: string, id: string) {
  return prisma.booking.findFirst({
    where: { id, userId },
    include: { ...bookingInclude, travelerDetails: true, user: true },
  });
}

export async function getUserFavorites(userId: string) {
  return prisma.favorite.findMany({
    where: { userId },
    include: {
      tour: {
        include: {
          images: { take: 1, orderBy: { position: "asc" } },
          destination: true,
          country: true,
          reviews: { where: { status: "APPROVED", consentToPublish: true }, select: { rating: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getFavoriteTourIds(userId: string, tourIds: string[]) {
  if (tourIds.length === 0) return new Set<string>();
  const favorites = await prisma.favorite.findMany({
    where: { userId, tourId: { in: tourIds } },
    select: { tourId: true },
  });
  return new Set(favorites.map((favorite) => favorite.tourId));
}

"use server";

import { ReviewStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";

const feedbackSchema = z.object({
  bookingId: z.union([z.literal(""), z.string().uuid()]).optional(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(4).max(100),
  comment: z.string().trim().min(20).max(2000),
  consentToPublish: z.boolean(),
  displayName: z.string().trim().max(80).optional(),
  showCountry: z.boolean(),
});

const reviewIdSchema = z.string().uuid();

async function getEligibleBooking(bookingId: string, userId: string) {
  if (!bookingId) return null;
  return prisma.booking.findFirst({
    where: {
      id: bookingId,
      userId,
      status: { in: ["CONFIRMED", "COMPLETED"] },
      tourDate: { startDate: { lt: new Date() } },
    },
    select: { id: true, tourId: true },
  });
}

function refreshFeedbackPaths(tourSlug?: string) {
  revalidatePath("/account/feedback");
  revalidatePath("/admin/reviews");
  revalidatePath("/");
  if (tourSlug) revalidatePath(`/tours/${tourSlug}`);
}

export async function createMyFeedback(input: unknown) {
  const user = await requireUser();
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const bookingId = parsed.data.bookingId || "";
  const booking = await getEligibleBooking(bookingId, user.id);
  if (bookingId && !booking) {
    return { success: false, error: "Choose a completed, non-cancelled trip from your own bookings." };
  }

  if (booking) {
    const existing = await prisma.review.findUnique({
      where: { userId_tourId: { userId: user.id, tourId: booking.tourId } },
      select: { id: true },
    });
    if (existing) {
      return { success: false, error: "You already shared feedback for this tour. Edit your existing feedback instead." };
    }
  }

  await prisma.review.create({
    data: {
      userId: user.id,
      bookingId: booking?.id ?? null,
      tourId: booking?.tourId ?? null,
      rating: parsed.data.rating,
      title: parsed.data.title,
      comment: parsed.data.comment,
      consentToPublish: parsed.data.consentToPublish,
      displayName: parsed.data.displayName || null,
      showCountry: parsed.data.showCountry,
      status: ReviewStatus.PENDING,
      isPublished: false,
    },
  });

  refreshFeedbackPaths();
  return { success: true };
}

export async function updateMyFeedback(id: string, input: unknown) {
  const user = await requireUser();
  const parsedId = reviewIdSchema.safeParse(id);
  if (!parsedId.success) return { success: false, error: "Invalid feedback record." };
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const existing = await prisma.review.findFirst({
    where: { id: parsedId.data, userId: user.id },
    select: { id: true },
  });
  if (!existing) return { success: false, error: "Feedback not found." };

  const bookingId = parsed.data.bookingId || "";
  const booking = await getEligibleBooking(bookingId, user.id);
  if (bookingId && !booking) {
    return { success: false, error: "Choose a completed, non-cancelled trip from your own bookings." };
  }
  if (booking) {
    const duplicate = await prisma.review.findFirst({
      where: { userId: user.id, tourId: booking.tourId, id: { not: existing.id } },
      select: { id: true },
    });
    if (duplicate) return { success: false, error: "You already shared feedback for this tour." };
  }

  const review = await prisma.review.update({
    where: { id: existing.id },
    data: {
      bookingId: booking?.id ?? null,
      tourId: booking?.tourId ?? null,
      rating: parsed.data.rating,
      title: parsed.data.title,
      comment: parsed.data.comment,
      consentToPublish: parsed.data.consentToPublish,
      displayName: parsed.data.displayName || null,
      showCountry: parsed.data.showCountry,
      status: ReviewStatus.PENDING,
      isPublished: false,
      moderationNote: null,
      reviewedAt: null,
      reviewedById: null,
    },
    select: { tour: { select: { slug: true } } },
  });

  refreshFeedbackPaths(review.tour?.slug);
  return { success: true };
}

export async function deleteMyFeedback(id: string) {
  const user = await requireUser();
  const parsed = reviewIdSchema.safeParse(id);
  if (!parsed.success) return { success: false, error: "Invalid feedback record." };

  const existing = await prisma.review.findFirst({
    where: { id: parsed.data, userId: user.id },
    select: { id: true, tour: { select: { slug: true } } },
  });
  if (!existing) return { success: false, error: "Feedback not found." };

  const deleted = await prisma.review.deleteMany({ where: { id: existing.id, userId: user.id } });
  if (deleted.count !== 1) return { success: false, error: "Feedback was already removed." };

  refreshFeedbackPaths(existing.tour?.slug);
  return { success: true };
}

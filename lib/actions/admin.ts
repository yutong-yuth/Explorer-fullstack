"use server";

import type { Role } from "@prisma/client";

import { denyUnless, denyUnlessBoss, getStaffAccess } from "@/lib/permissions";

import { ReviewStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notifyBookingPaid } from "@/lib/telegram";
import { z } from "zod";


import { prisma } from "@/lib/db";
import {
  countrySchema,
  dealSettingsSchema,
  destinationSchema,
  tourDateSchema,
  tourDateRescheduleSchema,
  tourDatePricingSchema,
  tourSchema,
  updateBookingStatusSchema,
} from "@/lib/validations";
import { moveToBin } from "@/lib/recycle-bin";

// ---------------------------------------------------------------------------
// Countries
// ---------------------------------------------------------------------------

export async function createCountry(input: unknown) {
  const denied = await denyUnless("countries", "edit");
  if (denied) return denied;
  const parsed = countrySchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.country.create({ data: parsed.data });
  revalidatePath("/admin/countries");
  revalidatePath("/countries");
  revalidatePath("/destinations");
  revalidatePath("/api/destination-regions");
  return { success: true };
}

export async function updateCountry(id: string, input: unknown) {
  const denied = await denyUnless("countries", "edit");
  if (denied) return denied;
  const parsed = countrySchema.partial().safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.country.update({ where: { id }, data: parsed.data });
  revalidatePath("/admin/countries");
  revalidatePath("/countries");
  revalidatePath("/destinations");
  revalidatePath("/api/destination-regions");
  return { success: true };
}

export async function deleteCountry(id: string) {
  const denied = await denyUnless("countries", "delete");
  if (denied) return denied;
  try {
    await moveToBin("country", id, (tx) => tx.country.delete({ where: { id } }));
  } catch {
    return { success: false, error: "Could not delete this country. Reassign or remove its guide profiles first." };
  }
  revalidatePath("/admin/countries");
  revalidatePath("/countries");
  revalidatePath("/destinations");
  revalidatePath("/api/destination-regions");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Destinations
// ---------------------------------------------------------------------------

export async function createDestination(input: unknown) {
  const denied = await denyUnless("destinations", "edit");
  if (denied) return denied;
  const parsed = destinationSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.destination.create({ data: parsed.data });
  revalidatePath("/admin/destinations");
  revalidatePath("/destinations");
  return { success: true };
}

export async function updateDestination(id: string, input: unknown) {
  const denied = await denyUnless("destinations", "edit");
  if (denied) return denied;
  const parsed = destinationSchema.partial().safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.destination.update({ where: { id }, data: parsed.data });
  revalidatePath("/admin/destinations");
  revalidatePath("/destinations");
  return { success: true };
}

export async function deleteDestination(id: string) {
  const denied = await denyUnless("destinations", "delete");
  if (denied) return denied;
  try {
    await moveToBin("destination", id, (tx) => tx.destination.delete({ where: { id } }));
  } catch {
    return { success: false, error: "Could not delete this destination. Remove its tours first." };
  }
  revalidatePath("/admin/destinations");
  revalidatePath("/destinations");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Tours
// ---------------------------------------------------------------------------

export async function createTour(input: unknown) {
  const denied = await denyUnless("tours", "edit");
  if (denied) return denied;
  const parsed = tourSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const { images, itinerary, ...rest } = parsed.data;

  const tour = await prisma.tour.create({
    data: {
      ...rest,
      images: { create: images.map((img, i) => ({ url: img.url, alt: img.alt ?? "", isMain: img.isMain ?? i === 0, position: i })) },
      itinerary: { create: itinerary },
    },
  });

  revalidatePath("/admin/tours");
  revalidatePath("/tours");
  return { success: true, id: tour.id };
}

export async function updateTour(id: string, input: unknown) {
  const denied = await denyUnless("tours", "edit");
  if (denied) return denied;
  const parsed = tourSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const { images, itinerary, ...rest } = parsed.data;

  await prisma.$transaction(async (tx) => {
    const current = await tx.tour.findUnique({
      where: { id },
      select: { price: true, tourDates: { select: { id: true, specialPrice: true } } },
    });
    if (!current) throw new Error("Tour no longer exists");

    await tx.tour.update({ where: { id }, data: rest });

    if (current.price !== rest.price) {
      for (const tourDate of current.tourDates) {
        if (!tourDate.specialPrice || tourDate.specialPrice >= current.price) continue;
        const discountPercent = ((current.price - tourDate.specialPrice) / current.price) * 100;
        const recalculatedPrice = Math.round(rest.price * (1 - discountPercent / 100));
        await tx.tourDate.update({
          where: { id: tourDate.id },
          data: { specialPrice: recalculatedPrice },
        });
      }
    }

    await tx.tourImage.deleteMany({ where: { tourId: id } });
    await tx.itineraryItem.deleteMany({ where: { tourId: id } });
    await tx.tourImage.createMany({
      data: images.map((img, i) => ({ tourId: id, url: img.url, alt: img.alt ?? "", isMain: img.isMain ?? i === 0, position: i })),
    });
    await tx.itineraryItem.createMany({ data: itinerary.map((it) => ({ ...it, tourId: id })) });
  });

  revalidatePath("/admin/tours");
  revalidatePath("/tours");
  revalidatePath(`/tours/${parsed.data.slug}`);
  revalidatePath("/");
  revalidatePath("/admin/tour-dates");
  return { success: true };
}

export async function deleteTour(id: string) {
  const denied = await denyUnless("tours", "delete");
  if (denied) return denied;
  try {
    await moveToBin("tour", id, (tx) => tx.tour.delete({ where: { id } }));
  } catch {
    return { success: false, error: "Could not delete this tour. Existing bookings or guide-assignment history are linked; archive it instead." };
  }
  revalidatePath("/admin/tours");
  revalidatePath("/tours");
  return { success: true };
}

export async function toggleTourStatus(id: string) {
  const denied = await denyUnless("tours", "edit");
  if (denied) return denied;
  let status: "PUBLISHED" | "ARCHIVED";
  try {
    const tour = await prisma.tour.findUniqueOrThrow({ where: { id } });
    status = tour.status === "PUBLISHED" ? "ARCHIVED" : "PUBLISHED";
    await prisma.tour.update({ where: { id }, data: { status } });
  } catch (error) {
    console.error(`Could not toggle tour status (${id}):`, error);
    return { success: false as const, error: "Could not update this tour's status. Please try again." };
  }

  revalidatePath("/admin/tours");
  revalidatePath("/tours");
  return { success: true as const, status };
}

// ---------------------------------------------------------------------------
// Tour dates
// ---------------------------------------------------------------------------

export async function createTourDate(input: unknown) {
  const denied = await denyUnless("tourDates", "edit");
  if (denied) return denied;
  const parsed = tourDateSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const { discountEndsAt, ...tourDate } = parsed.data;
  await prisma.tourDate.create({
    // An end date only means something when there is a discount.
    data: { ...tourDate, discountEndsAt: tourDate.specialPrice ? discountEndsAt ?? null : null },
  });
  revalidatePath("/admin/tour-dates");
  revalidatePath("/tours");
  revalidatePath("/");
  return { success: true };
}

export async function updateTourDatePrice(id: string, input: unknown) {
  const denied = await denyUnless("tourDates", "edit");
  if (denied) return denied;
  const parsed = tourDatePricingSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    const tourDate = await prisma.tourDate.findUnique({
      where: { id },
      include: { tour: { select: { price: true } } },
    });
    if (!tourDate) return { success: false, error: "This tour date no longer exists." };

    const specialPrice = parsed.data.discountPercent === null
      ? null
      : Math.round(tourDate.tour.price * (1 - parsed.data.discountPercent / 100));
    // Discounts are never open-ended: a time limit is set in Tour dates → Edit date & price.
    if (specialPrice !== null && !tourDate.discountEndsAt) {
      return { success: false, error: "Set how many days the discount lasts before adding it." };
    }

    await prisma.tourDate.update({
      where: { id },
      data: specialPrice === null ? { specialPrice, discountEndsAt: null } : { specialPrice },
    });
  } catch (error) {
    console.error(`Updating tour date price (${id}) failed`, error);
    return { success: false, error: "Could not update the special price." };
  }

  revalidatePath("/admin/tour-dates");
  revalidatePath("/tours");
  revalidatePath("/tours/[slug]", "page");
  revalidatePath("/");
  return { success: true };
}

export async function rescheduleTourDate(id: string, input: unknown) {
  const denied = await denyUnless("tourDates", "edit");
  if (denied) return denied;
  const parsed = tourDateRescheduleSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "TourDate" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.tourDate.findUnique({
        where: { id },
        select: { id: true, guideAssignments: { where: { status: "ACTIVE" }, select: { guideId: true } } },
      });
      if (!current) return { error: "This tour date no longer exists. Refresh and try again." };

      const guideIds = [...new Set(current.guideAssignments.map((assignment) => assignment.guideId))].sort();
      for (const guideId of guideIds) {
        await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "TourGuide" WHERE "id" = ${guideId} FOR UPDATE`;
      }

      for (const guideId of guideIds) {
        const conflictingAssignment = await tx.tourGuideAssignment.findFirst({
          where: {
            guideId,
            status: "ACTIVE",
            tourDateId: { not: id },
            tourDate: {
              startDate: { lte: parsed.data.endDate },
              endDate: { gte: parsed.data.startDate },
            },
          },
          select: { id: true },
        });
        if (conflictingAssignment) {
          return { error: "The new dates conflict with another tour assigned to this guide. Reassign the guide before rescheduling." };
        }
      }

      const data = parsed.data.specialPrice === null ? { ...parsed.data, discountEndsAt: null } : parsed.data;
      await tx.tourDate.update({ where: { id }, data });
      return { error: null };
    });

    if (result.error) return { success: false, error: result.error };
  } catch (error) {
    console.error(`Rescheduling tour date (${id}) failed:`, error);
    return { success: false, error: "Unable to reschedule this tour. Refresh and try again." };
  }

  revalidatePath("/admin/tour-dates");
  revalidatePath("/admin/tour-assignments");
  revalidatePath("/tours");
  revalidatePath("/tours/[slug]", "page");
  revalidatePath("/");
  return { success: true };
}

export async function disableTourDate(id: string, isDisabled: boolean) {
  const denied = await denyUnless("tourDates", "edit");
  if (denied) return denied;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.tourDate.update({ where: { id }, data: { isDisabled } });
      if (isDisabled) {
        await tx.tourGuideAssignment.updateMany({
          where: { tourDateId: id, status: "ACTIVE" },
          data: { status: "CANCELLED", unassignedAt: new Date() },
        });
      }
    });
  } catch (error) {
    console.error("Updating tour date status failed:", error);
    return { success: false, error: "Unable to update this tour date. Refresh and try again." };
  }
  revalidatePath("/admin/tour-dates");
  revalidatePath("/admin/tour-assignments");
  revalidatePath("/");
  return { success: true };
}

export async function deleteTourDate(id: string) {
  const denied = await denyUnless("tourDates", "delete");
  if (denied) return denied;
  try {
    await moveToBin("tourDate", id, (tx) => tx.tourDate.delete({ where: { id } }));
  } catch {
    return { success: false, error: "Could not delete this date. Existing bookings or guide-assignment history are linked; disable it instead." };
  }
  revalidatePath("/admin/tour-dates");
  revalidatePath("/");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

export async function updateBookingStatus(input: unknown) {
  const denied = await denyUnless("bookings", "edit");
  if (denied) return denied;
  const parsed = updateBookingStatusSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  const { bookingId, ...data } = parsed.data;
  await prisma.booking.update({ where: { id: bookingId }, data });
  // Marked as paid by staff (e.g. cash or bank transfer): send the customer's ticket too.
  if (data.paymentStatus === "PAID") await notifyBookingPaid(bookingId);
  revalidatePath("/admin/bookings");
  revalidatePath("/account/bookings");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

const reviewModerationSchema = z.object({
  id: z.string().uuid(),
  status: z.nativeEnum(ReviewStatus),
  moderationNote: z.string().trim().max(1000).optional(),
});

export async function moderateReview(input: unknown) {
  const denied = await denyUnless("reviews", "edit");
  if (denied) return denied;
  const admin = (await getStaffAccess())!.user;
  const parsed = reviewModerationSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid review moderation request." };

  const current = await prisma.review.findUnique({
    where: { id: parsed.data.id },
    select: { tour: { select: { slug: true } } },
  });
  if (!current) return { success: false, error: "This review no longer exists." };

  try {
    await prisma.review.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        isPublished: parsed.data.status === ReviewStatus.APPROVED,
        moderationNote: parsed.data.moderationNote || null,
        reviewedAt: new Date(),
        reviewedById: admin.id,
      },
    });
  } catch (error) {
    console.error(`Moderating review (${parsed.data.id}) failed:`, error);
    return { success: false, error: "Could not update this review. Refresh and try again." };
  }

  revalidatePath("/admin/reviews");
  revalidatePath("/account/feedback");
  revalidatePath("/");
  if (current.tour?.slug) revalidatePath(`/tours/${current.tour.slug}`);
  return { success: true as const };
}

export async function deleteReview(id: string) {
  const denied = await denyUnless("reviews", "delete");
  if (denied) return denied;
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return { success: false, error: "Invalid review record." };
  const current = await prisma.review.findUnique({
    where: { id: parsed.data },
    select: { tour: { select: { slug: true } } },
  });
  if (!current) return { success: false, error: "This review no longer exists." };
  try {
    await moveToBin("review", parsed.data, (tx) => tx.review.delete({ where: { id: parsed.data } }));
  } catch (error) {
    console.error(`Deleting review (${parsed.data}) failed:`, error);
    return { success: false, error: "Could not delete this review. Refresh and try again." };
  }
  revalidatePath("/admin/reviews");
  revalidatePath("/account/feedback");
  revalidatePath("/");
  if (current.tour?.slug) revalidatePath(`/tours/${current.tour.slug}`);
  return { success: true as const };
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export async function setUserRole(id: string, role: Role) {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  if (!["USER", "STAFF", "ADMIN", "MANAGER", "BOSS"].includes(role)) {
    return { success: false as const, error: "Unknown role." };
  }
  const target = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  if (!target) return { success: false as const, error: "Account not found." };
  if (target.role === "BOSS" && role !== "BOSS") {
    const bosses = await prisma.user.count({ where: { role: "BOSS" } });
    if (bosses <= 1) return { success: false as const, error: "There must always be at least one Boss." };
  }
  await prisma.user.update({ where: { id }, data: { role } });
  revalidatePath("/admin/customers");
  revalidatePath("/admin/employees");
  return { success: true as const };
}

export async function updateContactMessageStatus(id: string, status: "NEW" | "IN_PROGRESS" | "RESOLVED") {
  const denied = await denyUnless("messages", "edit");
  if (denied) return denied;
  const validStatus = ["NEW", "IN_PROGRESS", "RESOLVED"].includes(status);

  if (!validStatus) {
    return { success: false, error: "Invalid message status." };
  }

  await prisma.contactMessage.update({ where: { id }, data: { status } });
  revalidatePath("/admin/contact");
  return { success: true };
}

// ---------------------------------------------------------------------------
// Site settings: homepage deals
// ---------------------------------------------------------------------------

export async function updateDealSettings(input: unknown) {
  const denied = await denyUnless("settings", "edit");
  if (denied) return denied;
  const parsed = dealSettingsSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.siteSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...parsed.data },
    update: parsed.data,
  });
  revalidatePath("/admin/settings");
  revalidatePath("/");
  return { success: true };
}

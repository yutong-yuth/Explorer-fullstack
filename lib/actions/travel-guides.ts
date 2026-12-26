"use server";

import { denyUnless, getStaffAccess } from "@/lib/permissions";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";


import { prisma } from "@/lib/db";
import {
  tourGuideAssignmentSchema,
  tourGuideSchema,
  travelArticleSchema,
  travelCategorySchema,
} from "@/lib/validations";

function actionError(operation: string, error: unknown) {
  console.error(`${operation} failed:`, error);
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return "That slug or email is already in use.";
    if (error.code === "P2025") return "This record no longer exists. Refresh and try again.";
    if (error.code === "P2003") return "A linked record is missing or still in use. Refresh and check your selections.";
  }
  return "Unable to complete this request. Please try again.";
}

function revalidateTravelGuidePaths() {
  revalidatePath("/travel-guides");
  revalidatePath("/admin/travel-articles");
  revalidatePath("/admin/guides");
  revalidatePath("/sitemap.xml");
}

export async function createTravelCategory(input: unknown) {
  const denied = await denyUnless("articles", "edit");
  if (denied) return denied;
  const parsed = travelCategorySchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    await prisma.travelCategory.create({ data: parsed.data });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Creating travel category", error) };
  }
}

export async function updateTravelCategory(id: string, input: unknown) {
  const denied = await denyUnless("articles", "edit");
  if (denied) return denied;
  const parsed = travelCategorySchema.partial().safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    await prisma.travelCategory.update({ where: { id }, data: parsed.data });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Updating travel category", error) };
  }
}

export async function setTravelCategoryActive(id: string, isActive: boolean) {
  const denied = await denyUnless("articles", "edit");
  if (denied) return denied;
  try {
    await prisma.travelCategory.update({ where: { id }, data: { isActive } });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Updating travel category status", error) };
  }
}

export async function createTravelArticle(input: unknown) {
  const denied = await denyUnless("articles", "edit");
  if (denied) return denied;
  const parsed = travelArticleSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    await prisma.travelArticle.create({
      data: {
        ...parsed.data,
        publishedAt: parsed.data.status === "PUBLISHED" ? new Date() : null,
      },
    });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Creating travel article", error) };
  }
}

export async function updateTravelArticle(id: string, input: unknown) {
  const denied = await denyUnless("articles", "edit");
  if (denied) return denied;
  const parsed = travelArticleSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    const existing = await prisma.travelArticle.findUnique({ where: { id }, select: { publishedAt: true } });
    if (!existing) return { success: false, error: "This article no longer exists. Refresh and try again." };
    await prisma.travelArticle.update({
      where: { id },
      data: {
        ...parsed.data,
        publishedAt: parsed.data.status === "PUBLISHED" ? existing.publishedAt ?? new Date() : existing.publishedAt,
      },
    });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Updating travel article", error) };
  }
}

export async function archiveTravelArticle(id: string) {
  const denied = await denyUnless("articles", "delete");
  if (denied) return denied;
  try {
    await prisma.travelArticle.update({ where: { id }, data: { status: "ARCHIVED" } });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Archiving travel article", error) };
  }
}

export async function createTourGuide(input: unknown) {
  const denied = await denyUnless("guides", "edit");
  if (denied) return denied;
  const parsed = tourGuideSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    await prisma.tourGuide.create({ data: parsed.data });
    revalidateTravelGuidePaths();
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Creating tour guide", error) };
  }
}

export async function updateTourGuide(id: string, input: unknown) {
  const denied = await denyUnless("guides", "edit");
  if (denied) return denied;
  const parsed = tourGuideSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "TourGuide" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.tourGuide.findUnique({ where: { id }, select: { id: true } });
      if (!current) return { missing: true, assignments: 0 };

      const becomesUnavailable = parsed.data.status !== "ACTIVE" || !parsed.data.isVerified;
      const upcomingAssignments = becomesUnavailable
        ? await tx.tourGuideAssignment.count({
            where: { guideId: id, status: "ACTIVE", tourDate: { endDate: { gte: new Date() } } },
          })
        : 0;
      await tx.tourGuide.update({ where: { id }, data: parsed.data });
      return { missing: false, assignments: upcomingAssignments };
    });

    if (result.missing) return { success: false, error: "This guide no longer exists. Refresh and try again." };
    revalidateTravelGuidePaths();
    revalidatePath("/admin/tour-assignments");
    return { success: true, upcomingAssignments: result.assignments };
  } catch (error) {
    return { success: false, error: actionError("Updating tour guide", error) };
  }
}

export async function deactivateTourGuide(id: string) {
  const denied = await denyUnless("guides", "delete");
  if (denied) return denied;
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "TourGuide" WHERE "id" = ${id} FOR UPDATE`;
      const guide = await tx.tourGuide.findUnique({ where: { id }, select: { id: true } });
      if (!guide) return { missing: true, assignments: 0 };
      const assignments = await tx.tourGuideAssignment.count({
        where: { guideId: id, status: "ACTIVE", tourDate: { endDate: { gte: new Date() } } },
      });
      await tx.tourGuide.update({ where: { id }, data: { status: "INACTIVE" } });
      return { missing: false, assignments };
    });

    if (result.missing) return { success: false, error: "This guide no longer exists. Refresh and try again." };
    revalidateTravelGuidePaths();
    revalidatePath("/admin/tour-assignments");
    return { success: true, upcomingAssignments: result.assignments };
  } catch (error) {
    return { success: false, error: actionError("Deactivating tour guide", error) };
  }
}

export async function assignGuideToTourDate(input: unknown) {
  const denied = await denyUnless("assignments", "edit");
  if (denied) return denied;
  const admin = (await getStaffAccess())!.user;
  const parsed = tourGuideAssignmentSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };
  const { tourDateId, guideId } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const lockedDates = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "TourDate" WHERE "id" = ${tourDateId} FOR UPDATE
      `;
      if (lockedDates.length === 0) return { error: "The tour date no longer exists." };

      const tourDate = await tx.tourDate.findUnique({
        where: { id: tourDateId },
        include: { tour: { select: { title: true } } },
      });
      if (!tourDate) return { error: "The tour date no longer exists." };
      if (tourDate.isDisabled) return { error: "This tour date is disabled." };
      if (tourDate.endDate < new Date()) return { error: "A guide cannot be assigned to a tour that has already ended." };

      const activeAssignments = await tx.tourGuideAssignment.findMany({
        where: { tourDateId, status: "ACTIVE" },
        select: { id: true, guideId: true },
        orderBy: { assignedAt: "desc" },
      });
      if (activeAssignments.length > 1) return { error: "This tour date has multiple active assignments. Resolve them before continuing." };

      const current = activeAssignments[0];
      if (!guideId) {
        if (current) {
          await tx.tourGuideAssignment.update({
            where: { id: current.id },
            data: { status: "CANCELLED", unassignedAt: new Date() },
          });
        }
        return { error: null as string | null };
      }

      const guideIdsToLock = [...new Set([current?.guideId, guideId].filter((value): value is string => Boolean(value)))].sort();
      for (const id of guideIdsToLock) {
        await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "TourGuide" WHERE "id" = ${id} FOR UPDATE`;
      }

      const guide = await tx.tourGuide.findUnique({
        where: { id: guideId },
        select: { id: true, status: true, isVerified: true },
      });
      if (!guide || guide.status !== "ACTIVE" || !guide.isVerified) {
        return { error: "Only active, verified tour guides can be assigned." };
      }
      if (current?.guideId === guideId) return { error: null as string | null };

      const conflictingAssignment = await tx.tourGuideAssignment.findFirst({
        where: {
          guideId,
          status: "ACTIVE",
          tourDateId: { not: tourDateId },
          tourDate: {
            startDate: { lte: tourDate.endDate },
            endDate: { gte: tourDate.startDate },
          },
        },
        include: { tourDate: { include: { tour: { select: { title: true } } } } },
      });
      if (conflictingAssignment) {
        const conflict = conflictingAssignment.tourDate;
        return {
          error: `This guide is already assigned to ${conflict.tour.title} (${conflict.startDate.toLocaleDateString()}–${conflict.endDate.toLocaleDateString()}).`,
        };
      }

      if (current) {
        await tx.tourGuideAssignment.update({
          where: { id: current.id },
          data: { status: "REPLACED", unassignedAt: new Date() },
        });
      }
      await tx.tourGuideAssignment.create({
        data: { tourDateId, guideId, assignedById: admin.id },
      });
      return { error: null as string | null };
    });

    if (result.error) return { success: false, error: result.error };
    revalidatePath("/admin/tour-assignments");
    return { success: true };
  } catch (error) {
    return { success: false, error: actionError("Assigning tour guide", error) };
  }
}

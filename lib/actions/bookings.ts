"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { activeSpecialPrice } from "@/lib/tour-pricing";
import { generateBookingReference } from "@/lib/utils";
import { createBookingSchema } from "@/lib/validations";

export interface CreateBookingResult {
  success: boolean;
  bookingId?: string;
  reference?: string;
  error?: string;
}

export async function createBooking(input: unknown): Promise<CreateBookingResult> {
  const user = await requireUser();

  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid booking details." };
  }
  const data = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const tourDate = await tx.tourDate.findUnique({
        where: { id: data.tourDateId },
        include: { tour: true },
      });

      if (!tourDate || tourDate.tourId !== data.tourId) {
        throw new Error("This tour date is no longer available.");
      }
      if (tourDate.isDisabled) {
        throw new Error("This departure date has been disabled.");
      }
      if (tourDate.bookedSlots + data.travelers > tourDate.availableSlots) {
        throw new Error("Not enough slots remaining for this date.");
      }

      // A discount whose end date has passed no longer applies, even if not yet cleared.
      const pricePerPerson = activeSpecialPrice(tourDate) ?? tourDate.tour.price;
      const totalPrice = pricePerPerson * data.travelers;

      let reference = generateBookingReference();
      // Guard against the (rare) reference collision.
      for (let attempt = 0; attempt < 5; attempt++) {
        const clash = await tx.booking.findUnique({ where: { reference } });
        if (!clash) break;
        reference = generateBookingReference();
      }

      const booking = await tx.booking.create({
        data: {
          reference,
          userId: user.id,
          tourId: data.tourId,
          tourDateId: data.tourDateId,
          travelers: data.travelers,
          pricePerPerson,
          totalPrice,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone,
          notes: data.notes,
          status: "PENDING",
          paymentStatus: "UNPAID",
          travelerDetails: {
            create: data.travelerDetails.map((t) => ({
              fullName: t.fullName,
              email: t.email || null,
              phone: t.phone || null,
              nationality: t.nationality,
            })),
          },
        },
      });

      await tx.tourDate.update({
        where: { id: tourDate.id },
        data: { bookedSlots: { increment: data.travelers } },
      });

      return booking;
    });

    revalidatePath("/account/bookings");
    revalidatePath("/admin/bookings");

    return { success: true, bookingId: result.id, reference: result.reference };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Could not create booking." };
  }
}

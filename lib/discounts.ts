import { prisma } from "@/lib/db";

/**
 * Removes special prices whose discount window has ended, so the departure
 * goes back to the tour's regular price and drops out of "Save Your Budget".
 * Cheap when nothing has expired (indexed, no rows touched).
 */
export async function expireEndedDiscounts() {
  try {
    const { count } = await prisma.tourDate.updateMany({
      where: { discountEndsAt: { lte: new Date() } },
      data: { specialPrice: null, discountEndsAt: null },
    });
    return count;
  } catch (error) {
    // Pricing code also checks discountEndsAt, so a failed cleanup never shows an expired price.
    console.error("Could not clear ended discounts", error);
    return 0;
  }
}

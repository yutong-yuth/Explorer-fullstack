export interface TourPriceDate {
  startDate: Date;
  specialPrice: number | null;
  availableSlots: number;
  bookedSlots: number;
  isDisabled?: boolean;
  /** When the special price stops applying. Null/undefined = until departure. */
  discountEndsAt?: Date | null;
}

/** True while a departure's special price still applies. */
export function isDiscountActive(date: { discountEndsAt?: Date | string | null }, now = new Date()) {
  if (!date.discountEndsAt) return true;
  return new Date(date.discountEndsAt) > now;
}

/** The special price if its discount window is still open, otherwise null (regular price). */
export function activeSpecialPrice(
  date: { specialPrice: number | null; discountEndsAt?: Date | string | null },
  now = new Date()
) {
  return date.specialPrice !== null && isDiscountActive(date, now) ? date.specialPrice : null;
}

export function getBestTourDiscount(price: number, dates: TourPriceDate[]) {
  if (price <= 0) return null;

  const now = new Date();
  let best: { price: number; discountPercent: number; startDate: Date; endsAt: Date | null } | null = null;

  for (const date of dates) {
    if (
      date.isDisabled ||
      date.startDate < now ||
      date.bookedSlots >= date.availableSlots ||
      date.specialPrice === null ||
      !isDiscountActive(date, now) ||
      date.specialPrice <= 0 ||
      date.specialPrice >= price
    ) {
      continue;
    }

    const discountPercent = Math.round(((price - date.specialPrice) / price) * 100);
    if (discountPercent <= 0) continue;

    if (!best || discountPercent > best.discountPercent) {
      best = { price: date.specialPrice, discountPercent, startDate: date.startDate, endsAt: date.discountEndsAt ?? null };
    }
  }

  return best;
}

export function getTourCardPricing(price: number, dates: TourPriceDate[]) {
  const discount = getBestTourDiscount(price, dates);
  return discount
    ? { price: discount.price, originalPrice: price, discountPercent: discount.discountPercent }
    : { price };
}

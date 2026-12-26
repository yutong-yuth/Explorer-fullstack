import { prisma } from "@/lib/db";
import { expireEndedDiscounts } from "@/lib/discounts";

import { TourDatesTable } from "./tour-dates-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage tour dates" };

export default async function AdminTourDatesPage() {
  await requirePageAccess("tourDates");
  await expireEndedDiscounts();
  const [tourDates, tours] = await Promise.all([
    prisma.tourDate.findMany({ include: { tour: true }, orderBy: { startDate: "asc" } }),
    prisma.tour.findMany({ select: { id: true, title: true, price: true }, orderBy: { title: "asc" } }),
  ]);

  return (
    <div>
      <h1 className="font-display text-3xl">Tour dates</h1>
      <p className="mt-1 text-muted-foreground">Manage departure schedules, slots, and special pricing. Each discount can have an end date; once it passes, the discount is removed automatically.</p>
      <p className="mt-2 text-sm text-muted-foreground">Add a departure date for each month you want a tour to be available. Dates are entered and managed by admins.</p>
      <TourDatesTable tourDates={tourDates} tours={tours} />
    </div>
  );
}

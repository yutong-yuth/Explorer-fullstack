import { prisma } from "@/lib/db";

import { BookingsTable } from "./bookings-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage bookings" };

export default async function AdminBookingsPage({ searchParams }: { searchParams: { status?: string } }) {
  await requirePageAccess("bookings");
  const bookings = await prisma.booking.findMany({
    where: searchParams.status ? { status: searchParams.status as any } : undefined,
    include: {
      user: true,
      tour: true,
      tourDate: true,
      paymentAttempts: { where: { provider: "BAKONG_MANUAL" }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <h1 className="font-display text-3xl">Bookings</h1>
      <p className="mt-1 text-muted-foreground">{bookings.length} bookings</p>
      <BookingsTable bookings={bookings} activeStatus={searchParams.status} />
    </div>
  );
}

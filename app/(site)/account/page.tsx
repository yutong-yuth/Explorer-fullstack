import { format } from "date-fns";
import { BadgeCheck, CalendarClock, MapPin } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import { LocalizedText } from "@/lib/language";

export const metadata = { title: "My account" };

export default async function AccountOverviewPage() {
  const user = await requireUser();
  const now = new Date();

  const [upcoming, bookingCount, paidTotal, completedTrips, feedbackCount, profile] = await Promise.all([
    prisma.booking.findMany({
      where: { userId: user.id, status: { in: ["PENDING", "CONFIRMED"] }, tourDate: { startDate: { gte: now } } },
      include: { tour: true, tourDate: true },
      orderBy: { tourDate: { startDate: "asc" } },
      take: 3,
    }),
    prisma.booking.count({ where: { userId: user.id } }),
    prisma.booking.aggregate({
      where: { userId: user.id, paymentStatus: "PAID" },
      _sum: { totalPrice: true },
    }),
    prisma.booking.count({ where: { userId: user.id, status: "COMPLETED" } }),
    prisma.review.count({ where: { userId: user.id } }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, phone: true, nationality: true, city: true, dateOfBirth: true, image: true },
    }),
  ]);
  const completedProfileFields = [
    profile?.name,
    profile?.phone,
    profile?.nationality,
    profile?.city,
    profile?.dateOfBirth,
    profile?.image,
  ].filter(Boolean).length;
  const profileProgress = Math.round((completedProfileFields / 6) * 100);
  const profileComplete = profileProgress === 100;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display text-3xl"><LocalizedText text="Welcome back" />{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
        <p className="mt-1 text-muted-foreground"><LocalizedText text="Here's a snapshot of your travel with Explore." /></p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <p className="text-sm text-muted-foreground"><LocalizedText text="Total bookings" /></p>
          <p className="mt-2 truncate font-display text-2xl sm:text-3xl">{bookingCount}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <p className="text-sm text-muted-foreground"><LocalizedText text="Completed trips" /></p>
          <p className="mt-2 truncate font-display text-2xl sm:text-3xl">{completedTrips}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <p className="text-sm text-muted-foreground"><LocalizedText text="Total paid" /></p>
          <p className="mt-2 truncate font-display text-2xl sm:text-3xl">{formatCurrency(paidTotal._sum.totalPrice ?? 0)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <p className="text-sm text-muted-foreground"><LocalizedText text="Feedback shared" /></p>
          <p className="mt-2 truncate font-display text-2xl sm:text-3xl">{feedbackCount}</p>
        </div>
      </div>

      <Link href="/account/profile" className="block rounded-2xl border border-border bg-card p-5 transition hover:shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium">
              <LocalizedText text={profileComplete ? "Profile complete" : "Profile completion"} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground"><LocalizedText text="Add a few details to make booking and trip support easier." /></p>
          </div>
          <span className={`flex items-center gap-1 text-sm font-semibold ${profileComplete ? "text-green-600 dark:text-green-400" : "text-primary"}`}>
            {profileComplete && <BadgeCheck className="h-4 w-4" aria-label="Verified" />}
            {profileProgress}%
          </span>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Profile completion" aria-valuenow={profileProgress} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full transition-all ${profileComplete ? "bg-green-600 dark:bg-green-400" : "bg-primary"}`} style={{ width: `${profileProgress}%` }} />
        </div>
      </Link>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl"><LocalizedText text="Upcoming trips" /></h2>
          <Link href="/account/bookings" className="text-sm font-medium text-primary hover:underline">
            <LocalizedText text="View all" />
          </Link>
        </div>

        {upcoming.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border py-14 text-center">
            <p className="text-sm text-muted-foreground"><LocalizedText text="No upcoming trips yet." /></p>
            <Link href="/tours" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
              <LocalizedText text="Browse tours" /> →
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {upcoming.map((b) => (
              <Link
                key={b.id}
                href={`/account/bookings/${b.id}`}
                className="flex items-center justify-between rounded-xl border border-border bg-card p-4 transition hover:shadow-sm"
              >
                <div>
                  <p className="font-medium">{b.tour.title}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" /> {format(b.tourDate.startDate, "MMM d, yyyy")}
                    <MapPin className="ml-2 h-3.5 w-3.5" /> {b.travelers} <LocalizedText text="travelers" />
                  </p>
                </div>
                <Badge variant={b.status === "CONFIRMED" ? "success" : "warning"}><LocalizedText text={b.status} /></Badge>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

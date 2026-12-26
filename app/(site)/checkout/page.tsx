import { notFound, redirect } from "next/navigation";

import { CheckoutLayout, OrderSummary } from "@/components/checkout/checkout-shell";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { activeSpecialPrice } from "@/lib/tour-pricing";
import { DetailsForm } from "./details-form";

export const metadata = { title: "Checkout" };
export const dynamic = "force-dynamic";

export default async function CheckoutDetailsPage({
  searchParams,
}: {
  searchParams: { tour?: string; date?: string; travelers?: string };
}) {
  const query = new URLSearchParams(searchParams as Record<string, string>).toString();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(`/checkout?${query}`)}`);
  if (!searchParams.tour || !searchParams.date) notFound();

  const [tour, profile] = await Promise.all([
    prisma.tour.findUnique({
      where: { slug: searchParams.tour },
      include: {
        images: { orderBy: { position: "asc" }, take: 1 },
        destination: { select: { name: true } },
        country: { select: { name: true } },
        tourDates: { where: { id: searchParams.date } },
      },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, email: true, phone: true, nationality: true },
    }),
  ]);
  const tourDate = tour?.tourDates[0];
  if (!tour || tour.status !== "PUBLISHED" || !tourDate) notFound();

  const remaining = Math.max(tourDate.availableSlots - tourDate.bookedSlots, 0);
  if (tourDate.isDisabled || tourDate.startDate < new Date() || remaining <= 0) {
    redirect(`/tours/${tour.slug}#booking-widget`);
  }
  const requested = Number.parseInt(searchParams.travelers ?? "1", 10);
  const travelers = Math.min(Math.max(Number.isFinite(requested) ? requested : 1, 1), tour.maxTravelers, remaining, 20);
  const pricePerPerson = activeSpecialPrice(tourDate) ?? tour.price;

  return (
    <CheckoutLayout
      current={1}
      backHref={`/tours/${tour.slug}`}
      backLabel="Back to tour"
      summary={
        <OrderSummary
          tourTitle={tour.title}
          tourSlug={tour.slug}
          image={tour.images[0]?.url}
          place={`${tour.destination.name}, ${tour.country.name}`}
          durationDays={tour.durationDays}
          startDate={tourDate.startDate}
          endDate={tourDate.endDate}
          travelers={travelers}
          basePrice={tour.price}
          pricePerPerson={pricePerPerson}
        />
      }
    >
      <DetailsForm
        tourId={tour.id}
        tourDateId={tourDate.id}
        travelers={travelers}
        defaults={{
          name: profile?.name ?? "",
          email: profile?.email ?? "",
          phone: profile?.phone ?? "",
          nationality: profile?.nationality ?? "",
        }}
      />
    </CheckoutLayout>
  );
}

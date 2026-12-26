import { notFound } from "next/navigation";

import { prisma } from "@/lib/db";

import { TourForm } from "../../tour-form";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Edit tour" };

export default async function EditTourPage({ params }: { params: { id: string } }) {
  await requirePageAccess("tours");
  const [tour, countries, destinations] = await Promise.all([
    prisma.tour.findUnique({
      where: { id: params.id },
      include: { images: { orderBy: { position: "asc" } }, itinerary: { orderBy: { dayNumber: "asc" } } },
    }),
    prisma.country.findMany({ orderBy: { name: "asc" } }),
    prisma.destination.findMany({ orderBy: { name: "asc" } }),
  ]);

  if (!tour) notFound();

  return (
    <div>
      <h1 className="font-display text-3xl">Edit tour</h1>
      <div className="mt-6 max-w-3xl">
        <TourForm
          tourId={tour.id}
          countries={countries}
          destinations={destinations}
          initialValues={{
            title: tour.title,
            slug: tour.slug,
            summary: tour.summary,
            description: tour.description,
            countryId: tour.countryId,
            destinationId: tour.destinationId,
            durationDays: tour.durationDays,
            price: tour.price / 100,
            maxTravelers: tour.maxTravelers,
            tourType: tour.tourType,
            status: tour.status,
            meetingPoint: tour.meetingPoint,
            included: tour.included.join(", "),
            excluded: tour.excluded.join(", "),
            isFeatured: tour.isFeatured,
            images: tour.images.map((i) => ({ url: i.url, alt: i.alt })),
            itinerary: tour.itinerary.map((i) => ({ dayNumber: i.dayNumber, title: i.title, description: i.description })),
          }}
        />
      </div>
    </div>
  );
}

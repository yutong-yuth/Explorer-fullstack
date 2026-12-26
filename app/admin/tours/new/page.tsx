import { prisma } from "@/lib/db";

import { TourForm } from "../tour-form";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Add tour" };

export default async function NewTourPage() {
  await requirePageAccess("tours");
  const [countries, destinations] = await Promise.all([
    prisma.country.findMany({ orderBy: { name: "asc" } }),
    prisma.destination.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <h1 className="font-display text-3xl">Add tour</h1>
      <div className="mt-6 max-w-3xl">
        <TourForm
          countries={countries}
          destinations={destinations}
          initialValues={{
            title: "",
            slug: "",
            summary: "",
            description: "",
            countryId: countries[0]?.id ?? "",
            destinationId: "",
            durationDays: 3,
            price: 100,
            maxTravelers: 20,
            tourType: "CULTURAL",
            status: "DRAFT",
            meetingPoint: "",
            included: "",
            excluded: "",
            isFeatured: false,
            images: [{ url: "", alt: "" }],
            itinerary: [{ dayNumber: 1, title: "Arrival", description: "" }],
          }}
        />
      </div>
    </div>
  );
}

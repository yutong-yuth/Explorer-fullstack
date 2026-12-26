"use client";

import { useRouter } from "next/navigation";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { deleteTour } from "@/lib/actions/admin";

export function DeleteTourButton({ tourId, title }: { tourId: string; title: string }) {
  const router = useRouter();

  return (
    <ConfirmButton
      label="Delete"
      title={`Delete ${title}?`}
      description="This removes the tour, its images, itinerary, and dates. The Boss can restore it from the recycle bin."
      action={() => deleteTour(tourId)}
      onDone={() => router.refresh()}
    />
  );
}

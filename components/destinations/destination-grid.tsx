"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { DestinationCard } from "@/components/destinations/destination-card";
import { useLanguage } from "@/lib/language";

type GridDestination = { id: string; slug: string; name: string; countryName: string; image: string; tourCount: number };

const PAGE_SIZE = 12;

/** Destination cards, 12 at a time with a "Show more" button instead of one endless list. */
export function DestinationGrid({ destinations }: { destinations: GridDestination[] }) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const shown = destinations.slice(0, visible);
  const remaining = destinations.length - shown.length;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((d) => (
          <DestinationCard key={d.id} slug={d.slug} name={d.name} countryName={d.countryName} image={d.image} tourCount={d.tourCount} className="h-auto aspect-[4/5]" />
        ))}
      </div>
      {remaining > 0 && (
        <div className="mt-10 flex flex-col items-center gap-2">
          <p className="text-sm text-muted-foreground">
            {t("Showing")} {shown.length} {t("of")} {destinations.length}
          </p>
          <button
            type="button"
            onClick={() => setVisible((v) => v + PAGE_SIZE)}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-input bg-card px-6 text-sm font-semibold transition hover:bg-secondary"
          >
            {t("Show more destinations")} <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}

import Link from "next/link";

import { SafeImage } from "@/components/ui/safe-image";
import { LocalizedText } from "@/lib/language";
import { cn } from "@/lib/utils";

export interface DestinationCardProps {
  slug: string;
  name: string;
  countryName: string;
  image?: string;
  tourCount: number;
  fromPrice?: number;
  className?: string;
  tabIndex?: number;
}

/** Full-bleed photo tile with the name on a soft bottom gradient. Size it with className (default h-80). */
export function DestinationCard({ slug, name, countryName, image, tourCount, fromPrice, className, tabIndex }: DestinationCardProps) {
  return (
    <Link
      href={`/destinations/${slug}`}
      tabIndex={tabIndex}
      className={cn("group relative block h-80 overflow-hidden rounded-2xl bg-secondary", className)}
    >
      <SafeImage
        src={image ?? ""}
        alt={name}
        fill
        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 90vw"
        className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
      />
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
        <h3 className="text-lg font-semibold leading-tight sm:text-xl">{name}</h3>
        <p className="mt-1 text-xs leading-snug text-white/80 sm:mt-0.5 sm:text-sm">
          {countryName} · {tourCount} <LocalizedText text={tourCount === 1 ? "tour" : "tours"} />
          {fromPrice != null && (
            <>
              {" · "}
              <LocalizedText text="From $" />
              {Math.round(fromPrice / 100)}
            </>
          )}
        </p>
      </div>
    </Link>
  );
}

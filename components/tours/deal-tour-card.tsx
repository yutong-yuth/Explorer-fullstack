import { differenceInCalendarDays } from "date-fns";
import Link from "next/link";

import { SafeImage } from "@/components/ui/safe-image";
import { LocalizedText } from "@/lib/language";
import { formatCurrency, formatDuration } from "@/lib/utils";

export interface DealTourCardProps {
  slug: string;
  title: string;
  image?: string;
  destinationName: string;
  countryName: string;
  durationDays: number;
  /** Regular price, in cents. */
  originalPrice: number;
  /** Discounted price, in cents. */
  dealPrice: number;
  discountPercent: number;
  /** When the discount stops; null = until departure. */
  dealEndsAt?: Date | null;
  className?: string;
}

/** Calendar days until the discount ends: 0 = ends today, 1 = tomorrow. */
function daysLeft(endsAt: Date) {
  return Math.max(0, differenceInCalendarDays(endsAt, new Date()));
}

function endsLabel(left: number, endsAt: Date) {
  if (left === 0) return <LocalizedText text="Ends today" />;
  if (left === 1) return <LocalizedText text="Ends tomorrow" />;
  if (left <= 14) return <><LocalizedText text="Ends in" /> {left} <LocalizedText text="days" /></>;
  return <><LocalizedText text="Offer ends" /> {endsAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</>;
}

/** Discounted-tour card, same photo-first layout as TourCard. */
export function DealTourCard({
  slug,
  title,
  image,
  destinationName,
  countryName,
  durationDays,
  originalPrice,
  dealPrice,
  discountPercent,
  dealEndsAt,
  className,
}: DealTourCardProps) {
  const left = dealEndsAt ? daysLeft(dealEndsAt) : null;
  return (
    <Link href={`/tours/${slug}`} className={`group block ${className ?? ""}`}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-secondary">
        <SafeImage
          src={image ?? ""}
          alt={title}
          fill
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 90vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-sunset shadow-sm">
          −{discountPercent}%
        </span>
      </div>
      <div className="pt-3">
        <p className="truncate text-[13px] text-muted-foreground">
          {destinationName}, {countryName} · {formatDuration(durationDays)}
        </p>
        <h3 className="mt-1 line-clamp-2 text-base font-semibold leading-snug">{title}</h3>
        <p className="mt-1.5 text-sm">
          <span className="text-muted-foreground line-through">{formatCurrency(originalPrice)}</span>{" "}
          <span className="text-base font-semibold text-sunset">{formatCurrency(dealPrice)}</span>{" "}
          <span className="text-muted-foreground">/ <LocalizedText text="person" /></span>
        </p>
        {left !== null && dealEndsAt && (
          <p className="mt-1 text-[13px] font-medium text-muted-foreground">{endsLabel(left, dealEndsAt)}</p>
        )}
      </div>
    </Link>
  );
}

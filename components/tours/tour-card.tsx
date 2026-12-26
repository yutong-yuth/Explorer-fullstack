import { Star } from "lucide-react";
import Link from "next/link";

import { FavoriteButton } from "@/components/tours/favorite-button";
import { SafeImage } from "@/components/ui/safe-image";
import { LocalizedText } from "@/lib/language";
import { cn, formatCurrency, formatDuration } from "@/lib/utils";

export interface TourCardProps {
  slug: string;
  title: string;
  image?: string;
  destinationName: string;
  countryName: string;
  durationDays: number;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  rating: number;
  reviewCount: number;
  summary?: string;
  className?: string;
  isDuplicate?: boolean;
  isFavorite?: boolean;
  favoriteMode?: "heart" | "remove";
  compact?: boolean;
}

/** Photo-first tour card: the whole card opens the tour, the heart saves it. */
export function TourCard({
  slug,
  title,
  image,
  destinationName,
  countryName,
  durationDays,
  price,
  originalPrice,
  discountPercent,
  rating,
  reviewCount,
  summary,
  className,
  isDuplicate = false,
  isFavorite = false,
  favoriteMode = "heart",
  compact = false,
}: TourCardProps) {
  const href = `/tours/${slug}`;
  const onSale = originalPrice != null && originalPrice > price;

  return (
    <article className={cn("group relative flex h-full flex-col", className)}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-secondary transition-shadow duration-300 group-hover:shadow-[0_16px_32px_-14px_rgba(0,0,0,0.35)]">
        <SafeImage
          src={image ?? ""}
          alt={title}
          fill
          sizes="(min-width: 1280px) 22vw, (min-width: 640px) 45vw, 90vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        {discountPercent && discountPercent > 0 ? (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-sunset shadow-sm">
            −{discountPercent}%
          </span>
        ) : null}
        <FavoriteButton
          tourSlug={slug}
          tourTitle={title}
          initialFavorited={isFavorite}
          disabled={isDuplicate}
          mode={favoriteMode}
        />
      </div>

      <div className={cn("flex flex-1 flex-col", compact ? "pt-2.5" : "pt-3")}>
        <div className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <span className="truncate">
            {destinationName}, {countryName}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-foreground">
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {reviewCount > 0 ? (
              <>
                <span className="font-medium">{rating.toFixed(1)}</span>
                <span className="text-muted-foreground">({reviewCount})</span>
              </>
            ) : (
              <span className="font-medium"><LocalizedText text="New" /></span>
            )}
          </span>
        </div>

        <h3 className={cn("mt-1 line-clamp-2 font-semibold leading-snug text-foreground", compact ? "text-[15px]" : "text-base")}>
          <Link
            href={href}
            tabIndex={isDuplicate ? -1 : undefined}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {title}
          </Link>
        </h3>

        {summary && !compact && (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            <LocalizedText text={summary} />
          </p>
        )}

        <p className="mt-auto pt-2 text-sm text-muted-foreground">
          {formatDuration(durationDays)}
        </p>
        <p className="mt-0.5 text-sm">
          <LocalizedText text="From" />{" "}
          {onSale && <span className="text-muted-foreground line-through">{formatCurrency(originalPrice!)}</span>}{" "}
          <span className={cn("text-base font-semibold", onSale ? "text-sunset" : "text-foreground")}>
            {formatCurrency(price)}
          </span>{" "}
          <span className="text-muted-foreground">/ <LocalizedText text="person" /></span>
        </p>
      </div>
    </article>
  );
}

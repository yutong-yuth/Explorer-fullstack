import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { SafeImage } from "@/components/ui/safe-image";
import { LocalizedText } from "@/lib/language";

export function CountryCard({
  slug,
  name,
  description,
  image,
  destinationCount,
  tourCount,
}: {
  slug: string;
  name: string;
  description: string;
  image?: string;
  destinationCount: number;
  tourCount: number;
}) {
  return (
    <Link href={`/countries/${slug}`} className="group block">
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-secondary">
        <SafeImage
          src={image ?? ""}
          alt={name}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 90vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />
      </div>
      <div className="pt-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{name}</h3>
          <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground"><LocalizedText text={description} /></p>
        <p className="mt-2 text-[13px] text-muted-foreground">
          {destinationCount} <LocalizedText text={destinationCount === 1 ? "destination" : "destinations"} />
          {" · "}
          {tourCount} <LocalizedText text={tourCount === 1 ? "tour" : "tours"} />
        </p>
      </div>
    </Link>
  );
}

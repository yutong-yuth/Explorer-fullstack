import Image from "next/image";

import { cn } from "@/lib/utils";

export function UserAvatar({
  image,
  name,
  className,
  sizes = "48px",
}: {
  image?: string | null;
  name?: string | null;
  className?: string;
  sizes?: string;
}) {
  const initial = name?.trim().charAt(0).toUpperCase() || "U";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 text-sm font-semibold text-primary",
        className
      )}
    >
      {image ? (
        <Image src={image} alt="" fill sizes={sizes} className="object-cover" />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  );
}

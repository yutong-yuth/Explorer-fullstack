import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { LocalizedText } from "@/lib/language";
import { cn } from "@/lib/utils";

/** Title, one-line description and an optional "see all" link: the same on every home section. */
export function SectionHeader({
  title,
  description,
  href,
  linkLabel,
  eyebrow,
  className,
}: {
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  eyebrow?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-6", className)}>
      <div className="max-w-2xl">
        {eyebrow}
        <h2 className="text-2xl font-semibold sm:text-3xl">
          <LocalizedText text={title} />
        </h2>
        {description && (
          <p className="mt-1.5 text-muted-foreground">
            <LocalizedText text={description} />
          </p>
        )}
      </div>
      {href && linkLabel && (
        <Link
          href={href}
          className="group hidden shrink-0 items-center gap-1.5 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:inline-flex"
        >
          <LocalizedText text={linkLabel} />
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/** Swipe row on phones, regular grid from the sm breakpoint up. Wrap each child in <RailItem>. */
export function CardRail({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "scrollbar-hidden -mx-6 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-1 sm:mx-0 sm:grid sm:gap-x-6 sm:gap-y-10 sm:overflow-visible sm:px-0 sm:pb-0",
        className
      )}
    >
      {children}
    </div>
  );
}

export function RailItem({ children }: { children: ReactNode }) {
  return <div className="w-[78vw] max-w-[20rem] shrink-0 snap-start sm:w-auto sm:max-w-none">{children}</div>;
}

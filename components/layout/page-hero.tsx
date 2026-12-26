import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { LocalizedText } from "@/lib/language";
import { cn } from "@/lib/utils";

/**
 * Brand-teal header band for content pages (FAQ, policies, favorites…).
 * The site header turns transparent over it, so add the page's path to
 * DARK_TOP_PATHS in components/layout/header.tsx when using it.
 */
export function PageHero({
  eyebrow,
  title,
  highlight,
  description,
  breadcrumb,
  children,
  className,
  overlap = false,
}: {
  eyebrow?: string;
  title: string;
  /** Extra words shown in sunset orange after the title. */
  highlight?: string;
  description?: string;
  breadcrumb?: { label: string; href?: string }[];
  children?: ReactNode;
  className?: string;
  /** Leave room at the bottom for content that overlaps the band (use -mt-* on it). */
  overlap?: boolean;
}) {
  return (
    <section
      className={cn(
        "page-band relative isolate overflow-hidden pt-28 sm:pt-36",
        overlap ? "pb-24 sm:pb-28" : "pb-14 sm:pb-16",
        className
      )}
    >
      <div className="container">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-white/60">
            <ol className="flex flex-wrap items-center gap-1.5">
              {breadcrumb.map((item, i) => (
                <li key={item.label} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-white/40" aria-hidden="true" />}
                  {item.href ? (
                    <Link href={item.href} className="transition-colors hover:text-white">
                      <LocalizedText text={item.label} />
                    </Link>
                  ) : (
                    <span className="text-white/90">
                      <LocalizedText text={item.label} />
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {eyebrow && (
          <p className="text-sm font-medium text-white/60">
            <LocalizedText text={eyebrow} />
          </p>
        )}
        <h1 className="mt-2 max-w-3xl text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
          <LocalizedText text={title} />
          {highlight && (
            <>
              {" "}
              <span className="text-white/55">
                <LocalizedText text={highlight} />
              </span>
            </>
          )}
        </h1>
        {description && (
          <p className="mt-4 max-w-2xl text-base text-white/70 sm:text-lg">
            <LocalizedText text={description} />
          </p>
        )}
        {children}
      </div>
    </section>
  );
}

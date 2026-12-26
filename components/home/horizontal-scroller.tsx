"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

interface HorizontalScrollerProps {
  ariaLabel: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

export function HorizontalScroller({
  ariaLabel,
  children,
  className = "",
  contentClassName = "",
}: HorizontalScrollerProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const maxScrollLeft = scroller.scrollWidth - scroller.clientWidth;
    setCanScrollLeft(scroller.scrollLeft > 1);
    setCanScrollRight(maxScrollLeft - scroller.scrollLeft > 1);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const observer = new ResizeObserver(updateScrollButtons);
    observer.observe(scroller);
    Array.from(scroller.children).forEach((child) => observer.observe(child));
    updateScrollButtons();

    return () => observer.disconnect();
  }, [updateScrollButtons]);

  function scroll(direction: -1 | 1) {
    scrollerRef.current?.scrollBy({
      left: scrollerRef.current.clientWidth * 0.8 * direction,
      behavior: "smooth",
    });
  }

  return (
    <div className={className}>
      {(canScrollLeft || canScrollRight) && (
        <div className="mb-3 flex justify-end gap-2">
          <button
            type="button"
            aria-label={`Scroll ${ariaLabel} left`}
            onClick={() => scroll(-1)}
            disabled={!canScrollLeft}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Scroll ${ariaLabel} right`}
            onClick={() => scroll(1)}
            disabled={!canScrollRight}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <div
        ref={scrollerRef}
        role="region"
        aria-label={ariaLabel}
        aria-roledescription="carousel"
        tabIndex={0}
        onScroll={updateScrollButtons}
        className={`flex snap-x snap-mandatory gap-6 overflow-x-auto overscroll-x-contain pb-2 scrollbar-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${contentClassName}`}
      >
        {children}
      </div>
    </div>
  );
}

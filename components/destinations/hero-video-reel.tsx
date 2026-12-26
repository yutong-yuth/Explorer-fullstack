"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type Props = {
  sources: string[];
  /** Seconds each clip plays before switching to the next one. */
  clipSeconds?: number;
  poster?: string;
  className?: string;
};

/**
 * Background video reel: plays each clip for `clipSeconds`, then crossfades
 * to the next one, looping through the list forever.
 */
export function HeroVideoReel({ sources, clipSeconds = 5, poster, className }: Props) {
  const [active, setActive] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Start the active clip from the beginning; pause the rest.
  useEffect(() => {
    videoRefs.current.forEach((video, i) => {
      if (!video) return;
      if (i === active && !reducedMotion) {
        video.currentTime = 0;
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, [active, reducedMotion]);

  const advance = () => setActive((i) => (i + 1) % sources.length);

  return (
    <div className={cn("absolute inset-0 -z-10 overflow-hidden", className)} aria-hidden="true">
      {sources.map((src, i) => {
        const isActive = i === active;
        const isNext = i === (active + 1) % sources.length;
        return (
          <video
            key={src}
            ref={(el) => {
              videoRefs.current[i] = el;
            }}
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-opacity duration-1000",
              isActive ? "opacity-100" : "opacity-0"
            )}
            muted
            playsInline
            // Load the current and upcoming clip only, so the page stays light.
            preload={isActive || isNext ? "auto" : "none"}
            poster={i === 0 ? poster : undefined}
            tabIndex={-1}
            onTimeUpdate={(e) => {
              if (isActive && sources.length > 1 && e.currentTarget.currentTime >= clipSeconds) advance();
            }}
            onEnded={() => {
              if (isActive) advance();
            }}
          >
            <source src={src} type="video/mp4" />
          </video>
        );
      })}
    </div>
  );
}

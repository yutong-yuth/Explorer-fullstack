"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const START_EVENT = "explore:navigation-start";

/** Start the top progress bar before a router.push(). */
export function startNavigationProgress() {
  window.dispatchEvent(new Event(START_EVENT));
}

/**
 * Thin sunset bar at the top of the window. It starts the moment a link is
 * clicked (or a form/filter changes the URL) and finishes when the new page is
 * on screen, so every click gets instant feedback.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);

  function stopTimers() {
    if (timer.current) clearInterval(timer.current);
    if (safety.current) clearTimeout(safety.current);
    timer.current = null;
    safety.current = null;
  }

  function start() {
    if (running.current) return;
    running.current = true;
    stopTimers();
    setVisible(true);
    setProgress(12);
    // Creep towards 90% while we wait; slows down as it gets closer.
    timer.current = setInterval(() => {
      setProgress((p) => (p < 90 ? p + (90 - p) * 0.12 : p));
    }, 160);
    // Never leave the bar stuck (e.g. a click that didn't change the page).
    safety.current = setTimeout(done, 12000);
  }

  function done() {
    if (!running.current) return;
    running.current = false;
    stopTimers();
    setProgress(100);
    setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 260);
  }

  // A new URL is on screen: finish.
  useEffect(() => {
    done();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  // Start on clicks that will navigate within the site.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || !anchor.href || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const same = url.pathname === window.location.pathname && url.search === window.location.search;
      if (same) return; // same page or just a #hash jump
      start();
    }

    // Code that navigates with router.push (search box, filters) calls startNavigationProgress().
    const onStart = () => start();
    window.addEventListener(START_EVENT, onStart);

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(START_EVENT, onStart);
      stopTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      style={{ opacity: visible ? 1 : 0, transition: "opacity 250ms ease" }}
    >
      <div
        className="h-full bg-sunset shadow-[0_0_10px_hsl(var(--sunset)),0_0_4px_hsl(var(--sunset))]"
        style={{ width: `${progress}%`, transition: progress === 0 ? "none" : "width 200ms ease-out" }}
      />
    </div>
  );
}

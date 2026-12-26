"use client";

import { Clock, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { cancelTelegramConnection, getTelegramConnectionStatus } from "@/lib/actions/telegram";
import { useLanguage } from "@/lib/language";
import type { TelegramPending } from "@/lib/telegram-connect";
import { cn } from "@/lib/utils";

const POLL_MS = 5_000;

/**
 * Shown after someone shares a connect link with another person (a son sending it to his parent)
 * and closes the window: says who we're waiting for, and flips to "Connected" by itself
 * the moment they press Start.
 */
export function TelegramPendingNotice({
  pending,
  onConnected,
  className,
}: {
  pending: TelegramPending;
  onConnected?: (displayName: string | null) => void;
  className?: string;
}) {
  const router = useRouter();
  const { t, locale } = useLanguage();
  const [until, setUntil] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;

  // Formatted on the client so the time is in the visitor's own clock (and matches hydration).
  useEffect(() => {
    const date = new Date(pending.expiresAt);
    const sameDay = date.toDateString() === new Date().toDateString();
    setUntil(
      date.toLocaleString(locale === "km" ? "km-KH" : "en-US", {
        ...(sameDay ? {} : { weekday: "short" }),
        hour: "numeric",
        minute: "2-digit",
      })
    );
  }, [pending.expiresAt, locale]);

  // Watch for them pressing Start; also check the moment this tab is looked at again.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const status = await getTelegramConnectionStatus();
        if (status.connected && !stopped) {
          stopped = true;
          onConnectedRef.current?.(status.displayName);
          router.refresh();
        }
      } catch {
        // try again on the next tick
      }
    };
    const timer = window.setInterval(check, POLL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    // When the link runs out, drop the notice.
    const expiry = window.setTimeout(
      () => router.refresh(),
      Math.max(0, new Date(pending.expiresAt).getTime() - Date.now()) + 1_000
    );
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.clearTimeout(expiry);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [pending.expiresAt, router]);

  async function cancel() {
    setCancelling(true);
    await cancelTelegramConnection().catch(() => undefined);
    setCancelling(false);
    toast.success(t("Request cancelled. The link no longer works."));
    router.refresh();
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5 text-left", className)}
    >
      <div className="flex items-start gap-3">
        <span className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400">
          <Clock className="h-4 w-4" aria-hidden="true" />
          <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {t("Waiting for")} <span className="whitespace-nowrap">{pending.to}</span> {t("to press Start")}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {t("Not connected yet. This page changes to “Connected” by itself as soon as they do.")}
            {until && (
              <>
                {" "}
                {t("The link works until")} {until}.
              </>
            )}
          </p>
          <button
            type="button"
            onClick={cancel}
            disabled={cancelling}
            className="mt-2 inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {cancelling ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <X className="h-3 w-3" aria-hidden="true" />}
            {t("Cancel request")}
          </button>
        </div>
      </div>
    </div>
  );
}

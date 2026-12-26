import { CheckCircle2, Compass, ReceiptText } from "lucide-react";
import Link from "next/link";

import { LocalizedText } from "@/lib/language";

export const metadata = { title: "Telegram connected", robots: { index: false } };

/**
 * Where the bot's "Back to Explore" button lands after connecting. It needs no login,
 * because Telegram often opens links in its own browser, where the customer isn't signed in.
 */
export default function TelegramConnectedPage() {
  return (
    <section className="container flex min-h-[70vh] items-center justify-center py-28">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-sm sm:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-3xl">
          <LocalizedText text="Telegram connected" />
        </h1>
        <p className="mt-2 text-muted-foreground">
          <LocalizedText text="Your tickets and invoices will now arrive in Telegram automatically after each confirmed booking." />
        </p>
        <p className="mt-4 rounded-xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground">
          <LocalizedText text="Started on another tab or app? You can switch back to it. It has already updated." />
        </p>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/account/bookings"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <ReceiptText className="h-4 w-4" aria-hidden="true" />
            <LocalizedText text="My bookings" />
          </Link>
          <Link
            href="/tours"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border px-5 text-sm font-semibold transition hover:bg-secondary"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <LocalizedText text="Explore tours" />
          </Link>
        </div>
      </div>
    </section>
  );
}

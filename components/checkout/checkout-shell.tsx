import { CalendarDays, Check, ChevronDown, Clock, Headphones, Lock, MapPin, ShieldCheck, ShoppingBag, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { LocalizedText } from "@/lib/language";
import { cn, formatDate, formatDuration } from "@/lib/utils";

const STEPS = ["Your details", "Payment", "Confirmation"] as const;

export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-sm sm:gap-3" aria-label="Checkout progress">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const done = step < current;
        const active = step === current;
        return (
          <li key={label} className="flex items-center gap-2 sm:gap-3">
            <span className="flex items-center gap-2" aria-current={active ? "step" : undefined}>
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                  done && "bg-primary text-primary-foreground",
                  active && "bg-sunset text-sunset-foreground shadow-sm shadow-sunset/30",
                  !done && !active && "bg-secondary text-muted-foreground"
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : step}
              </span>
              <span className={cn("hidden font-medium sm:inline", !active && !done && "text-muted-foreground")}>
                <LocalizedText text={label} />
              </span>
            </span>
            {step < STEPS.length && <span className={cn("h-px w-6 sm:w-12", done ? "bg-primary" : "bg-border")} />}
          </li>
        );
      })}
    </ol>
  );
}

export function CheckoutLayout({
  current,
  backHref,
  backLabel,
  children,
  summary,
  summaryTotal,
}: {
  current: 1 | 2 | 3;
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
  summary: ReactNode;
  /** When set, phones get a collapsible "Order summary · total" bar above the content
   *  (the usual checkout pattern) instead of the summary at the very bottom. */
  summaryTotal?: string;
}) {
  return (
    <div className="min-h-screen bg-secondary/40 pb-20 pt-28">
      <div className="container">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {backHref ? (
            <Link href={backHref} className="text-sm text-muted-foreground hover:text-foreground">
              ← <LocalizedText text={backLabel ?? "Back"} />
            </Link>
          ) : <span />}
          <CheckoutSteps current={current} />
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
            <Lock className="h-3.5 w-3.5" /> <LocalizedText text="Secure checkout" />
          </span>
        </div>

        {summaryTotal && (
          <details className="group mt-6 overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
              <ShoppingBag className="h-4 w-4 shrink-0 text-primary" />
              <span className="flex flex-1 items-center gap-1 text-sm font-medium text-primary">
                <span className="group-open:hidden"><LocalizedText text="Show order summary" /></span>
                <span className="hidden group-open:inline"><LocalizedText text="Hide order summary" /></span>
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
              </span>
              <span className="font-display text-lg tabular-nums">{summaryTotal}</span>
            </summary>
            <div className="border-t border-border bg-secondary/40 p-3">{summary}</div>
          </details>
        )}

        <div className={cn("grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]", summaryTotal ? "mt-5 lg:mt-8" : "mt-8")}>
          <div className="min-w-0">{children}</div>
          <aside className={cn("lg:sticky lg:top-28", summaryTotal && "hidden lg:block")}>{summary}</aside>
        </div>
      </div>
    </div>
  );
}

export interface OrderSummaryProps {
  tourTitle: string;
  tourSlug: string;
  image?: string | null;
  place: string;
  durationDays: number;
  startDate: Date | string;
  endDate: Date | string;
  travelers: number;
  basePrice: number;
  pricePerPerson: number;
  reference?: string | null;
}

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function OrderSummary(props: OrderSummaryProps) {
  const subtotal = props.basePrice * props.travelers;
  const total = props.pricePerPerson * props.travelers;
  const savings = subtotal - total;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        {props.image && (
          <div className="relative h-40">
            <Image src={props.image} alt={props.tourTitle} fill sizes="380px" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            <p className="absolute bottom-3 left-4 right-4 flex items-center gap-1.5 text-xs font-medium text-white">
              <MapPin className="h-3.5 w-3.5" /> {props.place}
            </p>
          </div>
        )}
        <div className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <LocalizedText text="Your trip" />
          </p>
          <Link href={`/tours/${props.tourSlug}`} className="mt-1 block font-display text-xl leading-snug hover:text-primary">
            {props.tourTitle}
          </Link>

          <ul className="mt-4 space-y-2.5 text-sm">
            <li className="flex items-start gap-2.5">
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{formatDate(props.startDate)} — {formatDate(props.endDate)}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{formatDuration(props.durationDays)}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{props.travelers} <LocalizedText text={props.travelers === 1 ? "traveler" : "travelers"} /></span>
            </li>
          </ul>

          <div className="mt-5 space-y-2 border-t border-dashed border-border pt-4 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>{money(props.basePrice)} × {props.travelers}</span>
              <span>{money(subtotal)}</span>
            </div>
            {savings > 0 && (
              <div className="flex justify-between font-medium text-emerald-600 dark:text-emerald-400">
                <span><LocalizedText text="Departure discount" /></span>
                <span>−{money(savings)}</span>
              </div>
            )}
            <div className="flex justify-between text-muted-foreground">
              <span><LocalizedText text="Taxes & fees" /></span>
              <span><LocalizedText text="Included" /></span>
            </div>
          </div>
          <div className="mt-4 flex items-end justify-between border-t border-border pt-4">
            <span className="font-medium"><LocalizedText text="Total (USD)" /></span>
            <span className="font-display text-2xl">{money(total)}</span>
          </div>
          {props.reference && (
            <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">
              <LocalizedText text="Booking reference" />: <span className="font-mono font-medium text-foreground">{props.reference}</span>
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-card p-5 text-sm">
        <p className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span className="text-muted-foreground">
            <LocalizedText text="Payments are handled by Bakong, ABA PayWay or PayPal. We never see or store your card details." />
          </span>
        </p>
        <p className="flex items-start gap-2.5">
          <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span className="text-muted-foreground">
            <LocalizedText text="Questions about your booking?" />{" "}
            <Link href="/contact" className="font-medium text-foreground underline-offset-4 hover:underline">
              <LocalizedText text="Contact us" />
            </Link>
          </span>
        </p>
      </div>
    </div>
  );
}

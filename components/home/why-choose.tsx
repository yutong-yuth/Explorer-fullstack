"use client";

import { Headphones, MapPinned, ShieldCheck, Sparkles, Wallet } from "lucide-react";

import { useLanguage } from "@/lib/language";

const points = [
  { icon: ShieldCheck, title: "Trusted tours", description: "Every itinerary is vetted and run by operators we've personally worked with for years." },
  { icon: Wallet, title: "Best price guarantee", description: "Direct relationships with local operators mean no unnecessary markups." },
  { icon: Sparkles, title: "Secure booking", description: "Your payment and personal details are protected at every step of checkout." },
  { icon: MapPinned, title: "Local guides", description: "Experienced guides who know the culture, language, and hidden corners of every destination." },
  { icon: Headphones, title: "24/7 support", description: "Real humans, reachable any time before, during, and after your trip." },
];

export function WhyChoose() {
  const { t } = useLanguage();

  return (
    <section className="mt-16 border-y border-border bg-secondary/50 py-16 sm:mt-24 sm:py-20">
      <div className="container">
        <div className="max-w-xl">
          <h2 className="text-2xl font-semibold sm:text-3xl">{t("Why travelers choose Explore")}</h2>
          <p className="mt-1.5 text-muted-foreground">{t("We handle the logistics of travel with the same care we'd want for our own trips.")}</p>
        </div>

        <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-5">
          {points.map((p) => (
            <li key={p.title}>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background text-foreground">
                <p.icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold">{t(p.title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t(p.description)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

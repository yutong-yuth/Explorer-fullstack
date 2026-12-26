import { ChevronDown, MessageCircle } from "lucide-react";
import Link from "next/link";

import { PageHero } from "@/components/layout/page-hero";
import { LocalizedText } from "@/lib/language";
import { faqs } from "@/lib/site-content";

export const metadata = { title: "FAQ" };

export default function FaqPage() {
  return (
    <>
      <PageHero
        breadcrumb={[{ label: "Home", href: "/" }, { label: "FAQ" }]}
        eyebrow="Help centre"
        title="Frequently asked"
        highlight="questions"
        description="Quick answers about booking, paying and travelling with Explorer."
        overlap
      />
      <div className="bg-secondary/40 pb-20">
        <div className="container relative z-10 -mt-14 grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <details
                key={f.q}
                open={i === 0}
                className="group rounded-2xl border border-border bg-card shadow-sm transition open:border-primary/30 open:shadow-md"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-display text-lg [&::-webkit-details-marker]:hidden">
                  <LocalizedText text={f.q} />
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary transition group-open:rotate-180 group-open:bg-primary group-open:text-primary-foreground">
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                  <LocalizedText text={f.a} />
                </p>
              </details>
            ))}
          </div>
          <aside className="h-fit rounded-2xl bg-card p-6 shadow-sm ring-1 ring-border lg:sticky lg:top-28">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sunset/10 text-sunset">
              <MessageCircle className="h-5 w-5" />
            </span>
            <p className="mt-4 font-display text-xl"><LocalizedText text="Still have a question?" /></p>
            <p className="mt-2 text-sm text-muted-foreground">
              <LocalizedText text="Our travel team usually replies within one working day." />
            </p>
            <Link href="/contact" className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
              <LocalizedText text="Contact us" />
            </Link>
          </aside>
        </div>
      </div>
    </>
  );
}

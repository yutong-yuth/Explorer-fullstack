import { FileText } from "lucide-react";
import Link from "next/link";

import { PageHero } from "@/components/layout/page-hero";
import { LocalizedText } from "@/lib/language";

export const metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <>
      <PageHero
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Terms of service" }]}
        eyebrow="Legal"
        title="Terms of service"
        description="The rules that apply when you book and travel with Explorer."
        overlap
      />
      <div className="bg-secondary/40 pb-20">
        <article className="container relative z-10 -mt-14 max-w-3xl">
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-10">
            <div className="flex items-center gap-3 border-b border-border pb-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-lg"><LocalizedText text="Terms of service" /></p>
                <p className="text-xs text-muted-foreground"><LocalizedText text="Draft · to be finalised before launch" /></p>
              </div>
            </div>
            <p className="mt-6 leading-relaxed text-muted-foreground">
              <LocalizedText text="This is placeholder terms text. Replace with your actual booking terms, cancellation policy, liability limits, and dispute resolution process before launch." />
            </p>
            <p className="mt-8 rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">
              <LocalizedText text="Questions about this page?" />{" "}
              <Link href="/contact" className="font-medium text-primary hover:underline">
                <LocalizedText text="Contact us" />
              </Link>
            </p>
          </div>
        </article>
      </div>
    </>
  );
}

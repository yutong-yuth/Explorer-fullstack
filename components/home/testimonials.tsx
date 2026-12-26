"use client";

import { Star } from "lucide-react";
import Link from "next/link";

import { UserAvatar } from "@/components/account/user-avatar";
import { useLanguage } from "@/lib/language";

type Testimonial = {
  id: string;
  title: string;
  comment: string;
  rating: number;
  displayName: string | null;
  showCountry: boolean;
  user: { nationality: string | null };
  tour: { title: string } | null;
};

export function Testimonials({ reviews }: { reviews: Testimonial[] }) {
  const { t } = useLanguage();

  return (
    <section className="container pt-16 sm:pt-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold sm:text-3xl">{t("Traveler stories")}</h2>
          <p className="mt-1.5 text-muted-foreground">{t("Feedback shared by travelers and approved by our team.")}</p>
        </div>
        <Link href="/account/feedback" className="text-sm font-medium underline-offset-4 hover:underline">
          {t("Share your experience")} →
        </Link>
      </div>

      {reviews.length ? (
        <div className="scrollbar-hidden -mx-6 mt-8 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 lg:grid-cols-3">
          {reviews.slice(0, 6).map((review) => {
            const name = review.displayName || t("Anonymous traveler");
            const country = review.showCountry ? review.user.nationality : null;
            return (
              <figure
                key={review.id}
                className="flex w-[82vw] max-w-[22rem] shrink-0 snap-start flex-col rounded-2xl border border-border bg-card p-6 sm:w-auto sm:max-w-none"
              >
                <div className="flex gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={index}
                      aria-hidden="true"
                      className={`h-4 w-4 ${index < review.rating ? "fill-sand text-sand" : "fill-border text-border"}`}
                    />
                  ))}
                </div>
                <h3 className="mt-4 font-semibold">{review.title}</h3>
                <blockquote className="mt-2 line-clamp-5 flex-1 text-sm leading-relaxed text-muted-foreground">{review.comment}</blockquote>
                <figcaption className="mt-6 flex items-center gap-3 border-t border-border pt-4">
                  <UserAvatar name={name} className="h-9 w-9" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {country ?? review.tour?.title ?? t("Explore traveler")}
                    </p>
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <p className="font-medium">{t("No traveler stories yet.")}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("Share your experience and it may appear here after you give permission and our team approves it.")}
          </p>
        </div>
      )}
    </section>
  );
}

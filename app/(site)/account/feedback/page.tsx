import { ReviewStatus } from "@prisma/client";
import { format } from "date-fns";
import { MessageSquareText, Plus } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { LocalizedText } from "@/lib/language";

import { FeedbackActions } from "./feedback-actions";
import { FeedbackForm } from "./feedback-form";

export const metadata = { title: "My feedback" };

const statusVariant = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
} as const;

export default async function MyFeedbackPage({
  searchParams,
}: {
  searchParams: { edit?: string; new?: string };
}) {
  const user = await requireUser();
  const now = new Date();
  const [reviews, pastBookings] = await Promise.all([
    prisma.review.findMany({
      where: { userId: user.id },
      include: {
        tour: { select: { title: true } },
        booking: { select: { reference: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.booking.findMany({
      where: {
        userId: user.id,
        status: { in: ["CONFIRMED", "COMPLETED"] },
        tourDate: { startDate: { lt: now } },
      },
      include: {
        tour: { select: { id: true, title: true } },
        tourDate: { select: { startDate: true } },
      },
      orderBy: { tourDate: { startDate: "desc" } },
    }),
  ]);
  const editing = searchParams.edit
    ? reviews.find((review) => review.id === searchParams.edit)
    : undefined;
  const usedTours = new Set(
    reviews
      .filter((review) => review.id !== editing?.id && review.tourId)
      .map((review) => review.tourId)
  );
  const bookingOptions = pastBookings
    .filter((booking) => !usedTours.has(booking.tour.id) || booking.id === editing?.bookingId)
    .map((booking) => ({
      id: booking.id,
      reference: booking.reference,
      title: booking.tour.title,
      dateLabel: format(booking.tourDate.startDate, "MMM d, yyyy"),
    }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl"><LocalizedText text="My feedback" /></h1>
          <p className="mt-1 text-muted-foreground"><LocalizedText text="Manage feedback you have shared about your trips." /></p>
        </div>
        {!editing && searchParams.new !== "1" && (
          <Button asChild>
            <Link href="/account/feedback?new=1"><Plus className="h-4 w-4" /><LocalizedText text="Share feedback" /></Link>
          </Button>
        )}
      </div>

      {editing ? (
        <FeedbackForm
          reviewId={editing.id}
          bookings={bookingOptions}
          defaultValues={{
            bookingId: editing.bookingId ?? "",
            rating: editing.rating,
            title: editing.title,
            comment: editing.comment,
            consentToPublish: editing.consentToPublish,
            displayName: editing.displayName ?? "",
            showCountry: editing.showCountry,
          }}
        />
      ) : searchParams.edit ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <LocalizedText text="Feedback not found or you do not have permission to edit it." />
        </p>
      ) : null}

      {searchParams.new === "1" && !editing && (
        <FeedbackForm
          bookings={bookingOptions}
          defaultValues={{
            bookingId: "",
            rating: 5,
            title: "",
            comment: "",
            consentToPublish: false,
            displayName: "",
            showCountry: false,
          }}
        />
      )}

      {(searchParams.edit === undefined || searchParams.edit === "") && (
        <section className="space-y-4">
          <h2 className="font-display text-xl"><LocalizedText text="Your submissions" /> ({reviews.length})</h2>
          {reviews.length ? (
            reviews.map((review) => (
              <article key={review.id} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{review.title || "Feedback"}</h3>
                      <Badge variant={statusVariant[review.status]}><LocalizedText text={review.status} /></Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {review.tour?.title ?? "General feedback"}
                      {review.booking ? ` · ${review.booking.reference}` : ""}
                      {` · Updated ${format(review.updatedAt, "MMM d, yyyy")}`}
                    </p>
                    <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{review.comment}</p>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {review.consentToPublish ? "Public sharing requested" : "Private feedback"}
                      {review.status === ReviewStatus.APPROVED && review.consentToPublish ? " · Approved" : ""}
                    </p>
                  </div>
                  <FeedbackActions reviewId={review.id} />
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-border py-12 text-center">
              <MessageSquareText className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground"><LocalizedText text="You have not shared feedback yet." /></p>
              <Button asChild className="mt-4">
                <Link href="/account/feedback?new=1"><Plus className="h-4 w-4" /><LocalizedText text="Share your experience" /></Link>
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

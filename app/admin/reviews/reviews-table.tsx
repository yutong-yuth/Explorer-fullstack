"use client";

import type { Prisma, ReviewStatus } from "@prisma/client";
import { format } from "date-fns";
import { Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteReview, moderateReview } from "@/lib/actions/admin";

type ReviewRow = Prisma.ReviewGetPayload<{
  include: {
    user: { select: { name: true; email: true; nationality: true } };
    tour: { select: { title: true; slug: true } };
    booking: { select: { reference: true } };
  };
}>;

const statusVariant = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
} as const;

export function ReviewsTable({ reviews }: { reviews: ReviewRow[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function setStatus(id: string, status: ReviewStatus) {
    setBusyId(id);
    try {
      const result = await moderateReview({ id, status });
      if (!result.success) {
        toast.error(result.error ?? "Could not update this review.");
        return;
      }
      toast.success(status === "APPROVED" ? "Feedback approved" : "Feedback rejected");
      router.refresh();
    } catch (error) {
      console.error("Review moderation failed:", error);
      toast.error("Could not update this review.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mt-6 space-y-4">
      {reviews.map((review) => (
        <article key={review.id} className="rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-medium">{review.title || "Untitled feedback"}</h2>
                <Badge variant={statusVariant[review.status]}>{review.status}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {review.user.name || "Unnamed customer"} · {review.user.email} · {format(review.createdAt, "MMM d, yyyy")}
              </p>
              <div className="mt-2 flex gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                {Array.from({ length: 5 }).map((_, index) => (
                  <Star key={index} aria-hidden="true" className={`h-3.5 w-3.5 ${index < review.rating ? "fill-sand text-sand" : "text-border"}`} />
                ))}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{review.comment}</p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                <span>
                  Tour: {review.tour ? (
                    <Link href={`/tours/${review.tour.slug}`} className="font-medium text-primary hover:underline">{review.tour.title}</Link>
                  ) : "General feedback"}
                </span>
                {review.booking && <span>Booking: {review.booking.reference}</span>}
                <span>Public sharing: {review.consentToPublish ? "Consented" : "Not consented"}</span>
                <span>Display name: {review.displayName || "Anonymous traveler"}</span>
                {review.showCountry && review.user.nationality && <span>Country may be shown: {review.user.nationality}</span>}
              </div>
              {review.moderationNote && <p className="mt-3 rounded-lg bg-secondary p-3 text-xs text-muted-foreground">Moderator note: {review.moderationNote}</p>}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
              {review.status !== "APPROVED" && (
                <Button size="sm" onClick={() => setStatus(review.id, "APPROVED")} disabled={busyId === review.id}>
                  Approve
                </Button>
              )}
              {review.status !== "REJECTED" && (
                <Button size="sm" variant="outline" onClick={() => setStatus(review.id, "REJECTED")} disabled={busyId === review.id}>
                  Reject
                </Button>
              )}
              <ConfirmButton
                label="Delete"
                title="Delete this feedback?"
                description="This removes the submission. The Boss can restore it from the recycle bin."
                action={() => deleteReview(review.id)}
                onDone={() => router.refresh()}
              />
            </div>
          </div>
        </article>
      ))}
      {reviews.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No feedback matches these filters.
        </p>
      )}
    </div>
  );
}

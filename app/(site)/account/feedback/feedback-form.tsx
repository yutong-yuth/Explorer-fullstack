"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createMyFeedback, updateMyFeedback } from "@/lib/actions/feedback";
import { useLanguage } from "@/lib/language";

type FeedbackValues = {
  bookingId: string;
  rating: number;
  title: string;
  comment: string;
  consentToPublish: boolean;
  displayName: string;
  showCountry: boolean;
};

type BookingOption = {
  id: string;
  reference: string;
  title: string;
  dateLabel: string;
};

export function FeedbackForm({
  bookings,
  reviewId,
  defaultValues,
}: {
  bookings: BookingOption[];
  reviewId?: string;
  defaultValues: FeedbackValues;
}) {
  const [values, setValues] = useState(defaultValues);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const { t } = useLanguage();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = reviewId
        ? await updateMyFeedback(reviewId, values)
        : await createMyFeedback(values);
      if (!result.success) {
        toast.error(result.error ?? t("Could not save your feedback"));
        return;
      }
      toast.success(reviewId ? t("Feedback updated and sent for review") : t("Feedback submitted for review"));
      router.push("/account/feedback");
      router.refresh();
    } catch (error) {
      console.error("Feedback submission failed:", error);
      toast.error(t("Could not save your feedback"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-border bg-card p-6">
      <div>
        <h2 className="font-display text-xl">{reviewId ? t("Edit feedback") : t("Share your experience")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("Your feedback is private until it has been reviewed.")}</p>
      </div>

      <div>
        <Label htmlFor="feedback-booking">{t("Related trip (optional)")}</Label>
        <select
          id="feedback-booking"
          value={values.bookingId}
          onChange={(event) => setValues({ ...values, bookingId: event.target.value })}
          className="mt-1.5 flex h-11 w-full rounded-lg border border-input bg-card px-4 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="">{t("General feedback")}</option>
          {bookings.map((booking) => (
            <option key={booking.id} value={booking.id}>
              {booking.reference} · {booking.title} · {booking.dateLabel}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">{t("Only past, non-cancelled trips in your account are available here.")}</p>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">{t("Your rating")}</legend>
        <div className="mt-2 flex gap-1">
          {Array.from({ length: 5 }).map((_, index) => {
            const rating = index + 1;
            return (
              <button
                key={rating}
                type="button"
                aria-label={t(`Rate ${rating} out of 5`)}
                aria-pressed={values.rating === rating}
                onClick={() => setValues({ ...values, rating })}
                className="rounded p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Star aria-hidden="true" className={`h-7 w-7 ${rating <= values.rating ? "fill-sand text-sand" : "text-border"}`} />
              </button>
            );
          })}
        </div>
      </fieldset>

      <div>
        <Label htmlFor="feedback-title">{t("Title")}</Label>
        <Input id="feedback-title" required minLength={4} maxLength={100} value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} className="mt-1.5" />
      </div>

      <div>
        <Label htmlFor="feedback-comment">{t("Your feedback")}</Label>
        <textarea
          id="feedback-comment"
          required
          minLength={20}
          maxLength={2000}
          rows={6}
          value={values.comment}
          onChange={(event) => setValues({ ...values, comment: event.target.value })}
          className="mt-1.5 w-full rounded-lg border border-input bg-card px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <p className="mt-1 text-right text-xs text-muted-foreground">{values.comment.length}/2000</p>
      </div>

      <div className="space-y-3 rounded-xl bg-secondary/60 p-4">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={values.consentToPublish}
            onChange={(event) => setValues({ ...values, consentToPublish: event.target.checked })}
            className="mt-0.5 h-4 w-4 accent-primary"
          />
          <span>
            <span className="font-medium">{t("I give permission for this feedback to appear publicly if approved.")}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{t("This is optional. Your feedback can still be submitted privately without consent.")}</span>
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="feedback-display-name">{t("Public display name (optional)")}</Label>
            <Input id="feedback-display-name" maxLength={80} value={values.displayName} onChange={(event) => setValues({ ...values, displayName: event.target.value })} className="mt-1.5" />
          </div>
          <label className="flex items-start gap-3 pt-2 text-sm sm:pt-7">
            <input
              type="checkbox"
              checked={values.showCountry}
              onChange={(event) => setValues({ ...values, showCountry: event.target.checked })}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span>{t("Show my country alongside my public feedback.")}</span>
          </label>
        </div>
      </div>

      {reviewId && defaultValues.consentToPublish && (
        <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          {t("Editing this feedback will send it for approval again before it can appear publicly.")}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? t("Submitting...") : reviewId ? t("Save changes") : t("Submit feedback")}
        </Button>
        {reviewId && (
          <Button type="button" variant="outline" onClick={() => router.push("/account/feedback")}>
            {t("Cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

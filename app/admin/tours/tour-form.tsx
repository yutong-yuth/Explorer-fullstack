"use client";

import { Loader2, Minus, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createTour, updateTour } from "@/lib/actions/admin";
import { fillEmptyDays, resizeItinerary, type ItineraryDay } from "@/lib/itinerary";
import { slugify } from "@/lib/utils";

const MIN_DAYS = 1;
const MAX_DAYS = 30;

const tourTypes = ["ADVENTURE", "CULTURAL", "BEACH", "WILDLIFE", "CITY", "CRUISE", "FOOD", "LUXURY", "FAMILY", "TREKKING"];

export interface TourFormValues {
  title: string;
  slug: string;
  summary: string;
  description: string;
  countryId: string;
  destinationId: string;
  durationDays: number;
  price: number; // dollars in the form, converted to cents on submit
  maxTravelers: number;
  tourType: string;
  status: string;
  meetingPoint: string;
  included: string;
  excluded: string;
  isFeatured: boolean;
  images: { url: string; alt: string }[];
  itinerary: ItineraryDay[];
}

export function TourForm({
  tourId,
  initialValues,
  countries,
  destinations,
}: {
  tourId?: string;
  initialValues: TourFormValues;
  countries: { id: string; name: string }[];
  destinations: { id: string; name: string; countryId: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [loading, setLoading] = useState(false);

  const filteredDestinations = destinations.filter((d) => d.countryId === values.countryId);

  // ---- Itinerary follows the duration -------------------------------------------
  const ctx = useMemo(
    () => ({
      destination: destinations.find((d) => d.id === values.destinationId)?.name ?? "",
      country: countries.find((c) => c.id === values.countryId)?.name ?? "",
      tourType: values.tourType,
    }),
    [destinations, countries, values.destinationId, values.countryId, values.tourType]
  );
  const [durationText, setDurationText] = useState(String(initialValues.durationDays));
  const [setAside, setSetAside] = useState<ItineraryDay[]>([]);
  const [durationTouched, setDurationTouched] = useState(false);

  /** Set the duration and resize the itinerary to match. */
  function applyDuration(days: number) {
    const n = Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(days)));
    setDurationTouched(true);
    setDurationText(String(n));
    const resized = resizeItinerary(values.itinerary, n, ctx, setAside);
    setSetAside(resized.setAside);
    setValues({ ...values, durationDays: n, itinerary: resized.days });
  }

  // Typing in the box: apply shortly after the admin stops typing (so "12" isn't read as "1").
  useEffect(() => {
    const n = Number(durationText);
    if (!durationTouched || !Number.isInteger(n) || n < MIN_DAYS || n > MAX_DAYS) return;
    if (n === values.durationDays && values.itinerary.length === n) return;
    const timer = setTimeout(() => applyDuration(n), 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [durationText]);

  // Destination or tour type changed: redraft days that are still untouched suggestions.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setValues((v) => {
      if (!v.itinerary.some((d) => d.suggested)) return v;
      const cleared = v.itinerary.map((d) => (d.suggested ? { ...d, title: "", description: "" } : d));
      return { ...v, itinerary: fillEmptyDays(cleared, ctx) };
    });
  }, [ctx]);

  function updateDay(index: number, patch: Partial<ItineraryDay>) {
    setValues((v) => {
      const next = [...v.itinerary];
      next[index] = { ...next[index], ...patch, suggested: false };
      return { ...v, itinerary: next };
    });
  }

  function removeDay(index: number) {
    const next = values.itinerary.filter((_, i) => i !== index).map((d, i) => ({ ...d, dayNumber: i + 1 }));
    const n = Math.max(MIN_DAYS, next.length);
    setDurationText(String(n));
    setValues({ ...values, durationDays: n, itinerary: next });
  }

  const mismatch = values.itinerary.length !== values.durationDays;
  const suggestedCount = values.itinerary.filter((d) => d.suggested).length;
  const emptyCount = values.itinerary.filter((d) => !d.title.trim() || !d.description.trim()).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const missing = values.itinerary.find((d) => d.title.trim() && d.description.trim().length < 2);
    if (missing) {
      toast.error(`Day ${missing.dayNumber} needs a description.`);
      return;
    }
    setLoading(true);

    const payload = {
      ...values,
      price: Math.round(values.price * 100),
      included: values.included.split(",").map((s) => s.trim()).filter(Boolean),
      excluded: values.excluded.split(",").map((s) => s.trim()).filter(Boolean),
      images: values.images.filter((i) => i.url),
      itinerary: values.itinerary
        .filter((i) => i.title.trim())
        .map(({ dayNumber, title, description }) => ({ dayNumber, title: title.trim(), description: description.trim() })),
    };

    const result = tourId ? await updateTour(tourId, payload) : await createTour(payload);
    setLoading(false);

    if (result.success) {
      toast.success(tourId ? "Tour updated" : "Tour created");
      router.push("/admin/tours");
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg">Basics</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Title</Label>
            <Input
              value={values.title}
              onChange={(e) => setValues({ ...values, title: e.target.value, slug: tourId ? values.slug : slugify(e.target.value) })}
              className="mt-1.5"
              required
            />
          </div>
          <div>
            <Label>Slug</Label>
            <Input value={values.slug} onChange={(e) => setValues({ ...values, slug: e.target.value })} className="mt-1.5" required />
          </div>
          <div>
            <Label>Country</Label>
            <select
              value={values.countryId}
              onChange={(e) => setValues({ ...values, countryId: e.target.value, destinationId: "" })}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Select a country</option>
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Destination</Label>
            <select
              value={values.destinationId}
              onChange={(e) => setValues({ ...values, destinationId: e.target.value })}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
              disabled={!values.countryId}
            >
              <option value="">Select a destination</option>
              {filteredDestinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4">
          <Label>Summary (short, shown on cards)</Label>
          <Input value={values.summary} onChange={(e) => setValues({ ...values, summary: e.target.value })} className="mt-1.5" maxLength={240} required />
        </div>
        <div className="mt-4">
          <Label>Full description</Label>
          <Textarea value={values.description} onChange={(e) => setValues({ ...values, description: e.target.value })} className="mt-1.5 min-h-[160px]" required />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg">Logistics & pricing</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="tour-duration">Duration (days)</Label>
            <div className="mt-1.5 flex h-11 items-center rounded-lg border border-input bg-background">
              <button
                type="button"
                aria-label="One day less"
                onClick={() => applyDuration(values.durationDays - 1)}
                disabled={values.durationDays <= MIN_DAYS}
                className="flex h-full w-11 items-center justify-center rounded-l-lg text-muted-foreground hover:bg-secondary disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="tour-duration"
                inputMode="numeric"
                value={durationText}
                onChange={(e) => {
                  setDurationTouched(true);
                  setDurationText(e.target.value.replace(/\D/g, "").slice(0, 2));
                }}
                onBlur={() => {
                  const n = Number(durationText);
                  applyDuration(Number.isFinite(n) && n > 0 ? n : values.durationDays);
                }}
                className="h-full w-full min-w-0 bg-transparent text-center text-sm font-semibold outline-none"
                required
              />
              <button
                type="button"
                aria-label="One day more"
                onClick={() => applyDuration(values.durationDays + 1)}
                disabled={values.durationDays >= MAX_DAYS}
                className="flex h-full w-11 items-center justify-center rounded-r-lg text-muted-foreground hover:bg-secondary disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {MIN_DAYS}–{MAX_DAYS} days. The itinerary below follows this number.
            </p>
          </div>
          <div>
            <Label>Price per person (USD)</Label>
            <Input type="number" min={1} step="0.01" value={values.price} onChange={(e) => setValues({ ...values, price: Number(e.target.value) })} className="mt-1.5" required />
          </div>
          <div>
            <Label>Max travelers</Label>
            <Input type="number" min={1} value={values.maxTravelers} onChange={(e) => setValues({ ...values, maxTravelers: Number(e.target.value) })} className="mt-1.5" required />
          </div>
          <div>
            <Label>Tour type</Label>
            <select value={values.tourType} onChange={(e) => setValues({ ...values, tourType: e.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
              {tourTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Status</Label>
            <select value={values.status} onChange={(e) => setValues({ ...values, status: e.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          <label className="mt-7 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={values.isFeatured} onChange={(e) => setValues({ ...values, isFeatured: e.target.checked })} className="h-4 w-4 rounded border-input" />
            Feature on homepage
          </label>
        </div>
        <div className="mt-4">
          <Label>Meeting point</Label>
          <Textarea value={values.meetingPoint} onChange={(e) => setValues({ ...values, meetingPoint: e.target.value })} className="mt-1.5" required />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Included (comma-separated)</Label>
            <Textarea value={values.included} onChange={(e) => setValues({ ...values, included: e.target.value })} className="mt-1.5" placeholder="Hotel, Transportation, Breakfast, Tour guide" />
          </div>
          <div>
            <Label>Not included (comma-separated)</Label>
            <Textarea value={values.excluded} onChange={(e) => setValues({ ...values, excluded: e.target.value })} className="mt-1.5" placeholder="Flights, Personal expenses, Travel insurance" />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg">Images</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setValues({ ...values, images: [...values.images, { url: "", alt: "" }] })}
          >
            <Plus className="h-3.5 w-3.5" /> Add image
          </Button>
        </div>
        <div className="mt-4 space-y-3">
          {values.images.map((img, i) => (
            <div key={i} className="flex gap-2">
              <Input
                placeholder="Image URL"
                value={img.url}
                onChange={(e) => {
                  const next = [...values.images];
                  next[i] = { ...img, url: e.target.value };
                  setValues({ ...values, images: next });
                }}
              />
              <Input
                placeholder="Alt text"
                value={img.alt}
                onChange={(e) => {
                  const next = [...values.images];
                  next[i] = { ...img, alt: e.target.value };
                  setValues({ ...values, images: next });
                }}
              />
              <Button type="button" variant="ghost" size="icon" onClick={() => setValues({ ...values, images: values.images.filter((_, idx) => idx !== i) })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {values.images.length === 0 && <p className="text-sm text-muted-foreground">No images yet — add at least one.</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg">Itinerary</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {values.itinerary.length} {values.itinerary.length === 1 ? "day" : "days"}. Change the duration above and days are added or removed here
              automatically, keeping the arrival first and the departure last.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {emptyCount > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setValues((v) => ({ ...v, itinerary: fillEmptyDays(v.itinerary, ctx) }))}>
                <Wand2 className="h-3.5 w-3.5" /> Suggest text for {emptyCount} empty {emptyCount === 1 ? "day" : "days"}
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => applyDuration(values.durationDays + 1)} disabled={values.durationDays >= MAX_DAYS}>
              <Plus className="h-3.5 w-3.5" /> Add day
            </Button>
          </div>
        </div>

        {mismatch && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand/40 bg-sand/10 p-4 text-sm">
            <p>
              The itinerary has <strong>{values.itinerary.length}</strong> {values.itinerary.length === 1 ? "day" : "days"}, but the tour lasts{" "}
              <strong>{values.durationDays}</strong> {values.durationDays === 1 ? "day" : "days"}.
            </p>
            <Button type="button" size="sm" onClick={() => applyDuration(values.durationDays)}>
              Match itinerary to {values.durationDays} {values.durationDays === 1 ? "day" : "days"}
            </Button>
          </div>
        )}

        {suggestedCount > 0 && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-primary/5 px-4 py-3 text-sm text-primary">
            <Sparkles className="h-4 w-4 shrink-0" />
            {suggestedCount} {suggestedCount === 1 ? "day has" : "days have"} suggested text based on {ctx.destination || "the destination"} and the tour
            type. Read through and adjust before saving.
          </p>
        )}

        <ol className="mt-5 space-y-3">
          {values.itinerary.map((item, i) => (
            <li
              key={i}
              className={`relative rounded-xl border p-4 pl-16 transition ${item.suggested ? "border-primary/30 bg-primary/[0.03]" : "border-border"}`}
            >
              <span className="absolute left-4 top-4 flex h-9 w-9 flex-col items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <span className="text-[9px] font-semibold uppercase leading-none opacity-80">Day</span>
                <span className="text-sm font-bold leading-tight">{item.dayNumber}</span>
              </span>
              <div className="flex items-start gap-2">
                <Input
                  placeholder={i === 0 ? "Title (e.g. Arrival in Siem Reap)" : "Title"}
                  value={item.title}
                  onChange={(e) => updateDay(i, { title: e.target.value })}
                  className="font-medium"
                />
                {item.suggested && (
                  <span className="mt-2.5 hidden shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary sm:inline-flex">
                    <Sparkles className="h-3 w-3" /> Suggested
                  </span>
                )}
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove day ${item.dayNumber}`} title="Remove this day (shortens the tour by one day)" onClick={() => removeDay(i)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                placeholder="What happens on this day: activities, meals, where you stay…"
                value={item.description}
                onChange={(e) => updateDay(i, { description: e.target.value })}
                className="mt-2 min-h-[76px]"
              />
            </li>
          ))}
        </ol>
        {values.itinerary.length === 0 && (
          <Button type="button" variant="outline" className="mt-4" onClick={() => applyDuration(values.durationDays)}>
            <Wand2 className="h-4 w-4" /> Create a {values.durationDays}-day itinerary
          </Button>
        )}
      </section>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/tours")}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {tourId ? "Save changes" : "Create tour"}
        </Button>
      </div>
    </form>
  );
}

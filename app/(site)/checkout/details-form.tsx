"use client";

import { ArrowRight, Loader2, Mail, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createBooking } from "@/lib/actions/bookings";
import { useLanguage } from "@/lib/language";

interface Traveler {
  fullName: string;
  nationality: string;
  phone: string;
}

export function DetailsForm({
  tourId,
  tourDateId,
  travelers,
  defaults,
}: {
  tourId: string;
  tourDateId: string;
  travelers: number;
  defaults: { name: string; email: string; phone: string; nationality: string };
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [email, setEmail] = useState(defaults.email);
  const [phone, setPhone] = useState(defaults.phone);
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [people, setPeople] = useState<Traveler[]>(() =>
    Array.from({ length: travelers }, (_, index) =>
      index === 0
        ? { fullName: defaults.name, nationality: defaults.nationality, phone: "" }
        : { fullName: "", nationality: "", phone: "" }
    )
  );

  const errors = {
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),
    phone: phone.trim().length < 5,
    people: people.map((person) => ({
      fullName: person.fullName.trim().length < 2,
      nationality: person.nationality.trim().length < 2,
    })),
    agreed: !agreed,
  };
  const hasErrors =
    errors.email || errors.phone || errors.agreed ||
    errors.people.some((person) => person.fullName || person.nationality);

  function update(index: number, patch: Partial<Traveler>) {
    setPeople((current) => current.map((person, i) => (i === index ? { ...person, ...patch } : person)));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (hasErrors) {
      toast.error(t("Please complete the highlighted fields."));
      return;
    }

    setSaving(true);
    const result = await createBooking({
      tourId,
      tourDateId,
      travelers,
      contactEmail: email.trim(),
      contactPhone: phone.trim(),
      notes: notes.trim() || undefined,
      travelerDetails: people.map((person) => ({
        fullName: person.fullName.trim(),
        nationality: person.nationality.trim(),
        phone: person.phone.trim(),
        email: "",
      })),
    });
    if (!result.success || !result.bookingId) {
      setSaving(false);
      toast.error(result.error ?? t("Something went wrong. Please try again."));
      return;
    }
    router.push(`/checkout/${result.bookingId}`);
  }

  const show = (flag: boolean) => submitted && flag;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-display text-2xl">{t("Contact details")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("We'll send your booking confirmation and travel updates here.")}
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label={t("Email")} error={show(errors.email) ? t("Enter a valid email address.") : undefined}>
            <IconInput icon={<Mail className="h-4 w-4" />}>
              <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                aria-invalid={show(errors.email)} className="pl-10" />
            </IconInput>
          </Field>
          <Field label={t("Phone number")} error={show(errors.phone) ? t("Enter a phone number we can reach you on.") : undefined}>
            <IconInput icon={<Phone className="h-4 w-4" />}>
              <Input type="tel" autoComplete="tel" placeholder="+855 12 345 678" value={phone}
                onChange={(e) => setPhone(e.target.value)} aria-invalid={show(errors.phone)} className="pl-10" />
            </IconInput>
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 className="font-display text-2xl">{t("Traveler information")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Enter names exactly as they appear on each passport.")}
        </p>
        <div className="mt-5 space-y-4">
          {people.map((person, index) => (
            <div key={index} className="rounded-xl border border-border bg-background/60 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <UserRound className="h-3.5 w-3.5" />
                </span>
                {t("Traveler")} {index + 1}
                {index === 0 && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {t("Lead traveler")}
                  </span>
                )}
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <Field label={t("Full name")} error={show(errors.people[index].fullName) ? t("Full name is required") : undefined}>
                    <Input autoComplete={index === 0 ? "name" : "off"} value={person.fullName}
                      onChange={(e) => update(index, { fullName: e.target.value })}
                      aria-invalid={show(errors.people[index].fullName)} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label={t("Nationality")} error={show(errors.people[index].nationality) ? t("Nationality is required") : undefined}>
                    <Input autoComplete={index === 0 ? "country-name" : "off"} value={person.nationality}
                      onChange={(e) => update(index, { nationality: e.target.value })}
                      aria-invalid={show(errors.people[index].nationality)} />
                  </Field>
                </div>
                <Field label={t("Phone (optional)")}>
                  <Input type="tel" value={person.phone} onChange={(e) => update(index, { phone: e.target.value })} />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 className="font-display text-xl">{t("Special requests")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Dietary needs, accessibility, celebrations — optional.")}
        </p>
        <Textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className="mt-4" rows={3} />
      </section>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" />
          <span className={show(errors.agreed) ? "text-destructive" : "text-muted-foreground"}>
            {t("I agree to the")}{" "}
            <Link href="/terms" target="_blank" className="font-medium text-foreground underline underline-offset-4">{t("Terms of service")}</Link>
            {" "}{t("and")}{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-foreground underline underline-offset-4">{t("Privacy policy")}</Link>.
          </span>
        </label>
        <Button type="submit" variant="sunset" size="lg" className="mt-5 w-full" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {t("Continue to payment")}
          {!saving && <ArrowRight className="h-4 w-4" />}
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {t("Your seats are reserved when you continue. You pay on the next step.")}
        </p>
      </div>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="mb-1.5 block text-xs font-medium">{label}</Label>
      {children}
      {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
    </div>
  );
}

function IconInput({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">{icon}</span>
      {children}
    </div>
  );
}

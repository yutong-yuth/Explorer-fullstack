"use client";

import { CheckCircle2, Loader2, Send } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

const TOPICS = ["Booking", "Payment", "Change or cancel", "Tour question", "Other"] as const;
type Topic = (typeof TOPICS)[number];
const NEEDS_REFERENCE: Topic[] = ["Booking", "Payment", "Change or cancel"];
const MAX_MESSAGE = 2000;

type Field = "name" | "email" | "subject" | "message";

export function ContactForm({ defaultName = "", defaultEmail = "" }: { defaultName?: string; defaultEmail?: string }) {
  const { t } = useLanguage();
  const [topic, setTopic] = useState<Topic>("Booking");
  const [form, setForm] = useState({ name: defaultName, email: defaultEmail, reference: "", subject: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (field in errors) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function validate() {
    const next: Partial<Record<Field, string>> = {};
    if (form.name.trim().length < 2) next.name = t("Enter your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = t("Enter a valid email");
    if (form.subject.trim().length < 3) next.subject = t("Add a subject");
    if (form.message.trim().length < 10) next.message = t("Tell us a bit more about the issue");
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;

    const reference = NEEDS_REFERENCE.includes(topic) ? form.reference.trim() : "";
    const subject = `[${topic}] ${form.subject.trim()}${reference ? ` · ${reference}` : ""}`.slice(0, 120);

    setSubmitting(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name.trim(), email: form.email.trim(), subject, message: form.message.trim() }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string | Partial<Record<Field, string[]>> };
        if (body.error && typeof body.error === "object") {
          const fieldErrors = body.error;
          setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([key, value]) => [key, value?.[0]])));
          toast.error(t("Please check the highlighted fields."));
        } else {
          toast.error(typeof body.error === "string" ? body.error : t("Something went wrong. Please try again."));
        }
        return;
      }
      setSent({ name: form.name.trim(), email: form.email.trim() });
      setForm({ name: defaultName, email: defaultEmail, reference: "", subject: "", message: "" });
    } catch (error) {
      console.error(error);
      toast.error(t("Unable to send your message right now."));
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-sm">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" />
        </span>
        <h2 className="mt-5 font-display text-2xl">{t("Thanks")}, {sent.name.split(" ")[0]}!</h2>
        <p className="mt-2 max-w-sm text-muted-foreground">
          {t("Your message has been sent. We'll reply to")} <span className="font-medium text-foreground">{sent.email}</span>.
        </p>
        <Button variant="outline" className="mt-8" onClick={() => setSent(null)}>
          {t("Send another message")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
      <h2 className="font-display text-2xl">{t("Send us a message")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("Fill in the form and our team will get back to you by email.")}</p>

      <fieldset className="mt-7">
        <legend className="mb-3 text-sm font-medium">{t("What do you need help with?")}</legend>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={topic === item}
              onClick={() => setTopic(item)}
              className={cn(
                "rounded-full border px-4 py-2 text-sm transition-colors",
                topic === item
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:border-primary/40 hover:bg-secondary"
              )}
            >
              {t(item)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <FormField id="name" label={t("Full name")} error={errors.name}>
          <Input id="name" autoComplete="name" value={form.name} aria-invalid={Boolean(errors.name)}
            onChange={(event) => update("name", event.target.value)} />
        </FormField>
        <FormField id="email" label={t("Email address")} error={errors.email}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email}
            aria-invalid={Boolean(errors.email)} onChange={(event) => update("email", event.target.value)} />
        </FormField>
      </div>

      {NEEDS_REFERENCE.includes(topic) && (
        <div className="mt-5">
          <FormField id="reference" label={t("Booking reference")} hint={t("Optional — helps us find your booking faster")}>
            <Input id="reference" placeholder="EXP-20261213-0417" value={form.reference}
              onChange={(event) => update("reference", event.target.value.toUpperCase())} className="font-mono" />
          </FormField>
        </div>
      )}

      <div className="mt-5">
        <FormField id="subject" label={t("Subject")} error={errors.subject}>
          <Input id="subject" maxLength={90} placeholder={t("Booking problem or question")} value={form.subject}
            aria-invalid={Boolean(errors.subject)} onChange={(event) => update("subject", event.target.value)} />
        </FormField>
      </div>

      <div className="mt-5">
        <FormField id="message" label={t("Message")} error={errors.message}>
          <Textarea id="message" rows={6} maxLength={MAX_MESSAGE} value={form.message}
            placeholder={t("Tell us what happened and how we can help...")}
            aria-invalid={Boolean(errors.message)} onChange={(event) => update("message", event.target.value)} />
        </FormField>
        <p className="mt-1.5 text-right text-xs text-muted-foreground tabular-nums">{form.message.length}/{MAX_MESSAGE}</p>
      </div>

      <div className="mt-4 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{t("We only use your details to answer your message.")}</p>
        <Button type="submit" variant="sunset" size="lg" disabled={submitting} className="w-full sm:w-auto">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {t("Send message")}
        </Button>
      </div>
    </form>
  );
}

function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
      </label>
      <div className={cn(error && "[&_input]:border-destructive [&_textarea]:border-destructive")}>{children}</div>
      {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
    </div>
  );
}

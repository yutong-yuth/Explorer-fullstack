"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  checkKhqrPayment,
  startKhqrPayment,
  startPayPalPayment,
  startPayWayPayment,
  submitBakongPayment,
  type StartKhqrResult,
} from "@/lib/actions/payments";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

type Method = "khqr" | "card" | "paypal";

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
}

export function CheckoutPayment({
  bookingId,
  totalAmountCents,
  payWayEnabled,
  payPalEnabled,
  khqrAutoConfirm,
  bakongTestMode,
  testAmountCents,
  redirectInProgress,
}: {
  bookingId: string;
  totalAmountCents: number;
  payWayEnabled: boolean;
  payPalEnabled: boolean;
  khqrAutoConfirm: boolean;
  bakongTestMode: boolean;
  /** Test mode only: what the KHQR asks for (e.g. $1.00). */
  testAmountCents: number;
  redirectInProgress: "PAYPAL" | "ABA_PAYWAY" | null;
}) {
  const { t } = useLanguage();
  const [method, setMethod] = useState<Method>("khqr");
  const [redirecting, setRedirecting] = useState(false);

  async function payRedirect(provider: "card" | "paypal") {
    setRedirecting(true);
    const result = provider === "card" ? await startPayWayPayment(bookingId) : await startPayPalPayment(bookingId);
    if (!result.success) {
      setRedirecting(false);
      toast.error(result.error ?? t("Could not start this payment."));
      return;
    }
    if (result.approvalUrl) {
      window.location.assign(result.approvalUrl);
      return;
    }
    if (result.payWayAction && result.payWayFields) {
      const form = document.createElement("form");
      form.method = "POST";
      form.action = result.payWayAction;
      for (const [name, value] of Object.entries(result.payWayFields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
      return;
    }
    setRedirecting(false);
    toast.error(t("Could not start this payment."));
  }

  if (redirectInProgress) {
    const provider = redirectInProgress === "PAYPAL" ? "paypal" : "aba";
    return (
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-display text-2xl">{t("A payment is still open")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {redirectInProgress === "PAYPAL"
            ? t("You started paying with PayPal but didn't finish.")
            : t("You started paying by card but didn't finish.")}{" "}
          {t("If you were charged, wait a minute and refresh. Otherwise cancel it and choose again.")}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button asChild variant="sunset">
            <a href={`/api/payments/${provider}/cancel?bookingId=${encodeURIComponent(bookingId)}`}>
              {t("Cancel it and choose again")}
            </a>
          </Button>
          <Button variant="outline" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" /> {t("Refresh")}
          </Button>
        </div>
      </section>
    );
  }

  const methods: { id: Method; title: string; detail: string; enabled: boolean; logos: React.ReactNode }[] = [
    {
      id: "khqr",
      title: t("KHQR / Bakong"),
      detail: t("Scan with ABA, ACLEDA, Wing or any Cambodian banking app"),
      enabled: true,
      logos: <KhqrMark />,
    },
    {
      id: "card",
      title: t("Credit or debit card"),
      detail: t("Visa or Mastercard, on ABA PayWay's secure page"),
      enabled: payWayEnabled,
      logos: <span className="flex gap-1"><VisaMark /><MastercardMark /></span>,
    },
    {
      id: "paypal",
      title: "PayPal",
      detail: t("Pay with your PayPal balance or a saved card"),
      enabled: payPalEnabled,
      logos: <PayPalMark />,
    },
  ];
  // Only offer what actually works; a greyed-out option looks broken.
  const available = methods.filter((option) => option.enabled);
  const khqrDue = bakongTestMode ? testAmountCents : totalAmountCents;

  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[1.75rem]">{t("Payment")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("Choose how you'd like to pay.")}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" /> {t("Secure")}
        </span>
      </div>

      <div role="radiogroup" aria-label={t("Payment method")} className="mt-6 overflow-hidden rounded-2xl border border-border">
        {available.map((option, index) => {
          const selected = method === option.id;
          return (
            <div
              key={option.id}
              className={cn(
                "transition-colors",
                index > 0 && "border-t border-border",
                selected ? "bg-primary/[0.035]" : "bg-card"
              )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={redirecting}
                onClick={() => setMethod(option.id)}
                className="flex w-full items-center gap-3.5 px-4 py-4 text-left sm:px-5"
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition",
                    selected ? "border-primary" : "border-muted-foreground/40"
                  )}
                  aria-hidden="true"
                >
                  {selected && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{option.title}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{option.detail}</span>
                </span>
                <span className="hidden shrink-0 min-[420px]:block">{option.logos}</span>
              </button>

              {selected && (
                <div className="px-4 pb-5 sm:px-5 sm:pl-[3.4rem]">
                  {option.id === "khqr" && (
                    <KhqrPanel
                      bookingId={bookingId}
                      totalAmountCents={totalAmountCents}
                      dueCents={khqrDue}
                      autoConfirm={khqrAutoConfirm}
                      testMode={bakongTestMode}
                    />
                  )}
                  {option.id !== "khqr" && (
                    <div className="space-y-4">
                      <p className="flex items-start gap-2.5 rounded-xl bg-secondary/70 p-3.5 text-sm text-muted-foreground">
                        {option.id === "card" ? <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                        {option.id === "card"
                          ? t("You'll enter your card on ABA PayWay's secure page, then come back here automatically.")
                          : t("You'll log in to PayPal to approve the payment, then come back here automatically.")}
                      </p>
                      {option.id === "paypal" ? (
                        <button
                          type="button"
                          disabled={redirecting}
                          onClick={() => payRedirect("paypal")}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FFC439] text-[15px] font-semibold text-[#111] shadow-sm transition hover:brightness-95 disabled:opacity-60"
                        >
                          {redirecting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          {t("Pay with")}
                          <span className="font-extrabold italic"><span className="text-[#003087]">Pay</span><span className="text-[#009CDE]">Pal</span></span>
                        </button>
                      ) : (
                        <Button variant="sunset" size="lg" className="h-12 w-full text-base" disabled={redirecting} onClick={() => payRedirect("card")}>
                          {redirecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                          {t("Pay")} ${money(totalAmountCents)}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-1.5">
          <Lock className="mt-px h-3.5 w-3.5 shrink-0" /> {t("Encrypted and processed by Bakong, ABA PayWay or PayPal. We never see your card or bank details.")}
        </p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t("By paying, you agree to our")}{" "}
        <a href="/terms" target="_blank" className="font-medium text-foreground underline underline-offset-2">{t("Terms of service")}</a>.
      </p>
    </section>
  );
}

/* ----------------------------------------------------------------------------------------- */

function KhqrPanel({
  bookingId,
  totalAmountCents,
  dueCents,
  autoConfirm,
  testMode,
}: {
  bookingId: string;
  totalAmountCents: number;
  /** What the QR asks for: the full price, or the test amount in test mode. */
  dueCents: number;
  autoConfirm: boolean;
  testMode: boolean;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [khqr, setKhqr] = useState<StartKhqrResult | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState<"waiting" | "paid" | "expired" | "trouble">("waiting");
  const [submitting, setSubmitting] = useState(false);
  const [manualAmount, setManualAmount] = useState((dueCents / 100).toFixed(2));
  const errors = useRef(0);

  const expiresAt = khqr?.expiresAt ? new Date(khqr.expiresAt).getTime() : null;
  const secondsLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0;
  const timeUp = Boolean(expiresAt) && secondsLeft === 0;

  async function generate() {
    setLoading(true);
    const result = await startKhqrPayment(bookingId);
    setLoading(false);
    if (!result.success) {
      toast.error(result.error ?? t("Could not create the KHQR code."));
      return;
    }
    errors.current = 0;
    setStatus("waiting");
    setNow(Date.now());
    setKhqr(result);
  }

  // Countdown
  useEffect(() => {
    if (!expiresAt || status === "paid") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, status]);

  // Ask the server (which asks Bakong) whether the transfer has arrived.
  useEffect(() => {
    const attemptId = khqr?.attemptId;
    if (khqr?.mode !== "dynamic" || !attemptId || status === "paid" || status === "expired") return;
    let cancelled = false;
    const poll = window.setInterval(async () => {
      const result = await checkKhqrPayment(attemptId);
      if (cancelled) return;
      if (result.status === "paid") {
        setStatus("paid");
        window.setTimeout(() => router.refresh(), 1800);
      } else if (result.status === "expired" || result.status === "closed") {
        setStatus("expired");
      } else if (result.status === "error") {
        errors.current += 1;
        if (errors.current >= 3) setStatus("trouble");
      } else {
        errors.current = 0;
        setStatus((current) => (current === "trouble" ? "waiting" : current));
      }
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [khqr, status, router]);

  async function submitManual() {
    setSubmitting(true);
    const amount = khqr?.mode === "manual" ? ((khqr.amountCents ?? totalAmountCents) / 100).toFixed(2) : manualAmount;
    const result = await submitBakongPayment({ bookingId, amount });
    setSubmitting(false);
    if (!result.success) {
      toast.error(result.error ?? t("Could not submit this payment."));
      return;
    }
    toast.success(t("Payment submitted for review."));
    router.refresh();
  }

  if (!khqr) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-border bg-background p-4">
          <div>
            <p className="text-xs text-muted-foreground">{t("You'll pay")}</p>
            <p className="flex flex-wrap items-baseline gap-2">
              <span className="font-display text-3xl tabular-nums">${money(dueCents)}</span>
              <span className="text-sm text-muted-foreground">USD</span>
              {testMode && dueCents < totalAmountCents && (
                <span className="text-sm text-muted-foreground line-through">${money(totalAmountCents)}</span>
              )}
            </p>
          </div>
          {testMode && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
              {t("Test mode")}
            </span>
          )}
        </div>

        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: QrCode, text: t("Show your KHQR code") },
            { icon: ScanLine, text: t("Scan it in your banking app") },
            { icon: CheckCircle2, text: autoConfirm ? t("Confirm. We detect it instantly") : t("Confirm, then tell us you've paid") },
          ].map(({ icon: Icon, text }, index) => (
            <li key={text} className="flex items-center gap-3 rounded-xl bg-secondary/60 p-3 text-sm sm:flex-col sm:items-start sm:gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-sm">
                <Icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("Step")} {index + 1}</span>
                <span className="font-medium leading-snug">{text}</span>
              </span>
            </li>
          ))}
        </ol>

        <div>
          <p className="text-xs text-muted-foreground">{t("Works with")}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {["ABA Mobile", "ACLEDA", "Wing Bank", "Canadia", "Prince Bank", "Chip Mong", "Bakong"].map((bank) => (
              <li key={bank} className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium">{bank}</li>
            ))}
            <li className="rounded-full px-1 py-1 text-xs text-muted-foreground">{t("+ all KHQR banks")}</li>
          </ul>
        </div>

        <Button variant="sunset" size="lg" onClick={generate} disabled={loading} className="h-12 w-full text-base shadow-lg shadow-sunset/20">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
          {t("Show KHQR")} · ${money(dueCents)}
        </Button>
        {testMode && dueCents < totalAmountCents && (
          <p className="text-center text-xs text-muted-foreground">
            {t("Test mode is on for this demo: you pay")} ${money(dueCents)} {t("instead of")} ${money(totalAmountCents)}.
          </p>
        )}
      </div>
    );
  }

  const amountCents = khqr.amountCents ?? totalAmountCents;
  const minutes = Math.floor(secondsLeft / 60).toString().padStart(2, "0");
  const seconds = (secondsLeft % 60).toString().padStart(2, "0");
  // Dynamic QRs wait for the server's verdict (it allows a short grace period); manual ones expire on the clock.
  const expired = status === "expired" || (khqr.mode === "manual" && timeUp);

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr] md:items-start">
      {/* KHQR card, styled after the official KHQR presentation */}
      <div className="relative mx-auto w-full max-w-[280px]">
        {khqr.mode === "static" ? (
          <Image
            src="/images/bakong-qr.png"
            alt="KHQR"
            width={768}
            height={1152}
            className="h-auto w-full rounded-2xl shadow-xl shadow-black/10 ring-1 ring-black/5"
          />
        ) : (
        <div className="overflow-hidden rounded-2xl bg-white text-neutral-900 shadow-xl shadow-black/10 ring-1 ring-black/5">
          <div className="relative flex h-14 items-center justify-center bg-[#E1232E]">
            <span className="text-xl font-bold tracking-[0.2em] text-white">KHQR</span>
            <span className="absolute -bottom-px right-0 h-0 w-0 border-b-[22px] border-l-[44px] border-b-white border-l-transparent" />
          </div>
            <>
              <div className="px-6 pb-4 pt-5">
                <p className="truncate text-sm text-neutral-600">{khqr.merchantName}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">
                  {money(amountCents)} <span className="text-sm font-semibold text-neutral-500">USD</span>
                </p>
              </div>
              <div className="relative border-t-2 border-dashed border-neutral-200">
                <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-card" />
                <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-card" />
              </div>
              <div className="relative p-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={khqr.qrImage}
                  alt={t("KHQR code for this booking")}
                  className={cn("h-auto w-full transition", (expired || status === "paid") && "opacity-10 blur-[2px]")}
                />
                {!expired && status !== "paid" && (
                  <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-white bg-[#E1232E] text-lg font-bold text-white">
                    $
                  </span>
                )}
                {status === "paid" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-emerald-600">
                    <CheckCircle2 className="h-16 w-16 animate-in zoom-in-50 duration-300" />
                    <p className="font-semibold">{t("Payment received")}</p>
                  </div>
                )}
                {expired && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                    <p className="font-semibold">{t("This QR has expired")}</p>
                    <Button size="sm" onClick={generate} disabled={loading}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      {t("Get a new QR")}
                    </Button>
                  </div>
                )}
              </div>
            </>
        </div>
        )}
      </div>

      <div className="space-y-5">
        {khqr.mode !== "static" && status !== "paid" && !expired && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary/60 p-4">
            <span className="flex items-center gap-2.5 text-sm font-medium">
              {khqr.mode === "dynamic" ? (
                status === "trouble" ? (
                  <><AlertTriangle className="h-4 w-4 text-amber-500" /> {t("Still checking with Bakong…")}</>
                ) : (
                  <>
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
                    </span>
                    {t("Waiting for your payment…")}
                  </>
                )
              ) : (
                <><Smartphone className="h-4 w-4 text-primary" /> {t("Scan to pay")}</>
              )}
            </span>
            <span className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-sm font-semibold tabular-nums",
              secondsLeft <= 60 ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
            )}>
              <Clock3 className="h-4 w-4" /> {minutes}:{seconds}
            </span>
          </div>
        )}

        {status === "paid" ? (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-4 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("Payment received — confirming your booking…")}
          </p>
        ) : (
          <ol className="space-y-2.5 text-sm text-muted-foreground">
            <li>1. {t("Open your banking app (ABA, ACLEDA, Wing, Canadia, …) and tap Scan.")}</li>
            <li>2. {khqr.mode === "static"
              ? `${t("Scan this code and enter")} $${money(amountCents)}.`
              : t("Scan this code. The amount is filled in for you.")}</li>
            <li>3. {khqr.mode === "dynamic"
              ? t("Confirm the payment. This page updates by itself — don't close it.")
              : t("Confirm the payment, then press the button below.")}</li>
          </ol>
        )}

        {khqr.qrImage && status !== "paid" && !expired && (
          <a
            href={khqr.qrImage}
            download="explorer-khqr.png"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline md:hidden"
          >
            <Download className="h-4 w-4" /> {t("Paying on this phone? Save the QR, then open it from your banking app.")}
          </a>
        )}

        {status === "trouble" && (
          <p className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
            {t("We can't reach Bakong right now. If you've already paid, keep this page open or contact us with your booking reference — you won't be charged twice.")}
          </p>
        )}

        {khqr.mode !== "dynamic" && status !== "paid" && !expired && (
          <div className="space-y-3 rounded-xl border border-border p-4">
            {khqr.mode === "static" && (
              <div>
                <label className="mb-1.5 block text-xs font-medium" htmlFor="khqr-amount">{t("Amount paid (USD)")}</label>
                <Input id="khqr-amount" type="number" min={(dueCents / 100).toFixed(2)} step="0.01" value={manualAmount}
                  onChange={(event) => setManualAmount(event.target.value)} />
              </div>
            )}
            <Button className="w-full" onClick={submitManual} disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("I have paid — submit for review")}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t("Our team checks the transfer and confirms your booking, usually within a few hours.")}
            </p>
          </div>
        )}
        {testMode && status !== "paid" && amountCents < totalAmountCents && (
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            {t("Test mode is on for this demo: you pay")} ${money(amountCents)} {t("instead of")} ${money(totalAmountCents)}.
          </p>
        )}
      </div>
    </div>
  );
}

/* Payment brand marks ------------------------------------------------------------------------ */

function MarkBox({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-7 min-w-[44px] items-center justify-center rounded-md border border-border bg-white px-1.5", className)}>
      {children}
    </span>
  );
}

function KhqrMark() {
  return (
    <MarkBox className="border-[#E1232E] bg-[#E1232E]">
      <span className="text-[11px] font-bold tracking-[0.12em] text-white">KHQR</span>
    </MarkBox>
  );
}

function VisaMark() {
  return (
    <MarkBox>
      <span className="text-[13px] font-extrabold italic tracking-tight text-[#1A1F71]">VISA</span>
    </MarkBox>
  );
}

function MastercardMark() {
  return (
    <MarkBox>
      <svg viewBox="0 0 36 22" className="h-4 w-auto" aria-label="Mastercard">
        <circle cx="13" cy="11" r="9" fill="#EB001B" />
        <circle cx="23" cy="11" r="9" fill="#F79E1B" />
        <path d="M18 3.5a9 9 0 0 1 0 15 9 9 0 0 1 0-15z" fill="#FF5F00" />
      </svg>
    </MarkBox>
  );
}

function PayPalMark() {
  return (
    <MarkBox>
      <span className="text-[13px] font-extrabold italic">
        <span className="text-[#003087]">Pay</span><span className="text-[#009CDE]">Pal</span>
      </span>
    </MarkBox>
  );
}

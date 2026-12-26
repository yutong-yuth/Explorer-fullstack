"use client";

import {
  AtSign,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Download,
  Loader2,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Users,
  Zap,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  cancelTelegramConnection,
  createTelegramLink,
  getTelegramConnectionStatus,
  startTelegramConnection,
} from "@/lib/actions/telegram";
import { useLanguage } from "@/lib/language";
import { PHONE_COUNTRIES } from "@/lib/telegram-connect";
import { cn } from "@/lib/utils";

type Tab = "quick" | "phone" | "username";
type QuickLink = { link: string; botUsername: string; qr: string; expiresAt: string };
type Started = { link: string; botUsername: string; display: string; qr: string; method: "phone" | "username" };

const POLL_MS = 2_500;
const AUTO_CLOSE_MS = 3_000;

/** Telegram's own blue, used only for Telegram-specific UI. */
const TG = "#229ED9";

/**
 * Three ways to connect Telegram:
 *  - One tap: opens the Telegram on this device, press Start, done.
 *  - Phone number / Username: for someone else's Telegram (a son booking for his parent),
 *    or when Telegram isn't on this device. The booker shares a link; the other person presses Start.
 */
export function TelegramConnectDialog({
  open,
  onOpenChange,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected?: (displayName: string | null) => void;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>("quick");
  const [connectedAs, setConnectedAs] = useState<string | null | undefined>(undefined);

  // One tap
  const [quick, setQuick] = useState<QuickLink | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [expired, setExpired] = useState(false);

  // Phone number / username
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("855");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState<Started | null>(null);

  const connected = connectedAs !== undefined;
  const requested = useRef(false);

  const makeLink = useCallback(async () => {
    setQuickError(null);
    setExpired(false);
    setOpened(false);
    setQuick(null);
    try {
      const result = await createTelegramLink();
      if (!result.success) {
        setQuickError(t(result.error ?? "Something went wrong. Please try again."));
        return;
      }
      setQuick({ link: result.link, botUsername: result.botUsername, qr: result.qr, expiresAt: result.expiresAt });
    } catch {
      setQuickError(t("Something went wrong. Please try again."));
    }
  }, [t]);

  // Fresh state each time it opens, with the one-tap link ready straight away.
  useEffect(() => {
    if (!open) {
      requested.current = false;
      return;
    }
    if (requested.current) return;
    requested.current = true;
    setTab("quick");
    setStarted(null);
    setConnectedAs(undefined);
    setError(null);
    void makeLink();
  }, [open, makeLink]);

  // Watch for Start being pressed in Telegram; also checks the moment someone comes back to this tab.
  const waiting = open && !connected && ((tab === "quick" && Boolean(quick) && !expired) || (tab !== "quick" && Boolean(started)));
  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    const check = async () => {
      if (stopped) return;
      try {
        const status = await getTelegramConnectionStatus();
        if (status.connected && !stopped) {
          stopped = true;
          setConnectedAs(status.displayName);
          onConnected?.(status.displayName);
          router.refresh();
        }
      } catch {
        // try again on the next tick
      }
    };
    const timer = window.setInterval(check, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [waiting, onConnected, router]);

  // The personal one-tap link stops working after a while; offer a new one instead of a dead button.
  useEffect(() => {
    if (!quick || connected) return;
    const ms = new Date(quick.expiresAt).getTime() - Date.now();
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, ms));
    return () => window.clearTimeout(timer);
  }, [quick, connected]);

  // Once connected, show the success screen briefly and go back to the page by itself.
  useEffect(() => {
    if (!open || !connected) return;
    const timer = window.setTimeout(() => onOpenChange(false), AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open, connected, onOpenChange]);

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("Link copied. Paste it in your browser or Telegram."));
    } catch {
      toast.error(t("Could not copy the link."));
    }
  }

  async function switchTab(next: Tab) {
    if (next === tab) return;
    setError(null);
    if (started) {
      // Withdraw a phone/username request that was never confirmed.
      setStarted(null);
      await cancelTelegramConnection().catch(() => undefined);
    }
    setTab(next);
    // Starting a phone/username request replaces the one-tap link, so make a fresh one on the way back.
    if (next === "quick" && (started || !quick)) void makeLink();
  }

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (tab === "quick") return;
    setError(null);
    setBusy(true);
    const result = await startTelegramConnection({ method: tab, value: tab === "username" ? username : phone, countryCode: country });
    setBusy(false);
    if (!result.success) {
      setError(t(result.error ?? "Something went wrong. Please try again."));
      return;
    }
    setStarted({ link: result.link, botUsername: result.botUsername, display: result.display, qr: result.qr, method: tab });
  }

  function close(next: boolean) {
    // Closing keeps any link alive: someone booking for a parent shares it and closes the window.
    // Links expire by themselves (one tap: 30 minutes, shared: 24 hours).
    onOpenChange(next);
    // Show the "Waiting for … to press Start" status on the page behind.
    if (!next && started && !connected) router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-md">
        {/* Header */}
        <div className="relative overflow-hidden rounded-t-2xl px-6 pb-6 pt-7 text-white" style={{ background: `linear-gradient(135deg, ${TG}, #1a7fb0)` }}>
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-16 right-16 h-32 w-32 rounded-full bg-white/10" />
          <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 shadow-inner backdrop-blur">
            {connected ? <CheckCircle2 className="h-6 w-6" /> : <Send className="h-6 w-6 -translate-x-px translate-y-px" />}
          </span>
          <DialogTitle className="relative mt-4 font-display text-2xl text-white">
            {connected ? t("Telegram connected") : t("Connect Telegram")}
          </DialogTitle>
          <DialogDescription className="relative mt-1 text-sm text-white/85">
            {connected
              ? t("Your ticket and invoice will arrive in Telegram after each confirmed booking.")
              : t("Get your ticket and invoice in Telegram automatically after each confirmed booking.")}
          </DialogDescription>
        </div>

        <div className="p-6">
          {connected ? (
            <div className="text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                <CheckCircle2 className="h-9 w-9" />
              </span>
              <p className="mt-4 font-medium">
                {t("Connected as")} <span className="text-[#1c8dc2]">{connectedAs ?? started?.display ?? t("your Telegram account")}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{t("Tickets for your paid trips are on their way.")}</p>
              <div className="mx-auto mt-6 h-1 w-40 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <div className="h-full rounded-full bg-emerald-500" style={{ animation: `tg-shrink ${AUTO_CLOSE_MS}ms linear forwards` }} />
              </div>
              <p role="status" className="mt-2 text-xs text-muted-foreground">{t("Taking you back to the page…")}</p>
              <style>{"@keyframes tg-shrink { from { width: 100%; } to { width: 0%; } }"}</style>
              <Button className="mt-5 w-full" onClick={() => onOpenChange(false)}>
                {t("Done")}
              </Button>
            </div>
          ) : (
            <>
              {!started && (
                <div role="tablist" aria-label={t("Connect with")} className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1">
                  {(
                    [
                      { id: "quick", label: t("One tap"), icon: Zap },
                      { id: "phone", label: t("Phone"), icon: Phone },
                      { id: "username", label: t("Username"), icon: AtSign },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={tab === id}
                      onClick={() => void switchTab(id)}
                      className={cn(
                        "flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium transition-all sm:flex-row sm:gap-1.5 sm:text-sm",
                        tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" /> <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              )}

              {tab === "quick" ? (
                <div className="mt-5">
                  <QuickConnect
                    quick={quick}
                    error={quickError}
                    opened={opened}
                    expired={expired}
                    onOpen={() => setOpened(true)}
                    onRetry={makeLink}
                    onCopy={() => quick && copy(quick.link)}
                    onSomeoneElse={() => void switchTab("phone")}
                  />
                </div>
              ) : !started ? (
                <form onSubmit={submitManual} className="mt-5">
                  <p className="flex items-start gap-2 rounded-xl bg-[#229ED9]/[0.07] px-3 py-2.5 text-xs leading-relaxed text-foreground/80">
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#1c8dc2]" aria-hidden="true" />
                    {t("Booking for a parent or friend? Enter their Telegram details. We'll give you a link to send them, and their tickets will go to their Telegram.")}
                  </p>

                  {tab === "username" ? (
                    <div className="mt-4">
                      <label htmlFor="tg-username" className="text-sm font-medium">
                        {t("Telegram username")}
                      </label>
                      <div className="relative mt-1.5">
                        <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="tg-username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value.replace(/^@+/, ""))}
                          placeholder="username"
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="h-12 pl-9 text-base"
                          autoFocus
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">{t("Find it in Telegram → Settings → Username.")}</p>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <label htmlFor="tg-phone" className="text-sm font-medium">
                        {t("Phone number used on Telegram")}
                      </label>
                      <div className="mt-1.5 flex gap-2">
                        <select
                          aria-label={t("Country code")}
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="h-12 w-[7.5rem] shrink-0 rounded-lg border border-input bg-background px-2 text-sm"
                        >
                          {PHONE_COUNTRIES.map((c) => (
                            <option key={c.code + c.label} value={c.code}>
                              {c.flag} +{c.code}
                            </option>
                          ))}
                        </select>
                        <Input
                          id="tg-phone"
                          type="tel"
                          inputMode="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="12 345 678"
                          autoComplete="tel-national"
                          className="h-12 text-base"
                          autoFocus
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {t("In Telegram they'll tap one button to share this number, so we know it's the right person.")}
                      </p>
                    </div>
                  )}

                  {error && (
                    <p role="alert" className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {error}
                    </p>
                  )}

                  <Button
                    type="submit"
                    className="mt-5 h-12 w-full text-base text-white hover:brightness-105"
                    style={{ backgroundColor: TG }}
                    disabled={busy || (tab === "username" ? username.trim().length < 5 : phone.replace(/\D/g, "").length < 6)}
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {t("Continue")}
                  </Button>
                </form>
              ) : (
                <ShareStep
                  started={started}
                  onChange={async () => {
                    setStarted(null);
                    await cancelTelegramConnection().catch(() => undefined);
                  }}
                  onCopy={() => copy(started.link)}
                />
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ----------------------------------------------------------- one-tap screen */

function QuickConnect({
  quick,
  error,
  opened,
  expired,
  onOpen,
  onRetry,
  onCopy,
  onSomeoneElse,
}: {
  quick: QuickLink | null;
  error: string | null;
  opened: boolean;
  expired: boolean;
  onOpen: () => void;
  onRetry: () => void;
  onCopy: () => void;
  onSomeoneElse: () => void;
}) {
  const { t } = useLanguage();

  if (error) {
    return (
      <div className="text-center">
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          {error}
        </p>
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> {t("Try again")}
        </Button>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="text-center">
        <p className="text-sm text-muted-foreground">{t("This connect link has expired. Get a fresh one. It only takes a second.")}</p>
        <Button className="mt-4 h-12 w-full text-base text-white hover:brightness-105" style={{ backgroundColor: TG }} onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> {t("Get a new link")}
        </Button>
      </div>
    );
  }

  return (
    <div>
      <ol className="space-y-3">
        <Step n={1}>
          {t("Tap")} <b>{t("Open Telegram")}</b>
        </Step>
        <Step n={2}>
          {t("Press")} <b>Start</b> {t("in the chat. That's it!")}
        </Step>
      </ol>

      <Button
        asChild={Boolean(quick)}
        disabled={!quick}
        className="mt-5 h-12 w-full text-base text-white shadow-md shadow-[#229ED9]/25 hover:brightness-105"
        style={{ backgroundColor: TG }}
      >
        {quick ? (
          <a href={quick.link} target="_blank" rel="noreferrer" onClick={onOpen}>
            <Send className="h-4 w-4" /> {t("Open Telegram")}
          </a>
        ) : (
          <span>
            <Loader2 className="h-4 w-4 animate-spin" /> {t("Preparing your link…")}
          </span>
        )}
      </Button>

      {opened && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {t("Telegram didn't open?")}{" "}
          <button type="button" onClick={onCopy} className="inline-flex items-center gap-1 font-medium text-[#1c8dc2] hover:underline">
            <Copy className="h-3 w-3" /> {t("Copy the link")}
          </button>
        </p>
      )}

      {/* On a computer: scan with the phone that has Telegram. */}
      <div className="mt-5 hidden items-center gap-4 rounded-2xl border border-border bg-secondary/40 p-4 sm:flex">
        {quick ? (
          <Image
            src={quick.qr}
            alt={t("QR code to open the Explore bot in Telegram")}
            width={112}
            height={112}
            unoptimized
            className="h-28 w-28 shrink-0 rounded-lg bg-white p-1.5"
          />
        ) : (
          <span className="flex h-28 w-28 shrink-0 items-center justify-center rounded-lg bg-card">
            <QrCode className="h-8 w-8 text-muted-foreground/40" />
          </span>
        )}
        <div className="text-sm">
          <p className="flex items-center gap-1.5 font-medium">
            <Smartphone className="h-4 w-4 text-[#1c8dc2]" /> {t("Telegram is on your phone?")}
          </p>
          <p className="mt-1 text-muted-foreground">{t("Scan this with your phone camera, then press Start.")}</p>
        </div>
      </div>

      {quick && <Waiting />}

      <div className="mt-5 space-y-2 border-t border-border pt-4 text-center text-xs text-muted-foreground">
        <p>
          {t("Booking for someone else?")}{" "}
          <button type="button" onClick={onSomeoneElse} className="font-medium text-[#1c8dc2] hover:underline">
            {t("Use their phone number or username")}
          </button>
        </p>
        <p>
          {t("No Telegram yet?")}{" "}
          <a href="https://telegram.org/apps" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-[#1c8dc2] hover:underline">
            <Download className="h-3 w-3" /> {t("Get it free")}
          </a>
        </p>
        <p className="text-balance pt-1">
          <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" />
          {t("We only use Telegram to send your bookings and support replies.")}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------- phone/username: send the link */

function ShareStep({
  started,
  onChange,
  onCopy,
}: {
  started: Started;
  onChange: () => void;
  onCopy: () => void;
}) {
  const { t } = useLanguage();
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  const message = t("Press Start in this Telegram chat to get your Explore travel tickets:");
  const telegramShare = `https://t.me/share/url?url=${encodeURIComponent(started.link)}&text=${encodeURIComponent(message)}`;

  async function share() {
    try {
      await navigator.share({ title: "Explore", text: message, url: started.link });
    } catch {
      // closed the share sheet: nothing to do
    }
  }

  return (
    <div>
      <button type="button" onClick={onChange} className="-ml-1 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> {t("Change")} {started.display}
      </button>

      {/* Their own Telegram is on another phone: send them the link. */}
      <div className="mt-4 rounded-2xl border border-[#229ED9]/30 bg-[#229ED9]/[0.06] p-4">
        <p className="text-sm font-semibold">{t("Send this link to")} {started.display}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("They open it and press Start. That's all.")}{" "}
          {started.method === "phone"
            ? t("If they find our bot another way, Telegram asks them to share their number with one tap.")
            : t("If they find our bot another way, they just tap Yes, connect.")}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {canShare ? (
            <Button type="button" className="text-white hover:brightness-105" style={{ backgroundColor: TG }} onClick={share}>
              <Share2 className="h-4 w-4" /> {t("Share link")}
            </Button>
          ) : (
            <Button asChild className="text-white hover:brightness-105" style={{ backgroundColor: TG }}>
              <a href={telegramShare} target="_blank" rel="noreferrer">
                <Send className="h-4 w-4" /> {t("Send via Telegram")}
              </a>
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onCopy}>
            <Copy className="h-4 w-4" /> {t("Copy link")}
          </Button>
        </div>
      </div>

      {/* Or it's this person's own Telegram, on this device. */}
      <div className="mt-4 flex items-center gap-4">
        <Image
          src={started.qr}
          alt={t("QR code to open the Explore bot in Telegram")}
          width={96}
          height={96}
          unoptimized
          className="hidden h-24 w-24 shrink-0 rounded-lg border border-border bg-white p-1 sm:block"
        />
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-muted-foreground">{t("Are they next to you? Scan the QR code with their phone, or open it here:")}</p>
          <a href={started.link} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 font-medium text-[#1c8dc2] hover:underline">
            <Send className="h-3.5 w-3.5" /> {t("Open Telegram on this device")}
          </a>
        </div>
      </div>

      <Waiting text={t("Waiting for them to press Start… this window updates by itself.")} />
      <p className="mt-2 text-center text-xs text-muted-foreground">
        {t("You can close this window. The link works for 24 hours, and their tickets are sent as soon as they press Start.")}
      </p>
    </div>
  );
}

function Waiting({ text }: { text?: string }) {
  const { t } = useLanguage();
  return (
    <p role="status" className="mt-5 text-balance text-center text-sm text-muted-foreground">
      <span className="relative mr-2 inline-flex h-2.5 w-2.5 align-middle">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ backgroundColor: TG }} />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TG }} />
      </span>
      {text ?? t("Waiting for Telegram… this window updates by itself.")}
    </p>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-sm">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#229ED9]/10 text-xs font-bold text-[#1c8dc2]">
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

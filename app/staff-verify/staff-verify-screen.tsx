"use client";

import { Check, Clock3, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { signOut } from "next-auth/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type State = "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "MISSING" | "NONE";
type Problem = "denied" | "unavailable" | null;

/** How long to wait for the browser's camera/location permission prompts before going on without them. */
const PROMPT_TIMEOUT_MS = 15_000;

/** Takes one photo from the front camera without showing any preview, then turns the camera off. */
async function takeSecurityPhoto(): Promise<{ photo: Blob | null; problem: Problem }> {
  if (!navigator.mediaDevices?.getUserMedia) return { photo: null, problem: "unavailable" };
  let timedOut = false;
  let stream: MediaStream | null = null;
  try {
    const request = navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    // If the prompt is answered after we gave up, switch the camera straight back off.
    request.then((late) => timedOut && late.getTracks().forEach((track) => track.stop())).catch(() => {});
    stream = await Promise.race([
      request,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), PROMPT_TIMEOUT_MS)),
    ]);

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 900)); // let the exposure settle

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    return { photo, problem: photo ? null : "unavailable" };
  } catch (error) {
    if (error instanceof Error && error.message === "timeout") timedOut = true;
    const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
    return { photo: null, problem: denied ? "denied" : "unavailable" };
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
  }
}

function getLocation(): Promise<{ location: GeolocationCoordinates | null; problem: Problem }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ location: null, problem: "unavailable" });
    const giveUp = setTimeout(() => resolve({ location: null, problem: "unavailable" }), PROMPT_TIMEOUT_MS);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        clearTimeout(giveUp);
        resolve({ location: position.coords, problem: null });
      },
      (error) => {
        clearTimeout(giveUp);
        resolve({ location: null, problem: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable" });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }
    );
  });
}

const DEFAULT_WINDOW_S = 90;
const RING_RADIUS = 70;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

type Look = "verifying" | "approved" | "rejected" | "expired" | "failed";

/**
 * The shield in the middle. While verifying: soft pulses plus a ring that slowly drains as the
 * approval window runs out (no numbers on screen). Then it turns into the result icon.
 */
function VerifyMark({ look, progress }: { look: Look; progress: number }) {
  const tone =
    look === "approved" ? "emerald" : look === "rejected" || look === "failed" ? "red" : look === "expired" ? "amber" : "primary";
  const iconBg = {
    primary: "bg-primary text-primary-foreground shadow-primary/40",
    emerald: "bg-emerald-500 text-white shadow-emerald-500/40",
    red: "bg-red-500 text-white shadow-red-500/40",
    amber: "bg-amber-500 text-white shadow-amber-500/40",
  }[tone];
  const ringStroke = { primary: "stroke-primary", emerald: "stroke-emerald-500", red: "stroke-red-500", amber: "stroke-amber-500" }[tone];

  return (
    <div className="relative flex h-44 w-44 items-center justify-center">
      {look === "verifying" && (
        <>
          <span className="verify-pulse absolute inset-6 rounded-full bg-primary/20" aria-hidden="true" />
          <span className="verify-pulse absolute inset-6 rounded-full bg-primary/20 [animation-delay:1.2s]" aria-hidden="true" />
        </>
      )}
      <svg viewBox="0 0 160 160" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="80" cy="80" r={RING_RADIUS} fill="none" strokeWidth="4" className="stroke-black/[0.06] dark:stroke-white/10" />
        <circle
          cx="80"
          cy="80"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - progress)}
          className={cn("transition-[stroke-dashoffset] duration-1000 ease-linear", ringStroke)}
        />
      </svg>
      {look === "verifying" && (
        // A small light travelling around the ring, so it always feels alive.
        <span className="verify-orbit absolute inset-[10px]" aria-hidden="true">
          <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sunset shadow-[0_0_12px_3px] shadow-sunset/60" />
        </span>
      )}
      <span className={cn("verify-pop relative flex h-24 w-24 items-center justify-center rounded-full shadow-2xl transition-colors duration-500", iconBg)} key={look}>
        {look === "approved" ? (
          <Check className="h-12 w-12" strokeWidth={3} />
        ) : look === "rejected" || look === "failed" ? (
          look === "failed" ? <X className="h-11 w-11" strokeWidth={3} /> : <ShieldAlert className="h-11 w-11" />
        ) : look === "expired" ? (
          <Clock3 className="h-11 w-11" />
        ) : (
          <ShieldCheck className="verify-breathe h-11 w-11" />
        )}
      </span>
    </div>
  );
}

export function StaffVerifyScreen({ next, name, bot }: { next: string; name: string | null; bot: string | null }) {
  const [state, setState] = useState<State>("PENDING");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [windowSeconds, setWindowSeconds] = useState(DEFAULT_WINDOW_S);
  const [approver, setApprover] = useState<"self" | "boss">("self");
  const [now, setNow] = useState(() => Date.now());
  /** The request couldn't be sent, or Telegram refused it (e.g. the bot is blocked there). */
  const [failed, setFailed] = useState<"network" | "telegram" | null>(null);
  const started = useRef(false);

  // 1. Take the photo and location once (quietly, nothing shown), then send them for the Telegram alert.
  useEffect(() => {
    if (started.current) return;
    started.current = true;

    (async () => {
      const status = await fetch("/api/staff-login/status", { cache: "no-store" }).then((r) => r.json());
      if (status.state !== "PENDING") return setState(status.state);
      setApprover(status.approver);
      const expires = Date.parse(status.expiresAt);
      setExpiresAt(expires);
      setWindowSeconds(Math.max(DEFAULT_WINDOW_S, Math.ceil((expires - Date.now()) / 1000)));
      if (status.submitted) return;

      const [camera, place] = await Promise.all([takeSecurityPhoto(), getLocation()]);
      const form = new FormData();
      if (camera.photo) form.set("photo", camera.photo, "login.jpg");
      else if (camera.problem) form.set("cameraProblem", camera.problem);
      if (place.location) {
        form.set("latitude", String(place.location.latitude));
        form.set("longitude", String(place.location.longitude));
        form.set("accuracy", String(place.location.accuracy));
      } else if (place.problem) {
        form.set("locationProblem", place.problem);
      }
      const response = await fetch("/api/staff-login/submit", { method: "POST", body: form });
      if (!response.ok && response.status !== 409) return setFailed("network");
      if (response.ok) {
        const result = (await response.json()) as { delivered?: number };
        if (result.delivered === 0) setFailed("telegram");
      }
    })().catch(() => setFailed("network"));
  }, []);

  // 2. Ask every 2 seconds whether Telegram has answered.
  useEffect(() => {
    if (state !== "PENDING") return;
    const poll = setInterval(async () => {
      try {
        const status = await fetch("/api/staff-login/status", { cache: "no-store" }).then((r) => r.json());
        if (status.state !== "PENDING") setState(status.state);
      } catch {
        /* keep waiting; the next poll retries */
      }
    }, 2000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [state]);

  // 3. Approved: open the dashboard. Refused or timed out: log out.
  useEffect(() => {
    if (state === "APPROVED") {
      const timer = setTimeout(() => window.location.assign(next), 1200); // full load, so the session is re-read
      return () => clearTimeout(timer);
    }
    if (state === "NONE") {
      window.location.assign(next);
    } else if (state === "REJECTED" || state === "EXPIRED" || state === "MISSING") {
      const timer = setTimeout(() => void signOut({ callbackUrl: "/login" }), 4000);
      return () => clearTimeout(timer);
    }
  }, [state, next]);

  const secondsLeft = expiresAt ? Math.max(0, (expiresAt - now) / 1000) : windowSeconds;
  const logOut = () => void signOut({ callbackUrl: "/login" });
  const firstName = name?.split(" ")[0];

  const look: Look =
    state === "APPROVED"
      ? "approved"
      : state === "REJECTED"
        ? "rejected"
        : state === "EXPIRED" || state === "MISSING"
          ? "expired"
          : failed
            ? "failed"
            : "verifying";
  const progress = look === "verifying" ? Math.min(1, secondsLeft / windowSeconds) : 1;

  const title = {
    verifying: "Verifying it's you",
    approved: firstName ? `Welcome back, ${firstName}` : "Welcome back",
    rejected: "Sign-in rejected",
    expired: state === "MISSING" ? "Please sign in again" : "Time ran out",
    failed: "Couldn't verify",
  }[look];
  const text = {
    verifying: approver === "boss" ? "Waiting for the Boss to approve on Telegram." : "Approve the request in Telegram to continue.",
    approved: "Opening your dashboard…",
    rejected: "This sign-in was rejected. Signing you out…",
    expired: "Nobody approved in time. Signing you out…",
    failed: failed === "telegram" ? "" : "Check your internet connection and sign in again.",
  }[look];

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#1f5a5a] px-4 dark:bg-[#061a1b]">
      <style>{`
        @keyframes verify-pulse { 0% { transform: scale(1); opacity: .55 } 100% { transform: scale(1.9); opacity: 0 } }
        @keyframes verify-orbit { to { transform: rotate(360deg) } }
        @keyframes verify-breathe { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.08) } }
        @keyframes verify-pop { 0% { transform: scale(.6); opacity: 0 } 70% { transform: scale(1.06); opacity: 1 } 100% { transform: scale(1) } }
        @keyframes verify-rise { from { transform: translateY(8px); opacity: 0 } to { transform: none; opacity: 1 } }
        @media (prefers-reduced-motion: no-preference) {
          .verify-pulse { animation: verify-pulse 2.4s cubic-bezier(.2,.6,.3,1) infinite }
          .verify-orbit { animation: verify-orbit 3.2s linear infinite }
          .verify-breathe { animation: verify-breathe 2.4s ease-in-out infinite }
          .verify-pop { animation: verify-pop .5s cubic-bezier(.2,.8,.3,1.2) both }
          .verify-rise { animation: verify-rise .45s ease-out both }
        }
      `}</style>
      <Image src="/images/auth-preah-khan.png" alt="" aria-hidden="true" fill priority sizes="100vw" className="object-cover dark:brightness-[0.72]" />
      <div aria-hidden="true" className="absolute inset-0 bg-[#0b2b2c]/40 backdrop-blur-md dark:bg-[#031314]/60" />

      <section className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-[32px] border border-white/60 bg-[#eef5f3]/90 px-8 pb-8 pt-10 text-center shadow-2xl shadow-[#0b2b2c]/30 backdrop-blur-xl dark:border-white/15 dark:bg-[#0e2526]/92">
        <Logo className="text-[1.35rem] text-[#103a3c] dark:text-white" />

        <div className="mt-8">
          <VerifyMark look={look} progress={progress} />
        </div>

        <div key={look} className="verify-rise mt-6" aria-live="polite">
          <h1 className="font-display text-2xl leading-tight">{title}</h1>
          {text && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>}
          {failed === "telegram" && look === "failed" && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Telegram didn&apos;t receive the request. Open{" "}
              {bot ? (
                <a href={`https://t.me/${bot}`} target="_blank" rel="noreferrer" className="font-semibold text-foreground underline underline-offset-2">
                  @{bot}
                </a>
              ) : (
                "the Explore bot"
              )}
              , tap <b>Restart</b>, then sign in again.
            </p>
          )}
        </div>

        {look === "failed" ? (
          <Button type="button" className="mt-7 h-11 w-full rounded-full" onClick={logOut}>
            Sign in again
          </Button>
        ) : look === "verifying" ? (
          <button type="button" onClick={logOut} className="mt-8 text-xs font-medium text-muted-foreground underline-offset-4 transition hover:text-foreground hover:underline">
            Cancel
          </button>
        ) : look !== "approved" ? (
          <button type="button" onClick={logOut} className="mt-8 text-xs font-medium text-muted-foreground underline-offset-4 transition hover:text-foreground hover:underline">
            Back to sign in
          </button>
        ) : null}
      </section>
    </main>
  );
}

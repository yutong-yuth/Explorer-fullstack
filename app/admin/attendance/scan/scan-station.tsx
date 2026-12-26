"use client";

import jsQR from "jsqr";
import { AlarmClock, Camera, CameraOff, CheckCircle2, LogOut, Maximize2, RotateCcw, ScanLine, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { scanStaffCard, type ScanResult } from "@/lib/actions/attendance";
import { formatClock, formatMinutes } from "@/lib/attendance";
import { cn } from "@/lib/utils";

type CameraState = "idle" | "starting" | "on" | "denied" | "unsupported";
type Shown = { result: ScanResult; at: number };

const SAME_CARD_PAUSE_MS = 5_000; // ignore the same card held in front of the camera
const RESULT_SHOWN_MS = 4_500;
const FRAME_EVERY_MS = 180;

function beep(kind: "ok" | "warn" | "error") {
  try {
    const ctx = new AudioContext();
    const tones = kind === "ok" ? [880] : kind === "warn" ? [660, 520] : [220, 180];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = kind === "error" ? "square" : "sine";
      gain.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.16);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // sound is optional
  }
}

export function ScanStation() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ text: string; at: number } | null>(null);
  const [camera, setCamera] = useState<CameraState>("idle");
  const [shown, setShown] = useState<Shown | null>(null);
  const [recent, setRecent] = useState<(ScanResult & { success: true; key: number })[]>([]);
  const [clock, setClock] = useState("");

  // Live office clock.
  useEffect(() => {
    const tick = () => setClock(formatClock(new Date()));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, []);

  // Hide the result card after a few seconds.
  useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown((s) => (s?.at === shown.at ? null : s)), RESULT_SHOWN_MS);
    return () => window.clearTimeout(t);
  }, [shown]);

  const handle = useCallback(async (text: string) => {
    const now = Date.now();
    if (busyRef.current) return;
    if (lastRef.current && lastRef.current.text === text && now - lastRef.current.at < SAME_CARD_PAUSE_MS) return;
    lastRef.current = { text, at: now };
    busyRef.current = true;
    try {
      const result = await scanStaffCard(text);
      setShown({ result, at: Date.now() });
      if (!result.success) beep("error");
      else if (result.action === "checked-in" && result.lateMinutes > 0) beep("warn");
      else beep("ok");
      if (result.success && result.action !== "duplicate") {
        setRecent((r) => [{ ...result, key: Date.now() }, ...r].slice(0, 8));
      }
    } catch {
      setShown({ result: { success: false, error: "Could not reach the server. Check the connection." }, at: Date.now() });
      beep("error");
    } finally {
      busyRef.current = false;
    }
  }, []);

  // Camera scanning loop.
  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera("unsupported");
      return;
    }
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setCamera("on");
    } catch (error) {
      setCamera((error as DOMException)?.name === "NotAllowedError" ? "denied" : "unsupported");
    }
  }, []);

  useEffect(() => {
    if (camera !== "on") return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < FRAME_EVERY_MS || busyRef.current) return;
      last = t;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const scale = Math.min(1, 640 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
      if (code?.data) void handle(code.data);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [camera, handle]);

  useEffect(() => {
    void startCamera();
    return () => streamRef.current?.getTracks().forEach((track) => track.stop());
  }, [startCamera]);

  // USB / Bluetooth QR scanners type the code very fast and press Enter.
  useEffect(() => {
    let buffer = "";
    let lastKey = 0;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const now = Date.now();
      if (now - lastKey > 120) buffer = "";
      lastKey = now;
      if (e.key === "Enter") {
        if (buffer.length >= 20) void handle(buffer);
        buffer = "";
      } else if (e.key.length === 1) {
        buffer += e.key;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handle]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="relative overflow-hidden rounded-3xl bg-[hsl(180_62%_10%)] shadow-xl">
        <div className="relative aspect-[4/3] w-full sm:aspect-video">
          <video ref={videoRef} playsInline muted className={cn("h-full w-full object-cover", camera !== "on" && "opacity-0")} />
          <canvas ref={canvasRef} className="hidden" />

          {/* Aim frame */}
          {camera === "on" && !shown && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-56 w-56 sm:h-64 sm:w-64">
                {["left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-2xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-2xl"].map((c) => (
                  <span key={c} className={cn("absolute h-10 w-10 border-sunset", c)} />
                ))}
                <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse bg-sunset/80 shadow-[0_0_12px_hsl(14_76%_57%)]" />
              </div>
            </div>
          )}

          {/* Camera states */}
          {camera !== "on" && !shown && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
              {camera === "starting" || camera === "idle" ? (
                <>
                  <Camera className="h-10 w-10 animate-pulse text-white/70" />
                  <p>Starting camera…</p>
                </>
              ) : (
                <>
                  <CameraOff className="h-10 w-10 text-white/70" />
                  <p className="max-w-sm">
                    {camera === "denied"
                      ? "Camera permission was blocked. Allow the camera for this site in the browser, then try again."
                      : "The camera isn't available here. Cameras need https:// (or localhost). A USB / Bluetooth QR scanner still works."}
                  </p>
                  <Button variant="sunset" onClick={() => void startCamera()}>
                    <RotateCcw className="h-4 w-4" /> Try again
                  </Button>
                </>
              )}
            </div>
          )}

          {/* Result */}
          {shown && <ResultOverlay result={shown.result} />}

          {/* Top bar */}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent p-4 text-white">
            <p className="flex items-center gap-2 text-sm font-medium">
              <ScanLine className="h-4 w-4 text-sunset" /> Hold your staff card QR up to the camera
            </p>
            <button
              type="button"
              onClick={() => void document.documentElement.requestFullscreen?.()}
              className="rounded-full bg-white/15 p-2 backdrop-blur hover:bg-white/25"
              aria-label="Full screen"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <aside className="space-y-4">
        <div className="rounded-3xl bg-card p-6 text-center shadow-sm ring-1 ring-border">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Office time</p>
          <p className="mt-1 font-display text-6xl tabular-nums">{clock}</p>
        </div>
        <div className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border">
          <p className="text-sm font-semibold">Recent scans</p>
          {recent.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Scans appear here.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {recent.map((r) => (
                <li key={r.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{r.name}</span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
                      r.action === "checked-out"
                        ? "bg-secondary text-muted-foreground"
                        : r.lateMinutes > 0
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    )}
                  >
                    {r.action === "checked-out" ? "Out" : "In"} {r.time}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="px-2 text-xs text-muted-foreground">
          First scan of the day checks in, a later scan checks out. Scanning twice within 2 minutes is ignored.
        </p>
      </aside>
    </div>
  );
}

function ResultOverlay({ result }: { result: ScanResult }) {
  if (!result.success) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-red-600/95 p-6 text-center text-white">
        <XCircle className="h-16 w-16" />
        <p className="font-display text-3xl">Not checked in</p>
        <p className="max-w-md text-lg text-white/90">{result.error}</p>
      </div>
    );
  }

  const late = result.action === "checked-in" && result.lateMinutes > 0;
  const tone =
    result.action === "duplicate"
      ? "bg-slate-700/95"
      : result.action === "checked-out"
        ? "bg-[hsl(180_62%_17%)]/95"
        : late
          ? "bg-amber-500/95"
          : "bg-emerald-600/95";
  const Icon = result.action === "checked-out" ? LogOut : late ? AlarmClock : CheckCircle2;
  const initials = result.name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

  return (
    <div className={cn("absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-white", tone)}>
      {result.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={result.image} alt="" className="h-24 w-24 rounded-full object-cover ring-4 ring-white/70" />
      ) : (
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-white/20 font-display text-3xl ring-4 ring-white/50">{initials}</span>
      )}
      <p className="mt-2 font-display text-3xl sm:text-4xl">{result.name}</p>
      <p className="text-sm text-white/80">
        {result.position} · {result.staffNo}
      </p>
      <p className="mt-3 flex items-center gap-2 text-2xl font-semibold">
        <Icon className="h-7 w-7" />
        {result.action === "duplicate"
          ? `Already scanned at ${result.time}`
          : result.action === "checked-out"
            ? `Checked out ${result.time}`
            : late
              ? `Late ${formatMinutes(result.lateMinutes)} · ${result.time}`
              : `Good ${Number(result.time.slice(0, 2)) < 12 ? "morning" : "afternoon"}! In at ${result.time}`}
      </p>
      {result.action === "checked-out" && result.workedMinutes !== null && (
        <p className="text-white/85">Worked {formatMinutes(result.workedMinutes)} today. See you tomorrow!</p>
      )}
      {late && (
        <p className="text-white/90">
          {result.warnedMinutes
            ? result.keptWarning
              ? `Warned ${result.warnedMinutes} min ahead — thanks for letting us know.`
              : `Warned ${result.warnedMinutes} min, arrived later than that.`
            : "No late warning was sent."}
        </p>
      )}
    </div>
  );
}

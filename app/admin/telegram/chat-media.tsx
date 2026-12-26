"use client";

import { Download, ImageOff, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { webmOpusToOgg } from "@/lib/audio/webm-to-ogg";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ helpers */

export function formatDuration(seconds: number | null | undefined) {
  const total = Math.max(0, Math.round(seconds ?? 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** One line for the conversation list, e.g. "📷 Photo" or "🎤 Voice message · 0:12". */
export function mediaPreview(message: { kind: string; content: string; duration: number | null }) {
  if (message.kind === "PHOTO") return message.content ? `📷 ${message.content}` : "📷 Photo";
  if (message.kind === "VOICE") return `🎤 Voice message${message.duration ? ` · ${formatDuration(message.duration)}` : ""}`;
  return message.content;
}

/* ------------------------------------------------------------------- photos */

export type PreparedPhoto = { blob: Blob; url: string; width: number; height: number };

/** Telegram shows photos up to 2560 px; bigger only costs upload time. */
const MAX_PHOTO_SIDE = 2560;
const MAX_PHOTO_BYTES = 4.4 * 1024 * 1024;

/**
 * Shrinks a photo to Telegram's size and re-saves it as JPEG. Re-saving also drops the
 * hidden EXIF data (like the GPS location of where it was taken) before it leaves the browser.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error(`"${file.name}" isn't a photo.`);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${file.name}" can't be opened here. Use a JPG, PNG or WebP photo.`);
  }
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser couldn't prepare this photo.");
  context.fillStyle = "#ffffff"; // transparent PNGs get a white background, like Telegram does
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const encode = (quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  let blob = await encode(0.88);
  if (blob && blob.size > MAX_PHOTO_BYTES) blob = await encode(0.72);
  if (!blob || blob.size > MAX_PHOTO_BYTES) throw new Error(`"${file.name}" is too large to send.`);
  return { blob, url: URL.createObjectURL(blob), width, height };
}

/** Display size in the chat: fits 300×360, keeps the shape, never tiny. */
function photoBox(width: number | null, height: number | null) {
  if (!width || !height) return { width: 260, aspectRatio: "4 / 3" };
  const scale = Math.min(300 / width, 360 / height, 1);
  return { width: Math.max(140, Math.round(width * scale)), aspectRatio: `${width} / ${height}` };
}

export function PhotoView({
  src,
  width,
  height,
  rounded,
  onOpen,
  children,
}: {
  src: string;
  width: number | null;
  height: number | null;
  rounded: string;
  onOpen?: () => void;
  children?: React.ReactNode;
}) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const box = photoBox(width, height);
  const url = attempt ? `${src}${src.includes("?") ? "&" : "?"}r=${attempt}` : src;

  return (
    <div className={cn("relative max-w-full overflow-hidden bg-secondary", rounded)} style={box}>
      {state !== "error" && (
        <button
          type="button"
          onClick={onOpen}
          disabled={!onOpen || state !== "ready"}
          className="block h-full w-full cursor-zoom-in disabled:cursor-default"
          aria-label="Open photo"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={url}
            src={url}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setState("ready")}
            onError={() => setState("error")}
            className={cn("h-full w-full object-cover transition-opacity duration-300", state === "ready" ? "opacity-100" : "opacity-0")}
          />
        </button>
      )}
      {state === "loading" && <div className="absolute inset-0 animate-pulse bg-muted" aria-hidden="true" />}
      {state === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted-foreground">
          <ImageOff className="h-6 w-6" aria-hidden="true" />
          Photo unavailable
          <button
            type="button"
            onClick={() => {
              setState("loading");
              setAttempt((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 font-medium text-foreground shadow-sm ring-1 ring-border hover:bg-secondary"
          >
            <RotateCcw className="h-3 w-3" /> Try again
          </button>
        </div>
      )}
      {children}
    </div>
  );
}

export function PhotoLightbox({ src, onClose }: { src: string | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(src)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex max-h-[94vh] w-auto max-w-[min(94vw,1200px)] items-center justify-center border-0 bg-transparent p-0 shadow-none sm:max-w-[min(94vw,1200px)] [&>button]:bg-black/50 [&>button]:text-white [&>button]:opacity-90"
        overlayClassName="bg-black/85 backdrop-blur-none"
      >
        <DialogTitle className="sr-only">Photo</DialogTitle>
        {src && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="max-h-[94vh] max-w-full rounded-lg object-contain" />
            <a
              href={`${src}${src.includes("?") ? "&" : "?"}download=1`}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-black/70"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </a>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------- voice */

const BAR_COUNT = 36;
const SPEEDS = [1, 1.5, 2] as const;
const PLAY_EVENT = "support-voice-play";

/** A steady, natural-looking waveform for each message (Telegram's bot API doesn't send one). */
function waveform(seed: string) {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const random = () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507) ^ Math.imul(hash ^ (hash >>> 13), 3266489909);
    return ((hash >>> 0) % 1000) / 1000;
  };
  const raw = Array.from({ length: BAR_COUNT }, () => random());
  return raw.map((value, i) => {
    const smooth = (value + (raw[i - 1] ?? value) + (raw[i + 1] ?? value)) / 3;
    const edge = Math.min(1, (Math.min(i, BAR_COUNT - 1 - i) + 2) / 5); // quieter at the start and end
    return 0.18 + 0.82 * smooth * edge;
  });
}

export function VoicePlayer({
  id,
  src,
  duration: knownDuration,
  mine,
  disabled,
}: {
  id: string;
  src: string;
  duration: number | null;
  mine: boolean;
  disabled?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(knownDuration ?? 0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const bars = useRef(waveform(id)).current;
  const progress = duration ? Math.min(1, current / duration) : 0;

  // Only one voice message plays at a time.
  useEffect(() => {
    const onOtherPlay = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) audioRef.current?.pause();
    };
    window.addEventListener(PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(PLAY_EVENT, onOtherPlay);
  }, [id]);

  const toggle = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || disabled) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setFailed(false);
    window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: id }));
    try {
      if (audio.readyState < 2) setLoading(true);
      await audio.play();
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [disabled, id]);

  function seek(event: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>) {
    const audio = audioRef.current;
    if (!audio || !duration || disabled) return;
    let ratio: number;
    if ("key" in event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      ratio = Math.min(1, Math.max(0, (audio.currentTime + (event.key === "ArrowRight" ? 5 : -5)) / duration));
    } else {
      const rect = event.currentTarget.getBoundingClientRect();
      ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    }
    audio.currentTime = ratio * duration;
    setCurrent(audio.currentTime);
    if (audio.paused) void toggle();
  }

  function cycleSpeed() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  return (
    <div className="flex w-[232px] max-w-full items-center gap-2.5 sm:w-[264px]">
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrent(0);
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value) && value > 0) setDuration(value);
          event.currentTarget.playbackRate = speed;
        }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          setPlaying(false);
          setFailed(true);
        }}
      />
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-label={failed ? "Couldn't play, try again" : playing ? "Pause voice message" : "Play voice message"}
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition disabled:opacity-60",
          mine ? "bg-white/20 text-white hover:bg-white/30" : "bg-primary text-primary-foreground hover:bg-primary/90"
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : failed ? (
          <RotateCcw className="h-4 w-4" />
        ) : playing ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 translate-x-px fill-current" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={`${formatDuration(current)} of ${formatDuration(duration)}`}
          onClick={seek}
          onKeyDown={seek}
          className="flex h-7 cursor-pointer items-center gap-[2px] rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {bars.map((height, i) => {
            const played = (i + 0.5) / BAR_COUNT <= progress;
            return (
              <span
                key={i}
                className={cn(
                  "w-[3px] flex-1 rounded-full transition-colors",
                  mine ? (played ? "bg-white" : "bg-white/40") : played ? "bg-primary" : "bg-foreground/20"
                )}
                style={{ height: `${Math.round(height * 100)}%` }}
              />
            );
          })}
        </div>
        <div className={cn("mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums", mine ? "text-primary-foreground/75" : "text-muted-foreground")}>
          <span>{failed ? "Couldn't load" : playing || current > 0 ? formatDuration(current) : formatDuration(duration)}</span>
          {(playing || speed !== 1) && (
            <button
              type="button"
              onClick={cycleSpeed}
              className={cn(
                "rounded-full px-1.5 text-[10px] font-semibold leading-4",
                mine ? "bg-white/20 text-white" : "bg-foreground/10 text-foreground"
              )}
              aria-label={`Playback speed ${speed}×`}
            >
              {speed}×
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- recorder */

export type Recording = { blob: Blob; url: string; duration: number };
type RecorderState = "idle" | "starting" | "recording" | "finishing";

const RECORDING_TYPES = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];
export const MAX_RECORDING_SECONDS = 5 * 60;
const LEVEL_COUNT = 40;

/** Records from the microphone into a format Telegram plays as a voice message. */
export function useVoiceRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const session = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    audio: AudioContext;
    chunks: Blob[];
    startedAt: number;
    timer: number;
    frame: number;
    keep: boolean;
    finished: Promise<Recording | null>;
  } | null>(null);

  const cleanup = useCallback(() => {
    const current = session.current;
    if (!current) return;
    window.clearInterval(current.timer);
    cancelAnimationFrame(current.frame);
    current.stream.getTracks().forEach((track) => track.stop());
    void current.audio.close().catch(() => undefined);
  }, []);

  useEffect(() => () => {
    if (session.current) {
      session.current.keep = false;
      if (session.current.recorder.state !== "inactive") session.current.recorder.stop();
      cleanup();
    }
  }, [cleanup]);

  const start = useCallback(async () => {
    if (session.current || state !== "idle") return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("This browser can't record audio. Try Chrome, Edge, Firefox or Safari.");
    }
    const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error("This browser can't record voice messages Telegram can play.");

    setState("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      setState("idle");
      const name = (error as DOMException)?.name;
      throw new Error(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Microphone access is blocked. Allow it from the icon in the address bar, then try again."
          : name === "NotFoundError"
            ? "No microphone was found on this device."
            : "Couldn't start the microphone."
      );
    }

    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: mimeType.includes("opus") ? 32_000 : 64_000 });
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);

    const finished = new Promise<Recording | null>((resolve) => {
      recorder.onstop = async () => {
        const current = session.current;
        const duration = current ? (performance.now() - current.startedAt) / 1000 : 0;
        const keep = current?.keep ?? false;
        cleanup();
        session.current = null;
        setLevels([]);
        setElapsed(0);
        if (!keep || duration < 0.6 || !chunks.length) {
          setState("idle");
          resolve(null);
          return;
        }
        try {
          let blob = new Blob(chunks, { type: mimeType.split(";")[0] });
          let length = duration;
          // Chrome and Edge record WebM; Telegram wants Ogg for voice. Same Opus audio, new wrapper.
          if (mimeType.startsWith("audio/webm")) {
            const converted = webmOpusToOgg(new Uint8Array(await blob.arrayBuffer()));
            blob = new Blob([converted.ogg], { type: "audio/ogg" });
            length = converted.duration || duration;
          }
          resolve({ blob, url: URL.createObjectURL(blob), duration: length });
        } catch (error) {
          console.error("Could not prepare the voice message:", error);
          resolve(null);
        } finally {
          setState("idle");
        }
      };
    });

    const startedAt = performance.now();
    let lastLevel = 0;
    const tick = () => {
      const current = session.current;
      if (!current) return;
      const now = performance.now();
      if (now - lastLevel > 90) {
        lastLevel = now;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
        setLevels((previous) => [...previous.slice(-(LEVEL_COUNT - 1)), level]);
      }
      current.frame = requestAnimationFrame(tick);
    };

    session.current = {
      recorder,
      stream,
      audio,
      chunks,
      startedAt,
      keep: true,
      finished,
      frame: 0,
      timer: window.setInterval(() => setElapsed((performance.now() - startedAt) / 1000), 200),
    };
    recorder.start(250);
    session.current.frame = requestAnimationFrame(tick);
    setState("recording");
  }, [cleanup, state]);

  /** Stops and returns the recording (null if it was too short). */
  const stop = useCallback(async () => {
    const current = session.current;
    if (!current) return null;
    setState("finishing");
    current.keep = true;
    if (current.recorder.state !== "inactive") current.recorder.stop();
    return current.finished;
  }, []);

  const cancel = useCallback(() => {
    const current = session.current;
    if (!current) return;
    current.keep = false;
    if (current.recorder.state !== "inactive") current.recorder.stop();
  }, []);

  return { state, elapsed, levels, start, stop, cancel };
}

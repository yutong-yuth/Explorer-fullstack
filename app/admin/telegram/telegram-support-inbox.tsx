"use client";

import type {
  BookingStatus,
  PaymentStatus,
  TelegramSupportMessageKind,
  TelegramSupportSender,
  TelegramSupportStatus,
} from "@prisma/client";
import { differenceInCalendarDays, format, isToday, isYesterday } from "date-fns";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock3,
  ImagePlus,
  Info,
  Loader2,
  Mail,
  MessageCircle,
  Mic,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Unplug,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  replyToTelegramThread,
  retryTelegramReply,
  sendTelegramSupportMedia,
  setTelegramThreadStatus,
} from "@/lib/actions/telegram";
import { cn, formatCurrency } from "@/lib/utils";

import {
  MAX_RECORDING_SECONDS,
  PhotoLightbox,
  PhotoView,
  VoicePlayer,
  formatDuration,
  mediaPreview,
  preparePhoto,
  useVoiceRecorder,
  type PreparedPhoto,
  type Recording,
} from "./chat-media";

export type ChatMessage = {
  id: string;
  threadId: string;
  sender: TelegramSupportSender;
  kind: TelegramSupportMessageKind;
  /** Text, or a photo's caption. */
  content: string;
  /** Photos and voice notes, streamed from Telegram by /api/admin/telegram/media/[id]. */
  mediaUrl: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  createdAt: string;
  delivered: boolean;
};

export type Conversation = {
  id: string; // the customer's user id
  threadId: string; // their newest support thread: replies go here
  status: TelegramSupportStatus;
  name: string;
  email: string;
  image: string | null;
  phone: string | null;
  telegramName: string | null;
  connected: boolean;
  joinedAt: string;
  bookingCount: number;
  bookings: {
    id: string;
    reference: string;
    tour: string;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    total: number;
    startDate: string;
  }[];
  messages: ChatMessage[];
  resolvedThreadIds: string[];
  lastAt: string;
};

type Pending = {
  tempId: string;
  conversationId: string;
  kind: TelegramSupportMessageKind;
  content: string;
  createdAt: string;
  serverId?: string;
  /** Local copy of a photo or voice note shown while it uploads. */
  previewUrl?: string;
  duration?: number;
  width?: number;
  height?: number;
};
type Filter = "all" | "waiting" | "open" | "resolved";

const MAX_LENGTH = 4000;
const MAX_PHOTOS = 10;
const REFRESH_MS = 10_000;
const GROUP_GAP_MS = 5 * 60_000;

/* ------------------------------------------------------------------ helpers */

function needsReply(conversation: Conversation) {
  const last = conversation.messages[conversation.messages.length - 1];
  return conversation.status === "OPEN" && last?.sender === "CUSTOMER";
}

function listTime(iso: string) {
  const date = new Date(iso);
  if (isToday(date)) return format(date, "h:mm a");
  if (isYesterday(date)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), date) < 7) return format(date, "EEE");
  return format(date, "MMM d");
}

function dayLabel(date: Date) {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), date) < 7) return format(date, "EEEE");
  return format(date, date.getFullYear() === new Date().getFullYear() ? "MMMM d" : "MMMM d, yyyy");
}

const AVATAR_COLORS = [
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-teal-500/15 text-teal-700 dark:text-teal-300",
];

function Avatar({ name, image, size = "md" }: { name: string; image: string | null; size?: "sm" | "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const sizes = { sm: "h-8 w-8 text-[11px]", md: "h-11 w-11 text-sm", lg: "h-20 w-20 text-2xl" }[size];
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
  const color = AVATAR_COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];

  if (image && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image} alt="" onError={() => setFailed(true)} className={cn("shrink-0 rounded-full object-cover", sizes)} />
    );
  }
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold", sizes, color)}>
      {initials}
    </span>
  );
}

/* ---------------------------------------------------------------- component */

export function TelegramSupportInbox({ conversations, canReply }: { conversations: Conversation[]; canReply: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("c");
  const selected = conversations.find((conversation) => conversation.id === selectedId) ?? null;
  const openedByPush = useRef(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  // Keep the inbox fresh: new customer messages appear without reloading the page.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);

  // Fill the screen below the admin header, like a messenger app (the page itself doesn't scroll).
  const rootRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const element = rootRef.current;
      if (!element) return;
      const top = element.getBoundingClientRect().top + window.scrollY;
      const bottomGap = window.innerWidth >= 1024 ? 24 : window.innerWidth >= 640 ? 24 : 16;
      setHeight(Math.max(460, window.innerHeight - top - bottomGap));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const select = useCallback(
    (id: string | null) => {
      const url = id ? `${pathname}?c=${encodeURIComponent(id)}` : pathname;
      if (id && !selectedId) {
        window.history.pushState(null, "", url);
        openedByPush.current = true;
      } else if (!id && openedByPush.current) {
        openedByPush.current = false;
        window.history.back();
      } else {
        window.history.replaceState(null, "", url);
      }
    },
    [pathname, selectedId]
  );

  const counts = useMemo(
    () => ({
      all: conversations.length,
      waiting: conversations.filter(needsReply).length,
      open: conversations.filter((conversation) => conversation.status === "OPEN").length,
      resolved: conversations.filter((conversation) => conversation.status === "RESOLVED").length,
    }),
    [conversations]
  );

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations.filter((conversation) => {
      if (filter === "waiting" && !needsReply(conversation)) return false;
      if (filter === "open" && conversation.status !== "OPEN") return false;
      if (filter === "resolved" && conversation.status !== "RESOLVED") return false;
      if (!term) return true;
      return [conversation.name, conversation.email, conversation.telegramName ?? "", conversation.phone ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [conversations, filter, query]);

  async function send(conversation: Conversation) {
    const content = (drafts[conversation.id] ?? "").trim();
    if (!content || content.length > MAX_LENGTH) return;
    const tempId = `temp-${Date.now()}`;
    setPending((current) => [
      ...current,
      { tempId, conversationId: conversation.id, kind: "TEXT", content, createdAt: new Date().toISOString() },
    ]);
    setDrafts((current) => ({ ...current, [conversation.id]: "" }));

    const result = await replyToTelegramThread(conversation.threadId, content);
    if (!result.success) {
      setPending((current) => current.filter((item) => item.tempId !== tempId));
      setDrafts((current) => ({ ...current, [conversation.id]: current[conversation.id] || content }));
      toast.error(result.error ?? "Could not send this reply.");
      return;
    }
    const serverId = "messageId" in result ? result.messageId : undefined;
    setPending((current) => current.map((item) => (item.tempId === tempId ? { ...item, serverId } : item)));
    if (!("telegramDelivered" in result && result.telegramDelivered)) {
      toast.error("Saved, but Telegram didn't deliver it. Tap Retry under the message.");
    }
    router.refresh();
  }

  /** Sends one photo or voice note; shows it straight away with a "sending" clock. */
  async function sendMedia(
    conversation: Conversation,
    item: { kind: "PHOTO"; photo: PreparedPhoto; caption: string } | { kind: "VOICE"; recording: Recording }
  ) {
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const previewUrl = item.kind === "PHOTO" ? item.photo.url : item.recording.url;
    setPending((current) => [
      ...current,
      item.kind === "PHOTO"
        ? { tempId, conversationId: conversation.id, kind: "PHOTO", content: item.caption, createdAt: new Date().toISOString(), previewUrl, width: item.photo.width, height: item.photo.height }
        : { tempId, conversationId: conversation.id, kind: "VOICE", content: "", createdAt: new Date().toISOString(), previewUrl, duration: item.recording.duration },
    ]);

    const form = new FormData();
    form.set("threadId", conversation.threadId);
    form.set("kind", item.kind);
    if (item.kind === "PHOTO") {
      form.set("file", item.photo.blob, "photo.jpg");
      if (item.caption) form.set("caption", item.caption);
    } else {
      form.set("file", item.recording.blob, item.recording.blob.type === "audio/ogg" ? "voice.ogg" : "voice.m4a");
      form.set("duration", String(item.recording.duration));
    }

    const result = await sendTelegramSupportMedia(form).catch(() => ({
      success: false as const,
      error: "Couldn't reach the server. Check your connection and try again.",
    }));
    if (!result.success) {
      setPending((current) => current.filter((entry) => entry.tempId !== tempId));
      URL.revokeObjectURL(previewUrl);
      toast.error(result.error ?? `Could not send this ${item.kind === "PHOTO" ? "photo" : "voice message"}.`);
      return false;
    }
    const serverId = "messageId" in result ? result.messageId : undefined;
    setPending((current) => current.map((entry) => (entry.tempId === tempId ? { ...entry, serverId } : entry)));
    router.refresh();
    return true;
  }

  async function sendPhotos(conversation: Conversation, photos: PreparedPhoto[], caption: string) {
    // One after another, in order; the caption goes with the first photo.
    for (const [index, photo] of photos.entries()) {
      const ok = await sendMedia(conversation, { kind: "PHOTO", photo, caption: index === 0 ? caption : "" });
      if (!ok) {
        photos.slice(index + 1).forEach((rest) => URL.revokeObjectURL(rest.url));
        break;
      }
    }
  }

  async function retry(messageId: string) {
    setBusy(messageId);
    const result = await retryTelegramReply(messageId);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Could not deliver this reply.");
      return;
    }
    toast.success("Delivered to Telegram.");
    router.refresh();
  }

  async function toggleStatus(conversation: Conversation) {
    const status = conversation.status === "OPEN" ? "RESOLVED" : "OPEN";
    setBusy(`status-${conversation.id}`);
    const result = await setTelegramThreadStatus(conversation.threadId, status);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Could not update this conversation.");
      return;
    }
    toast.success(status === "RESOLVED" ? "Marked as resolved." : "Conversation reopened.");
    router.refresh();
  }

  // Sent messages stay as "sending" bubbles until the refreshed list contains them.
  const serverIds = useMemo(
    () => new Set(conversations.flatMap((conversation) => conversation.messages.map((message) => message.id))),
    [conversations]
  );
  const selectedPending = selected
    ? pending.filter((item) => item.conversationId === selected.id && !(item.serverId && serverIds.has(item.serverId)))
    : [];

  // Once the real message has arrived, drop its local copy (and free the photo / audio it held).
  useEffect(() => {
    setPending((current) => {
      const arrived = current.filter((item) => item.serverId && serverIds.has(item.serverId));
      if (!arrived.length) return current;
      window.setTimeout(() => arrived.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl)), 5_000);
      return current.filter((item) => !arrived.includes(item));
    });
  }, [serverIds]);

  return (
    <div
      ref={rootRef}
      style={height ? { height } : undefined}
      className="flex h-[calc(100dvh-11rem)] min-h-[460px] overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      {/* ---------------------------------------------------- conversation list */}
      <aside
        className={cn(
          "min-w-0 flex-col border-border md:flex md:w-[300px] md:shrink-0 md:border-r lg:w-[340px]",
          selected ? "hidden" : "flex w-full"
        )}
      >
        <div className="border-b border-border px-4 pb-3 pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="font-display text-2xl">Telegram support</h1>
            {counts.waiting > 0 && (
              <span className="shrink-0 text-xs font-medium text-primary">{counts.waiting} waiting</span>
            )}
          </div>
          <label className="relative mt-3 block">
            <span className="sr-only">Search conversations</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, email, Telegram…"
              className="h-10 w-full rounded-full border border-transparent bg-secondary/70 pl-9 pr-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/15"
            />
          </label>
          <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="tablist" aria-label="Filter conversations">
            {(
              [
                ["all", "All"],
                ["waiting", "Waiting"],
                ["open", "Open"],
                ["resolved", "Resolved"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition",
                  filter === key
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {label}
                <span className={cn("tabular-nums", filter === key ? "text-primary-foreground/75" : "text-muted-foreground/70")}>
                  {counts[key]}
                </span>
              </button>
            ))}
          </div>
        </div>

        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {visible.map((conversation) => {
            const last = conversation.messages[conversation.messages.length - 1];
            const waiting = needsReply(conversation);
            const active = conversation.id === selected?.id;
            return (
              <li key={conversation.id}>
                <button
                  type="button"
                  onClick={() => select(conversation.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition",
                    active ? "bg-primary/10" : "hover:bg-secondary/70"
                  )}
                >
                  <Avatar name={conversation.name} image={conversation.image} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn("truncate text-sm", waiting ? "font-semibold" : "font-medium")}>
                        {conversation.name}
                      </span>
                      <span className={cn("shrink-0 text-[11px]", waiting ? "font-semibold text-primary" : "text-muted-foreground")}>
                        {listTime(last?.createdAt ?? conversation.lastAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={cn("truncate text-[13px]", waiting ? "text-foreground" : "text-muted-foreground")}>
                        {last ? (
                          <>
                            {last.sender === "ADMIN" && <span className="text-muted-foreground">You: </span>}
                            {mediaPreview(last)}
                          </>
                        ) : (
                          "No messages yet"
                        )}
                      </span>
                      {waiting ? (
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Waiting for a reply" />
                      ) : conversation.status === "RESOLVED" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Resolved" />
                      ) : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}

          {visible.length === 0 && (
            <li className="px-6 py-16 text-center">
              <MessageCircle className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm text-muted-foreground">
                {conversations.length === 0
                  ? "No messages yet. When customers write to your Telegram bot, their chats appear here."
                  : "No conversations match."}
              </p>
            </li>
          )}
        </ul>
      </aside>

      {/* ---------------------------------------------------------- chat pane */}
      {selected ? (
        <ChatPane
          key={selected.id}
          conversation={selected}
          pending={selectedPending}
          draft={drafts[selected.id] ?? ""}
          onDraft={(value) => setDrafts((current) => ({ ...current, [selected.id]: value }))}
          onSend={() => send(selected)}
          onSendPhotos={(photos, caption) => sendPhotos(selected, photos, caption)}
          onSendVoice={(recording) => void sendMedia(selected, { kind: "VOICE", recording })}
          onRetry={retry}
          onToggleStatus={() => toggleStatus(selected)}
          onBack={() => select(null)}
          onInfo={() => setInfoOpen(true)}
          busy={busy}
          canReply={canReply}
        />
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center gap-3 bg-secondary/30 p-8 text-center md:flex">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <MessageCircle className="h-7 w-7 text-primary" />
          </span>
          <p className="font-medium">Select a conversation</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            Pick a customer on the left to read their messages and reply on Telegram.
          </p>
        </div>
      )}

      {/* ------------------------------------------------------ customer details */}
      {selected && (
        <aside className="hidden w-[280px] shrink-0 overflow-y-auto border-l border-border xl:block">
          <CustomerDetails conversation={selected} />
        </aside>
      )}

      <Dialog open={infoOpen && Boolean(selected)} onOpenChange={setInfoOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto p-0 sm:max-w-sm">
          <DialogHeader className="sr-only">
            <DialogTitle>Customer details</DialogTitle>
          </DialogHeader>
          {selected && <CustomerDetails conversation={selected} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------------------------------------------------------- chat pane */

function ChatPane({
  conversation,
  pending,
  draft,
  onDraft,
  onSend,
  onSendPhotos,
  onSendVoice,
  onRetry,
  onToggleStatus,
  onBack,
  onInfo,
  busy,
  canReply,
}: {
  conversation: Conversation;
  pending: Pending[];
  draft: string;
  onDraft: (value: string) => void;
  onSend: () => void;
  onSendPhotos: (photos: PreparedPhoto[], caption: string) => void;
  onSendVoice: (recording: Recording) => void;
  onRetry: (messageId: string) => void;
  onToggleStatus: () => void;
  onBack: () => void;
  onInfo: () => void;
  busy: string | null;
  canReply: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const atBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const resolved = new Set(conversation.resolvedThreadIds);
  const itemCount = conversation.messages.length + pending.length;
  const lastSender = pending.length ? "ADMIN" : conversation.messages[conversation.messages.length - 1]?.sender;

  // Open at the newest message.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  // New message: follow it if we're at the bottom (or we sent it), otherwise offer a jump button.
  const previousCount = useRef(itemCount);
  useEffect(() => {
    if (itemCount <= previousCount.current) {
      previousCount.current = itemCount;
      return;
    }
    previousCount.current = itemCount;
    const element = scrollRef.current;
    if (!element) return;
    if (atBottom.current || lastSender === "ADMIN") {
      element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    } else {
      setShowJump(true);
    }
  }, [itemCount, lastSender]);

  // Grow the reply box with its text, up to about six lines.
  useLayoutEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [draft]);

  function onScroll() {
    const element = scrollRef.current;
    if (!element) return;
    atBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
    if (atBottom.current) setShowJump(false);
    else if (!showJump && element.scrollHeight - element.scrollTop - element.clientHeight > 400) setShowJump(true);
  }

  function jumpToBottom() {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    setShowJump(false);
  }

  /* ---- photos: pick, paste or drop, then preview with a caption before sending */
  const fileRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [caption, setCaption] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const dragDepth = useRef(0);

  async function addPhotos(files: Iterable<File>) {
    const images = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!images.length) {
      toast.error("Only photos can be sent here (JPG, PNG or WebP).");
      return;
    }
    const room = MAX_PHOTOS - photos.length;
    if (images.length > room) toast.info(`Up to ${MAX_PHOTOS} photos at a time.`);
    setPreparing(true);
    const prepared: PreparedPhoto[] = [];
    for (const file of images.slice(0, Math.max(0, room))) {
      try {
        prepared.push(await preparePhoto(file));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Couldn't open that photo.");
      }
    }
    setPreparing(false);
    if (!prepared.length) return;
    // Like Telegram: what you were typing becomes the caption.
    if (!photos.length && draft.trim() && !caption) {
      setCaption(draft.trim().slice(0, 1000));
      onDraft("");
    }
    setPhotos((current) => [...current, ...prepared]);
  }

  function removePhoto(index: number) {
    setPhotos((current) => {
      URL.revokeObjectURL(current[index].url);
      return current.filter((_, i) => i !== index);
    });
  }

  function discardPhotos() {
    photos.forEach((photo) => URL.revokeObjectURL(photo.url));
    setPhotos([]);
    setCaption("");
  }

  function confirmPhotos() {
    if (!photos.length) return;
    onSendPhotos(photos, caption.trim());
    setPhotos([]);
    setCaption("");
  }

  /* ---- voice: tap the mic, talk, tap send (or the bin / Esc to throw it away) */
  const recorder = useVoiceRecorder();
  const recording = recorder.state !== "idle";

  async function startRecording() {
    try {
      await recorder.start();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't start recording.");
    }
  }

  const sendRecording = useCallback(async () => {
    const result = await recorder.stop();
    if (!result) {
      toast.info("Too short to send. Keep recording for at least a second.");
      return;
    }
    onSendVoice(result);
  }, [recorder, onSendVoice]);

  useEffect(() => {
    if (recorder.state === "recording" && recorder.elapsed >= MAX_RECORDING_SECONDS) {
      toast.info("Voice messages can be up to 5 minutes, so it was sent.");
      void sendRecording();
    }
  }, [recorder.state, recorder.elapsed, sendRecording]);

  useEffect(() => {
    if (recorder.state !== "recording") return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && recorder.cancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recorder]);

  const items: ({ kind: "message"; message: ChatMessage } | { kind: "pending"; item: Pending })[] = [
    ...conversation.messages.map((message) => ({ kind: "message" as const, message })),
    ...pending.map((item) => ({ kind: "pending" as const, item })),
  ];

  const canType = canReply && conversation.connected;
  const tooLong = draft.length > MAX_LENGTH;

  return (
    <section
      className="relative flex min-w-0 flex-1 flex-col"
      aria-label={`Chat with ${conversation.name}`}
      onDragEnter={(event) => {
        if (!canType || !event.dataTransfer.types.includes("Files")) return;
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (canType && event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragging(false);
      }}
      onDrop={(event) => {
        if (!canType) return;
        event.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        if (event.dataTransfer.files.length) void addPhotos(event.dataTransfer.files);
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary bg-card/90 text-center backdrop-blur-sm">
          <ImagePlus className="h-8 w-8 text-primary" />
          <p className="font-medium">Drop photos to send</p>
          <p className="text-xs text-muted-foreground">to {conversation.name} on Telegram</p>
        </div>
      )}
      {/* header */}
      <header className="flex items-center gap-2 border-b border-border px-2 py-2 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground md:hidden"
          aria-label="Back to conversations"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button type="button" onClick={onInfo} className="flex min-w-0 flex-1 items-center gap-3 text-left xl:pointer-events-none">
          <Avatar name={conversation.name} image={conversation.image} size="sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{conversation.name}</span>
            <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              {conversation.connected ? (
                <>
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                  {conversation.telegramName ? `Telegram · ${conversation.telegramName}` : "Connected on Telegram"}
                </>
              ) : (
                <>
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden="true" />
                  Telegram disconnected
                </>
              )}
            </span>
          </span>
        </button>
        {canReply && (
          <button
            type="button"
            onClick={onToggleStatus}
            disabled={busy === `status-${conversation.id}`}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition disabled:opacity-50",
              conversation.status === "OPEN"
                ? "border-emerald-600/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {busy === `status-${conversation.id}` ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : conversation.status === "OPEN" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            <span className="hidden min-[400px]:inline">{conversation.status === "OPEN" ? "Resolve" : "Reopen"}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onInfo}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground xl:hidden"
          aria-label="Customer details"
        >
          <Info className="h-5 w-5" />
        </button>
      </header>

      {/* messages */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="h-full overflow-y-auto overscroll-contain bg-[hsl(40_30%_96%)] px-3 py-4 dark:bg-[hsl(200_12%_8%)] sm:px-6"
          style={{
            backgroundImage: "radial-gradient(hsl(var(--foreground) / 0.07) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        >
          <div className="mx-auto flex max-w-3xl flex-col">
            {items.map((entry, index) => {
              const previous = items[index - 1];
              const next = items[index + 1];
              const time = (e: typeof entry) => (e.kind === "message" ? e.message.createdAt : e.item.createdAt);
              const sender = (e: typeof entry) => (e.kind === "message" ? e.message.sender : "ADMIN");
              const date = new Date(time(entry));
              const newDay = !previous || new Date(time(previous)).toDateString() !== date.toDateString();
              const joinsPrevious =
                !!previous && !newDay && sender(previous) === sender(entry) && +date - +new Date(time(previous)) < GROUP_GAP_MS;
              const nextDate = next ? new Date(time(next)) : null;
              const endsGroup =
                !next ||
                sender(next) !== sender(entry) ||
                !nextDate ||
                nextDate.toDateString() !== date.toDateString() ||
                +nextDate - +date >= GROUP_GAP_MS;
              const threadEnds =
                entry.kind === "message" &&
                resolved.has(entry.message.threadId) &&
                (!next || next.kind !== "message" || next.message.threadId !== entry.message.threadId);

              return (
                <Fragment key={entry.kind === "message" ? entry.message.id : entry.item.tempId}>
                  {newDay && (
                    <div className="sticky top-0 z-10 my-3 flex justify-center first:mt-0">
                      <span className="rounded-full bg-card/90 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm ring-1 ring-border backdrop-blur">
                        {dayLabel(date)}
                      </span>
                    </div>
                  )}
                  <Bubble
                    id={entry.kind === "message" ? entry.message.id : entry.item.tempId}
                    sender={sender(entry)}
                    kind={entry.kind === "message" ? entry.message.kind : entry.item.kind}
                    content={entry.kind === "message" ? entry.message.content : entry.item.content}
                    mediaUrl={entry.kind === "message" ? entry.message.mediaUrl : (entry.item.previewUrl ?? null)}
                    duration={entry.kind === "message" ? entry.message.duration : (entry.item.duration ?? null)}
                    width={entry.kind === "message" ? entry.message.width : (entry.item.width ?? null)}
                    height={entry.kind === "message" ? entry.message.height : (entry.item.height ?? null)}
                    onOpenPhoto={setLightbox}
                    time={date}
                    state={
                      entry.kind === "pending"
                        ? "sending"
                        : entry.message.sender === "ADMIN"
                          ? entry.message.delivered
                            ? "delivered"
                            : "failed"
                          : null
                    }
                    joinsPrevious={joinsPrevious}
                    endsGroup={endsGroup}
                    customer={conversation}
                    retrying={entry.kind === "message" && busy === entry.message.id}
                    onRetry={entry.kind === "message" && canReply ? () => onRetry(entry.message.id) : undefined}
                  />
                  {threadEnds && (
                    <div className="my-4 flex justify-center">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Marked as resolved
                      </span>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </div>

        {showJump && (
          <button
            type="button"
            onClick={jumpToBottom}
            className="absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-lg ring-1 ring-border transition hover:bg-secondary"
            aria-label="Jump to newest message"
          >
            <ArrowDown className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* composer */}
      <div className="border-t border-border bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4">
        {!canReply ? (
          <p className="py-2 text-center text-sm text-muted-foreground">Your role can read these chats but not reply.</p>
        ) : !conversation.connected ? (
          <p className="flex items-center justify-center gap-2 py-2 text-center text-sm text-muted-foreground">
            <Unplug className="h-4 w-4 shrink-0" />
            This customer disconnected Telegram, so replies can&apos;t reach them.
          </p>
        ) : (
          <>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (recording) void sendRecording();
                else onSend();
              }}
              className="mx-auto flex max-w-3xl items-end gap-2"
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic"
                multiple
                hidden
                onChange={(event) => {
                  if (event.target.files?.length) void addPhotos(event.target.files);
                  event.target.value = "";
                }}
              />
              {recording ? (
                <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-3xl bg-secondary/60 pl-1 pr-4" role="status" aria-live="polite">
                  <button
                    type="button"
                    onClick={recorder.cancel}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                    aria-label="Delete recording"
                  >
                    <Trash2 className="h-[18px] w-[18px]" />
                  </button>
                  <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:hidden" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">
                    <span className="sr-only">Recording </span>
                    {formatDuration(recorder.elapsed)}
                  </span>
                  <span className="flex h-6 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden" aria-hidden="true">
                    {recorder.levels.map((level, i) => (
                      <span
                        key={i}
                        className="w-[3px] shrink-0 rounded-full bg-primary/70"
                        style={{ height: `${Math.max(12, Math.round(level * 100))}%` }}
                      />
                    ))}
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={!canType || preparing}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-50"
                    aria-label="Send a photo"
                    title="Send a photo (or paste / drop one)"
                  >
                    {preparing ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                  </button>
              <label htmlFor={`reply-${conversation.id}`} className="sr-only">
                Message {conversation.name}
              </label>
              <textarea
                id={`reply-${conversation.id}`}
                ref={inputRef}
                rows={1}
                value={draft}
                disabled={!canType}
                onChange={(event) => onDraft(event.target.value)}
                onPaste={(event) => {
                  const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
                  if (files.length) {
                    event.preventDefault();
                    void addPhotos(files);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    onSend();
                  }
                }}
                placeholder="Write a message…"
                className={cn(
                  "max-h-40 min-h-[44px] flex-1 resize-none rounded-3xl border bg-secondary/50 px-4 py-[11px] text-sm leading-[22px] outline-none transition placeholder:text-muted-foreground focus:bg-card focus:ring-4",
                  tooLong
                    ? "border-destructive focus:ring-destructive/15"
                    : "border-transparent focus:border-primary focus:ring-primary/15"
                )}
              />
                </>
              )}
              {recording || draft.trim() ? (
                <button
                  type="submit"
                  disabled={recording ? recorder.state !== "recording" : tooLong}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
                  aria-label={recording ? "Send voice message" : "Send message"}
                >
                  {recorder.state === "starting" || recorder.state === "finishing" ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin" />
                  ) : (
                    <Send className="h-[18px] w-[18px] translate-x-[-1px]" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startRecording}
                  disabled={!canType}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
                  aria-label="Record a voice message"
                  title="Record a voice message"
                >
                  <Mic className="h-5 w-5" />
                </button>
              )}
            </form>
            <div className="mx-auto mt-1.5 flex max-w-3xl justify-between gap-3 px-2 text-[11px] text-muted-foreground">
              <span className="hidden sm:inline">
                {recording
                  ? "Recording… tap send when you're done · Esc to delete"
                  : conversation.status === "RESOLVED"
                    ? "Replying reopens this conversation."
                    : "Enter to send · Shift + Enter for a new line · paste or drop photos"}
              </span>
              <span className="sm:hidden">{conversation.status === "RESOLVED" ? "Replying reopens this conversation." : ""}</span>
              {draft.length > MAX_LENGTH - 500 && (
                <span className={cn("tabular-nums", tooLong && "font-medium text-destructive")}>
                  {draft.length}/{MAX_LENGTH}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />

      {/* photo preview before sending */}
      <Dialog open={photos.length > 0} onOpenChange={(open) => !open && discardPhotos()}>
        <DialogContent className="overflow-hidden p-0 sm:max-w-md">
          <DialogHeader className="mb-0 px-5 pt-5">
            <DialogTitle className="text-lg">
              {photos.length === 1 ? "Send photo" : `Send ${photos.length} photos`}
            </DialogTitle>
            <p className="text-xs text-muted-foreground">to {conversation.name} on Telegram</p>
          </DialogHeader>
          <div className="px-5 pt-4">
            {photos.length === 1 ? (
              <div className="relative flex max-h-[50vh] justify-center overflow-hidden rounded-xl bg-secondary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photos[0].url} alt="" className="max-h-[50vh] w-auto object-contain" />
              </div>
            ) : (
              <ul className="grid max-h-[50vh] grid-cols-3 gap-1.5 overflow-y-auto">
                {photos.map((photo, index) => (
                  <li key={photo.url} className="group relative aspect-square overflow-hidden rounded-lg bg-secondary">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(index)}
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75"
                      aria-label={`Remove photo ${index + 1}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={preparing}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
              >
                {preparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Add more
              </button>
            )}
          </div>
          <form
            className="flex items-end gap-2 border-t border-border p-4"
            onSubmit={(event) => {
              event.preventDefault();
              confirmPhotos();
            }}
          >
            <label htmlFor={`caption-${conversation.id}`} className="sr-only">
              Caption
            </label>
            <textarea
              id={`caption-${conversation.id}`}
              rows={1}
              autoFocus
              value={caption}
              maxLength={1000}
              onChange={(event) => setCaption(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  confirmPhotos();
                }
              }}
              placeholder="Add a caption…"
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-3xl border border-transparent bg-secondary/60 px-4 py-[11px] text-sm leading-[22px] outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/15"
            />
            <button
              type="submit"
              disabled={preparing}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-50"
              aria-label={photos.length === 1 ? "Send photo" : `Send ${photos.length} photos`}
            >
              <Send className="h-[18px] w-[18px] translate-x-[-1px]" />
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/* -------------------------------------------------------------- one bubble */

function Bubble({
  id,
  sender,
  kind,
  content,
  mediaUrl,
  duration,
  width,
  height,
  onOpenPhoto,
  time,
  state,
  joinsPrevious,
  endsGroup,
  customer,
  retrying,
  onRetry,
}: {
  id: string;
  sender: TelegramSupportSender;
  kind: TelegramSupportMessageKind;
  content: string;
  mediaUrl: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  onOpenPhoto: (src: string) => void;
  time: Date;
  state: "sending" | "delivered" | "failed" | null;
  joinsPrevious: boolean;
  endsGroup: boolean;
  customer: Conversation;
  retrying: boolean;
  onRetry?: () => void;
}) {
  const mine = sender === "ADMIN";
  const stamp = format(time, "h:mm a");

  return (
    <div className={cn("flex items-end gap-2", mine ? "justify-end" : "justify-start", joinsPrevious ? "mt-0.5" : "mt-3")}>
      {!mine && (
        <span className="hidden w-8 shrink-0 sm:block">
          {endsGroup && <Avatar name={customer.name} image={customer.image} size="sm" />}
        </span>
      )}
      <div className={cn("flex max-w-[85%] flex-col sm:max-w-[70%]", mine ? "items-end" : "items-start")}>
        <div
          className={cn(
            "relative rounded-2xl text-[14px] leading-[1.45] shadow-sm",
            kind === "PHOTO" ? "p-1" : kind === "VOICE" ? "px-2.5 pb-2 pt-2" : "px-3 py-1.5",
            mine
              ? "bg-primary text-primary-foreground"
              : "bg-card text-foreground ring-1 ring-border/70",
            endsGroup && (mine ? "rounded-br-md" : "rounded-bl-md"),
            state === "failed" && "ring-2 ring-destructive/60"
          )}
          title={format(time, "EEEE, MMMM d, yyyy 'at' h:mm a")}
        >
          {kind === "PHOTO" && mediaUrl && (
            <PhotoView
              src={mediaUrl}
              width={width}
              height={height}
              rounded={cn("rounded-xl", endsGroup && !content && (mine ? "rounded-br-sm" : "rounded-bl-sm"))}
              onOpen={state === "sending" ? undefined : () => onOpenPhoto(mediaUrl)}
            >
              {state === "sending" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                  <Loader2 className="h-7 w-7 animate-spin text-white" aria-label="Sending" />
                </span>
              )}
              {!content && (
                <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-black/45 px-1.5 py-0.5 text-[11px] leading-none text-white backdrop-blur-sm">
                  <time dateTime={time.toISOString()}>{stamp}</time>
                  {state === "delivered" && <CheckCheck className="h-3.5 w-3.5" aria-label="Delivered" />}
                  {state === "sending" && <Clock3 className="h-3.5 w-3.5" aria-label="Sending" />}
                </span>
              )}
            </PhotoView>
          )}
          {kind === "VOICE" && mediaUrl && (
            <VoicePlayer id={id} src={mediaUrl} duration={duration} mine={mine} disabled={false} />
          )}
          {(kind === "TEXT" || content) && (
            <p
              className={cn(
                "whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
                kind === "PHOTO" && "px-2 pb-1 pt-1.5"
              )}
              style={kind === "PHOTO" ? { maxWidth: 300 } : undefined}
            >
              {content}
              {/* Leaves room on the last line for the time, which sits in the bottom-right corner. */}
              <span aria-hidden="true" className={cn("inline-block", mine ? "w-[4.75rem]" : "w-[3.75rem]")} />
            </p>
          )}
          {(kind !== "PHOTO" || content) && (
            <span
              className={cn(
                "absolute flex items-center gap-1 text-[11px] leading-none",
                kind === "VOICE" ? "bottom-2 right-2.5" : "bottom-1 right-2.5",
                mine ? "text-primary-foreground/70" : "text-muted-foreground"
              )}
            >
              <time dateTime={time.toISOString()}>{stamp}</time>
              {state === "sending" && <Clock3 className="h-3.5 w-3.5" aria-label="Sending" />}
              {state === "delivered" && <CheckCheck className="h-3.5 w-3.5" aria-label="Delivered" />}
              {state === "failed" && <AlertCircle className="h-3.5 w-3.5 text-red-300" aria-label="Not delivered" />}
            </span>
          )}
        </div>
        {state === "failed" && (
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-destructive">
            Not delivered to Telegram
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                disabled={retrying}
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold underline-offset-2 hover:underline disabled:opacity-50"
              >
                {retrying ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
                Retry
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

/* --------------------------------------------------------- customer panel */

const BOOKING_BADGE: Record<BookingStatus, "default" | "success" | "warning" | "destructive" | "outline"> = {
  PENDING: "warning",
  CONFIRMED: "success",
  CANCELLED: "destructive",
  COMPLETED: "outline",
};

function CustomerDetails({ conversation }: { conversation: Conversation }) {
  return (
    <div className="p-5">
      <div className="flex flex-col items-center text-center">
        <Avatar name={conversation.name} image={conversation.image} size="lg" />
        <p className="mt-3 font-semibold">{conversation.name}</p>
        <p className="text-xs text-muted-foreground">Customer since {format(new Date(conversation.joinedAt), "MMM yyyy")}</p>
        <Badge variant={conversation.status === "OPEN" ? "warning" : "success"} className="mt-3">
          {conversation.status === "OPEN" ? "Open" : "Resolved"}
        </Badge>
      </div>

      <dl className="mt-6 space-y-3 text-sm">
        <DetailRow icon={Mail} label="Email">
          <a href={`mailto:${conversation.email}`} className="break-all hover:text-primary hover:underline">
            {conversation.email}
          </a>
        </DetailRow>
        <DetailRow icon={Phone} label="Phone">
          {conversation.phone ? (
            <a href={`tel:${conversation.phone}`} className="hover:text-primary hover:underline">
              {conversation.phone}
            </a>
          ) : (
            <span className="text-muted-foreground">Not added</span>
          )}
        </DetailRow>
        <DetailRow icon={Send} label="Telegram">
          {conversation.connected ? (
            <span className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              {conversation.telegramName ?? "Connected"}
            </span>
          ) : (
            <span className="text-muted-foreground">Disconnected</span>
          )}
        </DetailRow>
      </dl>

      <div className="mt-6 border-t border-border pt-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Bookings · {conversation.bookingCount}
        </p>
        {conversation.bookings.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No bookings yet.</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {conversation.bookings.map((booking) => (
              <li key={booking.id} className="rounded-xl border border-border p-3">
                <p className="line-clamp-2 text-sm font-medium leading-snug">{booking.tour}</p>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">{booking.reference}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Badge variant={BOOKING_BADGE[booking.status]} className="px-2 py-0.5 text-[11px]">
                    {booking.status.charAt(0) + booking.status.slice(1).toLowerCase()}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(booking.startDate), "MMM d, yyyy")} · {formatCurrency(booking.total)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function DetailRow({ icon: Icon, label, children }: { icon: typeof Mail; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
        <dd className="mt-0.5">{children}</dd>
      </div>
    </div>
  );
}

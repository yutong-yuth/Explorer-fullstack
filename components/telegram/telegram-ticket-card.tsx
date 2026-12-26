"use client";

import { CheckCircle2, Loader2, RefreshCw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { TelegramConnectDialog } from "@/components/telegram/telegram-connect-dialog";
import { TelegramPendingNotice } from "@/components/telegram/telegram-pending-notice";
import { Button } from "@/components/ui/button";
import { resendTicketToTelegram } from "@/lib/actions/telegram";
import { useLanguage } from "@/lib/language";
import type { TelegramPending } from "@/lib/telegram-connect";
import type { TelegramTicketState } from "@/lib/telegram-ticket-state";
import { cn } from "@/lib/utils";

export function TelegramTicketCard({
  bookingId,
  state,
  sentAt,
  paid,
  connectedAs,
  pending = null,
  className,
}: {
  bookingId: string;
  state: TelegramTicketState;
  sentAt?: string | null;
  paid: boolean;
  /** "@username" or name of the connected Telegram, if known. */
  connectedAs?: string | null;
  /** A phone/username request still waiting for the other person to press Start. */
  pending?: TelegramPending | null;
  className?: string;
}) {
  const router = useRouter();
  const { t, locale } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sentLabel, setSentLabel] = useState<string | null>(null);

  // While a paid ticket is being sent in the background, refresh a few times to show "sent".
  useEffect(() => {
    if (state !== "sending") return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      router.refresh();
      if (tries >= 3) window.clearInterval(timer);
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [state, router]);

  useEffect(() => {
    if (!sentAt) return;
    setSentLabel(
      new Date(sentAt).toLocaleString(locale === "km" ? "km-KH" : "en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    );
  }, [sentAt, locale]);

  async function sendAgain() {
    setBusy(true);
    const result = await resendTicketToTelegram(bookingId);
    setBusy(false);
    if (!result.success) {
      toast.error(result.error ? t(result.error) : t("Could not send the ticket."));
      return;
    }
    toast.success(t("Ticket sent to your Telegram."));
    router.refresh();
  }

  const done = state === "sent" || state === "waiting";
  const to = connectedAs ? ` · ${connectedAs}` : "";

  return (
    <section
      className={cn(
        "rounded-2xl border p-5 text-left",
        done ? "border-emerald-500/30 bg-emerald-500/5" : "border-[#229ED9]/30 bg-[#229ED9]/5",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white",
            done ? "bg-emerald-600" : "bg-[#229ED9]"
          )}
        >
          {done ? <CheckCircle2 className="h-5 w-5" /> : <Send className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-medium">
            {state === "connect" && t("Get your ticket on Telegram")}
            {state === "waiting" && t("Telegram connected") + to}
            {state === "sending" && t("Sending your ticket to Telegram…")}
            {state === "sent" && t("Ticket sent to your Telegram") + to}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {state === "connect" &&
              (paid
                ? t("Connect Telegram and we'll send your ticket there right away.")
                : t("Connect once, and your ticket arrives in Telegram automatically as soon as you pay."))}
            {state === "waiting" && t("Your ticket will arrive in Telegram automatically as soon as you pay.")}
            {state === "sending" && t("It usually arrives within a few seconds.")}
            {state === "sent" && (sentLabel ? `${t("Delivered")} ${sentLabel}. ` : "") + t("Open Telegram to see it.")}
          </p>

          {state === "connect" && pending && (
            <TelegramPendingNotice
              pending={pending}
              className="mt-3"
              onConnected={() => toast.success(paid ? t("Telegram connected. Your ticket is on its way.") : t("Telegram connected."))}
            />
          )}
          {state === "connect" && (
            <Button
              className="mt-3 bg-[#229ED9] text-white hover:bg-[#1c8dc2]"
              size="sm"
              onClick={() => setDialogOpen(true)}
            >
              <Send className="h-4 w-4" />
              {t("Connect Telegram")}
            </Button>
          )}
          {(state === "sent" || state === "sending") && (
            <Button className="mt-3" variant="outline" size="sm" onClick={sendAgain} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {state === "sent" ? t("Send again") : t("Send now")}
            </Button>
          )}
        </div>
      </div>

      <TelegramConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConnected={() => toast.success(paid ? t("Telegram connected. Your ticket is on its way.") : t("Telegram connected."))}
      />
    </section>
  );
}

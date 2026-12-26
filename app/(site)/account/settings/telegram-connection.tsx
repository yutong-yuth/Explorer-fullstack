"use client";

import { CheckCircle2, FileText, Loader2, MessageCircle, Send, Ticket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { TelegramConnectDialog } from "@/components/telegram/telegram-connect-dialog";
import { TelegramPendingNotice } from "@/components/telegram/telegram-pending-notice";
import { Button } from "@/components/ui/button";
import { disconnectTelegram } from "@/lib/actions/telegram";
import { useLanguage } from "@/lib/language";
import type { TelegramPending } from "@/lib/telegram-connect";

export function TelegramConnection({
  connected,
  displayName,
  available,
  pending = null,
}: {
  connected: boolean;
  displayName: string | null;
  available: boolean;
  pending?: TelegramPending | null;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function disconnect() {
    setLoading(true);
    const result = await disconnectTelegram();
    setLoading(false);
    if (!result.success) {
      toast.error(t("Could not disconnect Telegram."));
      return;
    }
    toast.success(t("Telegram disconnected."));
    router.refresh();
  }

  const perks = [
    { icon: Ticket, text: t("Your ticket the moment a booking is confirmed") },
    { icon: FileText, text: t("Invoice and payment receipt") },
    { icon: MessageCircle, text: t("Chat with our support team") },
  ];

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="relative overflow-hidden px-6 py-5 text-white" style={{ background: "linear-gradient(135deg, #229ED9, #1a7fb0)" }}>
        <div className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Send className="h-5 w-5 -translate-x-px translate-y-px" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-xl">Telegram</h2>
            <p className="text-sm text-white/85">
              {connected ? t("Connected") : pending ? t("Waiting for them to press Start") : t("Tickets and invoices, straight to your chat")}
            </p>
          </div>
          {connected && (
            <span className="ml-auto flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold backdrop-blur">
              <CheckCircle2 className="h-3.5 w-3.5" /> {t("On")}
            </span>
          )}
        </div>
      </div>

      <div className="p-6">
        {connected ? (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-sm font-bold text-white">
                {(displayName ?? "T").replace(/^@/, "").charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium">{displayName ?? t("Your Telegram account")}</p>
                <p className="text-xs text-muted-foreground">{t("Tickets and invoices are sent here automatically.")}</p>
              </div>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {perks.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> {text}
                </li>
              ))}
            </ul>
            <Button className="mt-5" variant="outline" onClick={disconnect} disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Disconnect Telegram")}
            </Button>
          </>
        ) : (
          <>
            {pending && (
              <TelegramPendingNotice
                pending={pending}
                className="mb-5"
                onConnected={() => toast.success(t("Telegram connected."))}
              />
            )}
            <ul className="grid gap-3 sm:grid-cols-2">
              {perks.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2.5 text-sm">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#229ED9]/10 text-[#1c8dc2]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="pt-1.5">{text}</span>
                </li>
              ))}
            </ul>
            <Button
              className="mt-6 h-11 w-full text-white hover:brightness-105 sm:w-auto"
              style={{ backgroundColor: "#229ED9" }}
              onClick={() => setDialogOpen(true)}
              disabled={!available}
            >
              <Send className="h-4 w-4" /> {t("Connect Telegram")}
            </Button>
            {!available && (
              <p className="mt-2 text-xs text-muted-foreground">{t("Telegram is not available right now.")}</p>
            )}
          </>
        )}
      </div>

      <TelegramConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConnected={() => toast.success(t("Telegram connected."))}
      />
    </section>
  );
}

"use client";

import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { TelegramConnectDialog } from "@/components/telegram/telegram-connect-dialog";
import { TelegramPendingNotice } from "@/components/telegram/telegram-pending-notice";
import { Button } from "@/components/ui/button";
import { disconnectTelegram } from "@/lib/actions/telegram";
import { useLanguage } from "@/lib/language";
import type { TelegramPending } from "@/lib/telegram-connect";

/** Compact Telegram status for the profile page: connected account + Disconnect, or a Connect button. */
export function TelegramStatusCard({
  connected,
  displayName,
  available,
  staff,
  pending = null,
}: {
  connected: boolean;
  displayName: string | null;
  available: boolean;
  /** Staff accounts: Telegram is also where login approvals arrive. */
  staff: boolean;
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

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#229ED9]/10 text-[#1c8dc2]">
          <Send className="h-5 w-5 -translate-x-px translate-y-px" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">Telegram</h2>
            {connected ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {t("Connected")}
              </span>
            ) : pending ? (
              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">{t("Waiting")}</span>
            ) : (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">{t("Not connected")}</span>
            )}
          </div>
          <p className="mt-0.5 break-words text-sm text-muted-foreground">
            {connected
              ? `${t("Connected as")} ${displayName ?? t("your Telegram account")}`
              : staff
                ? t("Connect to get tickets, invoices and staff login approvals in Telegram.")
                : t("Connect to get your tickets and invoices in Telegram.")}
          </p>
        </div>
        {connected ? (
          <Button type="button" variant="outline" onClick={disconnect} disabled={loading} className="shrink-0">
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("Disconnect")}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => setDialogOpen(true)}
            disabled={!available}
            className="shrink-0 text-white hover:brightness-105"
            style={{ backgroundColor: "#229ED9" }}
          >
            <Send className="h-4 w-4" aria-hidden="true" /> {t("Connect")}
          </Button>
        )}
      </div>
      {connected && staff && (
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
          {t("Your staff login approvals are sent here. If you disconnect, they go to the Boss instead.")}
        </p>
      )}
      {pending && !connected && (
        <TelegramPendingNotice pending={pending} className="mt-4" onConnected={() => toast.success(t("Telegram connected."))} />
      )}
      {!available && !connected && <p className="mt-3 text-xs text-muted-foreground">{t("Telegram is not available right now.")}</p>}

      <TelegramConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConnected={() => toast.success(t("Telegram connected."))}
      />
    </section>
  );
}

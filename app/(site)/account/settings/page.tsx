import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { LocalizedText } from "@/lib/language";

import { hasTelegramBotConfig } from "@/lib/telegram";
import { TELEGRAM_STATUS_SELECT, pendingTelegramRequest } from "@/lib/telegram-connect";

import { TelegramConnection } from "./telegram-connection";

export const metadata = { title: "Account settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const account = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: TELEGRAM_STATUS_SELECT,
  });

  return (
    <div className="max-w-lg">
      <h1 className="font-display text-3xl"><LocalizedText text="Account settings" /></h1>
      <p className="mt-1 text-muted-foreground"><LocalizedText text="Manage account connections and notifications." /></p>
      <TelegramConnection
        connected={Boolean(account.telegramChatId)}
        displayName={account.telegramDisplayName}
        available={hasTelegramBotConfig()}
        pending={pendingTelegramRequest(account)}
      />
    </div>
  );
}

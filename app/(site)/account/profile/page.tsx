import { redirect } from "next/navigation";

import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { TelegramStatusCard } from "@/components/telegram/telegram-status-card";
import { LocalizedText } from "@/lib/language";
import { hasTelegramBotConfig } from "@/lib/telegram";
import { pendingTelegramRequest } from "@/lib/telegram-connect";

import { ProfileForm } from "./profile-form";

export const metadata = { title: "Personal information" };

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: { emailChange?: string };
}) {
  const user = await requireUser();
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      phone: true,
      nationality: true,
      city: true,
      dateOfBirth: true,
      gender: true,
      preferredLanguage: true,
      bio: true,
      role: true,
      telegramChatId: true,
      telegramDisplayName: true,
      telegramPendingPhone: true,
      telegramPendingUsername: true,
      telegramPendingExpiresAt: true,
    },
  });
  if (!account) redirect("/login");

  const photos = await prisma.profilePhoto.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, url: true },
  });

  const gender = account.gender;
  const safeGender =
    gender === "female" || gender === "male" || gender === "non-binary" || gender === "prefer-not-to-say"
      ? gender
      : "";

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold sm:text-3xl"><LocalizedText text="Personal information" /></h1>
      <p className="mt-1.5 text-muted-foreground"><LocalizedText text="Keep your profile and contact details up to date." /></p>
      <ProfileForm
        email={account.email}
        emailVerified={Boolean(account.emailVerified)}
        image={account.image}
        photos={photos}
        emailChangeResult={searchParams.emailChange}
        defaultValues={{
          name: account.name ?? "",
          phone: account.phone ?? "",
          nationality: account.nationality ?? "",
          city: account.city ?? "",
          dateOfBirth: account.dateOfBirth?.toISOString().slice(0, 10) ?? "",
          gender: safeGender,
          preferredLanguage: account.preferredLanguage === "km" ? "km" : "en",
          bio: account.bio ?? "",
        }}
      />
      <div className="mt-5">
        <TelegramStatusCard
          connected={Boolean(account.telegramChatId)}
          displayName={account.telegramDisplayName}
          available={hasTelegramBotConfig()}
          staff={account.role !== "USER"}
          pending={pendingTelegramRequest(account)}
        />
      </div>
    </div>
  );
}

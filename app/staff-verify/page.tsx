import { redirect } from "next/navigation";

import { getCurrentUser, getUnapprovedStaffSession } from "@/lib/authz";
import { getTelegramBotUsername } from "@/lib/telegram";

import { StaffVerifyScreen } from "./staff-verify-screen";

export const metadata = { title: "Confirm it's you", robots: { index: false } };
export const dynamic = "force-dynamic";

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/staff-verify") ? next : "/admin";
}

export default async function StaffVerifyPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = safeNext(searchParams.next);
  const pending = await getUnapprovedStaffSession();
  if (!pending) redirect((await getCurrentUser()) ? next : "/login");
  return <StaffVerifyScreen next={next} name={pending.name ?? null} bot={getTelegramBotUsername()} />;
}

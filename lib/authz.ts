import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { authOptions } from "@/lib/auth";

/**
 * Server-side authorization helpers. Middleware redirects UI traffic early,
 * but every server action and admin data-loader calls these directly —
 * middleware alone is never trusted as the sole gate.
 */

export async function getCurrentUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  // A staff login that Telegram hasn't approved counts as signed out everywhere.
  if (session.user.staffLogin && session.user.staffLogin !== "APPROVED") return null;
  return session.user;
}

/** The signed-in staff session while its Telegram approval is still open (or was refused). */
export async function getUnapprovedStaffSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.staffLogin || session.user.staffLogin === "APPROVED") return null;
  return session.user;
}

/** Where to send someone who has no access: the Telegram check if they're mid-login, else the login page. */
export async function signInPathForCurrentVisitor() {
  return (await getUnapprovedStaffSession()) ? "/staff-verify" : "/login";
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect(await signInPathForCurrentVisitor());
  return user;
}

const STAFF = ["BOSS", "MANAGER", "ADMIN", "STAFF"];

/** Any staff account (Boss, Manager, Admin, Staff). What they may do is checked in lib/permissions. */
export async function requireStaff() {
  const user = await getCurrentUser();
  if (!user) redirect(await signInPathForCurrentVisitor());
  if (!STAFF.includes(user.role)) redirect("/");
  return user;
}

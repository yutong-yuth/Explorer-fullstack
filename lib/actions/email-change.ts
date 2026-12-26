"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());

export async function requestEmailChange(input: unknown) {
  const user = await requireUser();
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Enter a valid email address." };

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXTAUTH_URL;
  if (!apiKey || !from || !origin) {
    return { success: false, error: "Email verification is not configured. Contact support to change your email." };
  }
  let appOrigin: string;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:") {
      return { success: false, error: "Email verification is not configured correctly. Contact support." };
    }
    appOrigin = parsedOrigin.origin;
  } catch {
    return { success: false, error: "Email verification is not configured correctly. Contact support." };
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true },
  });
  if (!account) return { success: false, error: "Account not found." };
  if (account.email.toLowerCase() === parsed.data) {
    return { success: false, error: "That is already your current email address." };
  }

  const duplicate = await prisma.user.findFirst({
    where: { email: { equals: parsed.data, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) return { success: false, error: "That email address is already associated with an account." };

  const recentRequest = await prisma.emailChangeVerification.findFirst({
    where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: { id: true },
  });
  if (recentRequest) {
    return { success: false, error: "Please wait a minute before requesting another verification email." };
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await prisma.emailChangeVerification.deleteMany({ where: { userId: user.id } });
  await prisma.emailChangeVerification.create({
    data: {
      userId: user.id,
      email: parsed.data,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
  });

  const verificationUrl = new URL("/verify-email", appOrigin);
  verificationUrl.searchParams.set("token", token);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [parsed.data],
        subject: "Verify your new Explore email address",
        html: `<p>Use the secure link below to verify your new email address. The link expires in 30 minutes.</p><p><a href="${verificationUrl.toString()}">Verify email address</a></p><p>If you did not request this change, you can ignore this message.</p>`,
        text: `Verify your new Explore email address within 30 minutes: ${verificationUrl.toString()}`,
      }),
    });
    if (!response.ok) {
      await prisma.emailChangeVerification.deleteMany({ where: { userId: user.id, tokenHash } });
      console.error(`Email verification delivery failed with status ${response.status}.`);
      return { success: false, error: "We could not send the verification email. Please try again later." };
    }
  } catch (error) {
    await prisma.emailChangeVerification.deleteMany({ where: { userId: user.id, tokenHash } });
    console.error("Email verification delivery failed:", error);
    return { success: false, error: "We could not send the verification email. Please try again later." };
  }

  revalidatePath("/account/profile");
  return { success: true };
}

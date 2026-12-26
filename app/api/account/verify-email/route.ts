import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { hasTrustedOrigin } from "@/lib/request-origin";

const verificationSchema = z.object({ token: z.string().min(40).max(100) });

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
  }
  const parsed = verificationSchema.safeParse(payload);
  if (!parsed.success) return NextResponse.json({ error: "This verification link is invalid or expired." }, { status: 400 });

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const now = new Date();
  try {
    const result = await prisma.$transaction(async (tx) => {
      const verification = await tx.emailChangeVerification.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, email: true, expiresAt: true },
      });
      if (!verification || verification.expiresAt <= now) return "invalid" as const;

      const duplicate = await tx.user.findFirst({
        where: {
          email: { equals: verification.email, mode: "insensitive" },
          id: { not: verification.userId },
        },
        select: { id: true },
      });
      if (duplicate) {
        await tx.emailChangeVerification.delete({ where: { id: verification.id } });
        return "in-use" as const;
      }

      const consumed = await tx.emailChangeVerification.deleteMany({
        where: { id: verification.id, tokenHash, expiresAt: { gt: now } },
      });
      if (consumed.count !== 1) return "invalid" as const;

      await tx.user.update({
        where: { id: verification.userId },
        data: { email: verification.email, emailVerified: now },
      });
      await tx.emailChangeVerification.deleteMany({ where: { userId: verification.userId } });
      return "verified" as const;
    });

    if (result === "verified") {
      revalidatePath("/account");
      revalidatePath("/account/profile");
      return NextResponse.json({ success: true });
    }
    if (result === "in-use") {
      return NextResponse.json({ error: "That email address is already associated with another account." }, { status: 409 });
    }
    return NextResponse.json({ error: "This verification link is invalid or expired." }, { status: 400 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email address is already associated with another account." }, { status: 409 });
    }
    console.error("Email address verification failed:", error);
    return NextResponse.json({ error: "We could not verify this email address. Please try again." }, { status: 500 });
  }
}

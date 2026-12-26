import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { newsletterSubscriptionSchema } from "@/lib/validations";

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limited = rateLimit(`newsletter:${ip}`, 5, 60_000);
  if (!limited.success) {
    return NextResponse.json({ error: "Too many signup attempts. Please try again shortly." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Submit a valid email address." }, { status: 400 });
  }

  const parsed = newsletterSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  try {
    await prisma.newsletterSubscriber.create({ data: { email: parsed.data.email } });
    return NextResponse.json({ message: "Thanks for subscribing." }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ message: "This email is already subscribed." }, { status: 200 });
    }
    console.error("Newsletter signup failed:", error);
    return NextResponse.json({ error: "Unable to save your subscription right now." }, { status: 500 });
  }
}

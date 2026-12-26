import { NextResponse } from "next/server";
import { z } from "zod";

import { getUnapprovedStaffSession } from "@/lib/authz";
import { hasTrustedOrigin } from "@/lib/request-origin";
import { submitStaffLoginEvidence } from "@/lib/staff-login";
import { getTelegramBotUsername } from "@/lib/telegram";

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const fieldsSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  accuracy: z.coerce.number().min(0).max(1_000_000).optional(),
  cameraProblem: z.enum(["denied", "unavailable"]).optional(),
  locationProblem: z.enum(["denied", "unavailable"]).optional(),
});

function isJpeg(bytes: Uint8Array) {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** One-time upload of the security photo and location for the current staff login. */
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  const user = await getUnapprovedStaffSession();
  if (!user?.staffLoginId || user.staffLogin !== "PENDING") {
    return NextResponse.json({ error: "There is no login waiting for approval." }, { status: 409 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "The photo is too large." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const read = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  const parsed = fieldsSchema.safeParse({
    latitude: read("latitude"),
    longitude: read("longitude"),
    accuracy: read("accuracy"),
    cameraProblem: read("cameraProblem"),
    locationProblem: read("locationProblem"),
  });
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  let photo: Blob | null = null;
  const file = form.get("photo");
  if (file && typeof file !== "string") {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES || !isJpeg(bytes)) {
      return NextResponse.json({ error: "Invalid photo." }, { status: 400 });
    }
    photo = new Blob([bytes], { type: "image/jpeg" });
  }

  const { latitude, longitude, accuracy, cameraProblem, locationProblem } = parsed.data;
  const location = latitude !== undefined && longitude !== undefined ? { latitude, longitude, accuracy: accuracy ?? null } : null;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

  const result = await submitStaffLoginEvidence(user.staffLoginId, user.id, {
    photo,
    cameraProblem: photo ? null : (cameraProblem ?? "unavailable"),
    location,
    locationProblem: location ? null : (locationProblem ?? "unavailable"),
    ipAddress: forwarded || request.headers.get("x-real-ip"),
    userAgent: request.headers.get("user-agent"),
  });
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 409 });
  // delivered 0: Telegram refused every alert (usually the bot is blocked); the screen says what to do.
  return NextResponse.json({ ok: true, delivered: result.delivered, bot: result.delivered === 0 ? getTelegramBotUsername() : null });
}

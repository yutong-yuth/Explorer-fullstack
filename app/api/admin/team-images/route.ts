import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/authz";
import { denyUnless } from "@/lib/permissions";
import { getStorageProvider } from "@/lib/storage";
import { hasTrustedOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

// The admin form shrinks large photos in the browser first; this is the hard cap.
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", { extension: "jpg", matches: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ["image/png", { extension: "png", matches: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
  ["image/webp", { extension: "webp", matches: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" }],
]);

/** Admin-only upload of a team/mentor photo. */
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload a photo." }, { status: 401 });
  const denied = await denyUnless("team", "edit");
  if (denied) return NextResponse.json({ error: denied.error }, { status: 403 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose an image file to upload." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image file to upload." }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Image must be non-empty and no larger than 10 MB." }, { status: 400 });
  }

  const imageType = allowedTypes.get(file.type);
  if (!imageType) {
    return NextResponse.json({ error: "Use a JPEG, PNG, or WebP image." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageType.matches(bytes)) {
    return NextResponse.json({ error: "The selected file does not match its image type." }, { status: 400 });
  }

  // Stored in the database (or Cloudinary when configured): the hosted server's disk is read-only.
  try {
    const uploaded = await getStorageProvider().upload(new Blob([bytes], { type: file.type }), "team");
    return NextResponse.json({ url: uploaded.url });
  } catch (error) {
    console.error("Team photo upload failed:", error);
    return NextResponse.json({ error: "The photo could not be saved. Please try again." }, { status: 502 });
  }
}

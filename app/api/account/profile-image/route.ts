import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { hasTrustedOrigin } from "@/lib/request-origin";
import { deleteUploadedImage, getStorageProvider } from "@/lib/storage";

export const runtime = "nodejs";

const maxImageSize = 25 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function matchesImageSignature(bytes: Uint8Array, mimeType: string) {
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/webp") {
    return (
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  }
  return false;
}

function refreshProfilePaths() {
  revalidatePath("/account");
  revalidatePath("/account/profile");
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401 });

  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxImageSize + 64 * 1024) {
    return NextResponse.json({ error: "Use an image smaller than 25 MB." }, { status: 413 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return NextResponse.json({ error: "Choose an image file to upload." }, { status: 400 });
  }
  if (file.size === 0 || file.size > maxImageSize || !allowedTypes.has(file.type)) {
    return NextResponse.json({ error: "Use a JPG, PNG, or WebP image smaller than 25 MB." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageSignature(bytes, file.type)) {
    return NextResponse.json({ error: "The uploaded file is not a valid supported image." }, { status: 400 });
  }

  try {
    await rememberCurrentPhoto(user.id);
    const uploaded = await getStorageProvider().upload(file, `profiles/${user.id}`);
    await prisma.$transaction([
      prisma.profilePhoto.create({ data: { userId: user.id, url: uploaded.url } }),
      prisma.user.update({ where: { id: user.id }, data: { image: uploaded.url } }),
    ]);
    refreshProfilePaths();
    return NextResponse.json({ url: uploaded.url });
  } catch (error) {
    console.error("Profile image upload failed:", error);
    return NextResponse.json(
      { error: "Photo upload failed. Please try again." },
      { status: 502 }
    );
  }
}

/**
 * Photos set before history existed (or from Google sign-in) are not in the
 * ProfilePhoto table yet; add the current one so it is not lost on change.
 */
async function rememberCurrentPhoto(userId: string) {
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { image: true } });
  if (!account?.image) return;
  await prisma.profilePhoto.upsert({
    where: { userId_url: { userId, url: account.image } },
    create: { userId, url: account.image },
    update: {},
  });
}

/** Switch the current profile photo to one from the user's history. */
export async function PATCH(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { photoId?: unknown };
  if (typeof body.photoId !== "string") {
    return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
  }
  const photo = await prisma.profilePhoto.findFirst({ where: { id: body.photoId, userId: user.id } });
  if (!photo) return NextResponse.json({ error: "Photo not found." }, { status: 404 });

  await prisma.user.update({ where: { id: user.id }, data: { image: photo.url } });
  refreshProfilePaths();
  return NextResponse.json({ url: photo.url });
}

/**
 * Without ?photoId: stop using the current photo (it stays in the history).
 * With ?photoId=...: permanently delete that photo from the history.
 */
export async function DELETE(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401 });

  const photoId = new URL(request.url).searchParams.get("photoId");

  if (!photoId) {
    await rememberCurrentPhoto(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { image: null } });
    refreshProfilePaths();
    return NextResponse.json({ url: null });
  }

  const photo = await prisma.profilePhoto.findFirst({ where: { id: photoId, userId: user.id } });
  if (!photo) return NextResponse.json({ error: "Photo not found." }, { status: 404 });

  try {
    await deleteUploadedImage(photo.url, `profiles/${user.id}`);
  } catch (error) {
    console.error("Profile photo deletion failed:", error);
    return NextResponse.json({ error: "Photo could not be deleted. Please try again." }, { status: 502 });
  }

  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { image: true } });
  await prisma.$transaction([
    prisma.profilePhoto.delete({ where: { id: photo.id } }),
    ...(account?.image === photo.url
      ? [prisma.user.update({ where: { id: user.id }, data: { image: null } })]
      : []),
  ]);
  refreshProfilePaths();
  return NextResponse.json({ url: account?.image === photo.url ? null : account?.image ?? null });
}

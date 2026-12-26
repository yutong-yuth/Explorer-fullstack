import { createHash, randomUUID } from "node:crypto";

import { prisma } from "@/lib/db";

export interface UploadResult {
  url: string;
  provider: string;
}

export interface StorageProvider {
  upload(file: File | Blob, path: string): Promise<UploadResult>;
  delete(url: string, expectedPath: string): Promise<void>;
}

/** Where an upload may go: one folder per customer's profile photos, or the shared admin folders. */
const UPLOAD_FOLDER = /^(profiles\/[a-zA-Z0-9_-]+|guides|team)$/;

function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary image storage is not configured.");
  }
  return { cloudName, apiKey, apiSecret };
}

function signature(params: Record<string, string>, apiSecret: string) {
  const serialized = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(`${serialized}${apiSecret}`).digest("hex");
}

class CloudinaryStorageProvider implements StorageProvider {
  async upload(file: File | Blob, path: string): Promise<UploadResult> {
    const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
    if (!UPLOAD_FOLDER.test(path)) {
      throw new Error("Invalid image upload folder.");
    }

    // A unique id per upload so earlier photos are never overwritten.
    const params = {
      overwrite: "false",
      public_id: `${path}/${randomUUID()}`,
      timestamp: Math.floor(Date.now() / 1000).toString(),
    };
    const body = new FormData();
    body.append("file", file, "image");
    body.append("api_key", apiKey);
    body.append("overwrite", params.overwrite);
    body.append("public_id", params.public_id);
    body.append("timestamp", params.timestamp);
    body.append("signature", signature(params, apiSecret));

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body,
    });
    if (!response.ok) throw new Error(`Cloudinary upload failed with status ${response.status}.`);

    const result = (await response.json()) as { secure_url?: string };
    if (!result.secure_url) throw new Error("Cloudinary did not return an image URL.");
    return { url: result.secure_url, provider: "cloudinary" };
  }

  async delete(url: string, expectedPath: string): Promise<void> {
    const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
    const parsedUrl = new URL(url);
    const prefix = `/${cloudName}/image/upload/`;
    if (parsedUrl.hostname !== "res.cloudinary.com" || !parsedUrl.pathname.startsWith(prefix)) {
      throw new Error("The image does not belong to this Cloudinary account.");
    }

    const segments = parsedUrl.pathname.slice(prefix.length).split("/");
    if (segments[0]?.match(/^v\d+$/)) segments.shift();
    const publicId = segments.join("/").replace(/\.[a-zA-Z0-9]+$/, "");
    // expectedPath is the owner's folder, e.g. profiles/<userId>. Accept the
    // legacy single image at that path and any photo stored inside it.
    const isOwned = publicId === expectedPath || publicId.startsWith(`${expectedPath}/`);
    if (!/^(profiles\/[a-zA-Z0-9_-]+|guides|team)(\/[a-zA-Z0-9_-]+)?$/.test(publicId) || !isOwned) {
      throw new Error("The image is not a managed upload.");
    }

    const params = {
      public_id: publicId,
      timestamp: Math.floor(Date.now() / 1000).toString(),
    };
    const body = new URLSearchParams({
      ...params,
      api_key: apiKey,
      signature: signature(params, apiSecret),
    });
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!response.ok) throw new Error(`Cloudinary deletion failed with status ${response.status}.`);
    const result = (await response.json()) as { result?: string };
    if (result.result !== "ok" && result.result !== "not found") {
      throw new Error("Cloudinary did not confirm image deletion.");
    }
  }
}

/** Public address of a database-stored image. */
export const STORED_IMAGE_PREFIX = "/api/images/";
const STORED_IMAGE_URL = /^\/api\/images\/([0-9a-f-]{36})$/;

/**
 * Keeps uploads in PostgreSQL (StoredImage) and serves them from /api/images/[id].
 * Needs no extra account and works on hosts whose disk is read-only (Vercel).
 * Photos are shrunk in the browser first, so each is typically a few hundred KB.
 */
class DatabaseStorageProvider implements StorageProvider {
  async upload(file: File | Blob, path: string): Promise<UploadResult> {
    if (!UPLOAD_FOLDER.test(path)) throw new Error("Invalid image upload folder.");
    const data = Buffer.from(await file.arrayBuffer());
    const image = await prisma.storedImage.create({
      data: { contentType: file.type || "application/octet-stream", data, size: data.length, folder: path },
      select: { id: true },
    });
    return { url: `${STORED_IMAGE_PREFIX}${image.id}`, provider: "database" };
  }

  async delete(url: string, expectedPath: string): Promise<void> {
    const id = url.match(STORED_IMAGE_URL)?.[1];
    if (!id) throw new Error("The image is not a stored upload.");
    // Only the folder's owner may delete: a customer can't remove someone else's photo.
    await prisma.storedImage.deleteMany({ where: { id, folder: expectedPath } });
  }
}

/** Cloudinary when it is fully configured, otherwise the database. */
export function getStorageProvider(): StorageProvider {
  if (process.env.IMAGE_STORAGE_PROVIDER === "cloudinary" && cloudinaryConfigured()) {
    return new CloudinaryStorageProvider();
  }
  return new DatabaseStorageProvider();
}

/** Deletes an uploaded image wherever it lives; other URLs (e.g. Google avatars) are left alone. */
export async function deleteUploadedImage(url: string, expectedPath: string) {
  if (url.startsWith(STORED_IMAGE_PREFIX)) return new DatabaseStorageProvider().delete(url, expectedPath);
  if (url.startsWith("https://res.cloudinary.com/") && cloudinaryConfigured()) {
    return new CloudinaryStorageProvider().delete(url, expectedPath);
  }
}

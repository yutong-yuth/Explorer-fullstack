import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const ID = /^[0-9a-f-]{36}$/;
const SAFE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Serves an uploaded photo stored in the database (see lib/storage.ts).
 * Public, like any image on the site. Each upload gets a new id, so an image never
 * changes and browsers/CDNs may cache it for a year.
 */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  if (!ID.test(params.id)) return new Response("Not found", { status: 404 });

  const image = await prisma.storedImage.findUnique({
    where: { id: params.id },
    select: { contentType: true, data: true, size: true },
  });
  // Only image types are ever stored; refuse anything else rather than serve it.
  if (!image || !SAFE_TYPES.has(image.contentType)) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(image.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Disposition": "inline",
    },
  });
}

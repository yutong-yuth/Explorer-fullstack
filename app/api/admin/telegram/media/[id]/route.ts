import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { denyUnless } from "@/lib/permissions";
import { downloadTelegramFile } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * Streams a support-chat photo or voice note from Telegram to staff who can view the inbox.
 * Files stay on Telegram's servers; the bot token never reaches the browser.
 */

type Cached = { bytes: Uint8Array<ArrayBuffer>; type: string; ext: string };
const cache = new Map<string, Cached>();
const CACHE_LIMIT_BYTES = 40 * 1024 * 1024;
let cachedBytes = 0;

function remember(id: string, entry: Cached) {
  if (entry.bytes.byteLength > CACHE_LIMIT_BYTES / 4) return;
  cache.set(id, entry);
  cachedBytes += entry.bytes.byteLength;
  for (const [key, value] of cache) {
    if (cachedBytes <= CACHE_LIMIT_BYTES) break;
    cache.delete(key);
    cachedBytes -= value.bytes.byteLength;
  }
}

/** The real type from the first bytes, so the browser never guesses. */
function sniff(bytes: Uint8Array, fallback: string): { type: string; ext: string } {
  const has = (text: string, offset = 0) => [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { type: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && has("PNG", 1)) return { type: "image/png", ext: "png" };
  if (has("RIFF") && has("WEBP", 8)) return { type: "image/webp", ext: "webp" };
  if (has("GIF8")) return { type: "image/gif", ext: "gif" };
  if (has("OggS")) return { type: "audio/ogg", ext: "ogg" };
  if (has("ftyp", 4)) return { type: fallback.startsWith("image/") ? fallback : "audio/mp4", ext: fallback.startsWith("image/") ? "heic" : "m4a" };
  if (has("ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return { type: "audio/mpeg", ext: "mp3" };
  return { type: "application/octet-stream", ext: "bin" };
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const denied = await denyUnless("telegram", "view");
  if (denied) return NextResponse.json({ error: denied.error }, { status: 403 });

  const id = params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  let entry = cache.get(id);
  if (!entry) {
    const message = await prisma.telegramSupportMessage.findUnique({
      where: { id },
      select: { telegramFileId: true, mediaMime: true },
    });
    if (!message?.telegramFileId) return NextResponse.json({ error: "Not found." }, { status: 404 });
    try {
      const { bytes } = await downloadTelegramFile(message.telegramFileId);
      entry = { bytes, ...sniff(bytes, message.mediaMime ?? "") };
      remember(id, entry);
    } catch (error) {
      console.error(`Could not fetch Telegram file for support message ${id}:`, error);
      return NextResponse.json({ error: "Telegram couldn't provide this file right now." }, { status: 502 });
    }
  }

  const { bytes, type, ext } = entry;
  const download = new URL(request.url).searchParams.has("download");
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Cache-Control": "private, max-age=86400, immutable",
    "Accept-Ranges": "bytes",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="explore-support-${id.slice(0, 8)}.${ext}"`,
  };

  // Audio players ask for byte ranges so they can seek.
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const size = bytes.byteLength;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) {
      return new NextResponse(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    }
    return new NextResponse(bytes.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new NextResponse(bytes, { headers: { ...headers, "Content-Length": String(bytes.byteLength) } });
}

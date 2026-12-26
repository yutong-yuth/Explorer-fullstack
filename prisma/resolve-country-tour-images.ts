/**
 * Looks up a real photo for every Wikipedia title in country-tours-data.ts and
 * writes prisma/country-tour-images.json: { [title]: { url, file, artist, license, licenseUrl, sourcePage } }.
 * Run: npx tsx prisma/resolve-country-tour-images.ts
 * Already-resolved titles are kept, so it is safe to re-run.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { countryTours } from "./country-tours-data";

const OUT = join(process.cwd(), "prisma", "country-tour-images.json");
const HEADERS = { "User-Agent": "ExplorerTravelSeed/1.0 (tour catalogue seed script)", Accept: "application/json" };
const REJECT = /flag|map|locator|montage|collage|coat_of_arms|logo|seal_of|emblem|\.svg$/i;

export type ResolvedImage = {
  url: string;
  file: string;
  artist: string;
  license: string;
  licenseUrl: string | null;
  sourcePage: string;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const stripHtml = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function getJson(url: string): Promise<any> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await fetch(url, { headers: HEADERS });
    const text = await response.text();
    // Wikimedia answers rate-limited requests with plain text (sometimes with status 200).
    if (response.status === 429 || text.startsWith("You are making too many requests")) {
      const wait = 15000 * (attempt + 1);
      console.log(`  rate limited, waiting ${wait / 1000}s…`);
      await sleep(wait);
      continue;
    }
    if (!response.ok) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  throw new Error("Still rate limited after several retries");
}

/** Step 1: the lead-image file name of a Wikipedia page (en.wikipedia REST API). */
async function fileForTitle(title: string): Promise<string | null> {
  const summary = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  const original: string | undefined = summary?.originalimage?.source;
  if (!original) return null;
  const segments = new URL(original).pathname.split("/");
  const file = decodeURIComponent(original.includes("/thumb/") ? segments[segments.length - 2] : segments[segments.length - 1]);
  return REJECT.test(file) ? null : file;
}

/** Step 2: size, 1920px URL and credits for up to 50 files in ONE Commons request. */
async function commonsInfo(files: string[]): Promise<Map<string, ResolvedImage | null>> {
  const result = new Map<string, ResolvedImage | null>();
  const data = await getJson(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1920&titles=${encodeURIComponent(
      files.map((file) => `File:${file}`).join("|")
    )}`
  );
  // Commons normalises titles (e.g. underscores to spaces); map them back.
  const normalized = new Map<string, string>();
  for (const n of data?.query?.normalized ?? []) normalized.set(n.to, n.from);

  for (const page of data?.query?.pages ?? []) {
    const requested = (normalized.get(page.title) ?? page.title).replace(/^File:/, "");
    const ii = page.imageinfo?.[0];
    if (!ii || ii.width < 1200 || ii.width < ii.height) {
      result.set(requested, null); // landscape, high-res only
      continue;
    }
    const meta = ii.extmetadata ?? {};
    result.set(requested, {
      url: String(ii.thumburl ?? ii.url).replace("https://thumb.wikimedia.org/", "https://upload.wikimedia.org/").replace(/\?utm_[^#]*$/, ""),
      file: requested,
      artist: stripHtml(meta.Artist?.value ?? "Unknown"),
      license: stripHtml(meta.LicenseShortName?.value ?? "See source"),
      licenseUrl: meta.LicenseUrl?.value ?? null,
      sourcePage: ii.descriptionurl,
    });
  }
  return result;
}

async function main() {
  const cache: Record<string, ResolvedImage | null> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
  const titles = [...new Set(countryTours.flatMap((tour) => tour.images))];
  const pending = titles.filter((title) => !cache[title]);

  // Step 1: page -> file name (one light request per page, gently paced).
  const fileByTitle = new Map<string, string>();
  for (const title of pending) {
    const file = await fileForTitle(title);
    if (file) fileByTitle.set(title, file);
    else cache[title] = null;
    await sleep(120);
  }

  // Step 2: file details in batches of 50.
  const files = [...new Set(fileByTitle.values())];
  const infoByFile = new Map<string, ResolvedImage | null>();
  for (let i = 0; i < files.length; i += 50) {
    const batch = await commonsInfo(files.slice(i, i + 50));
    batch.forEach((value, key) => infoByFile.set(key.replace(/ /g, "_"), value));
    await sleep(1500);
  }
  for (const [title, file] of fileByTitle) cache[title] = infoByFile.get(file.replace(/ /g, "_")) ?? null;

  writeFileSync(OUT, JSON.stringify(cache, null, 2) + "\n");

  const missing = titles.filter((title) => !cache[title]);
  const toursWithoutPhoto = countryTours.filter((tour) => !tour.images.some((title) => cache[title]));
  console.log(`Resolved ${titles.length - missing.length}/${titles.length} photos.`);
  if (missing.length) console.log(`No usable photo for: ${missing.join(", ")}`);
  if (toursWithoutPhoto.length) console.log(`Tours with NO photo: ${toursWithoutPhoto.map((t) => t.country).join(", ")}`);
}

main();

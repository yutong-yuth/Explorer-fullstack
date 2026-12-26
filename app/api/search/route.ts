import { NextResponse } from "next/server";

import { searchSuggestions } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** GET /api/search?q=bali → a few matching tours and destinations for the search box. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const results = await searchSuggestions(q);
  return NextResponse.json(results, { headers: { "Cache-Control": "public, max-age=30" } });
}

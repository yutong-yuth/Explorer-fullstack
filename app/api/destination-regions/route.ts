import { NextResponse } from "next/server";

import { getDestinationRegions } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const regions = await getDestinationRegions();
  // Browsers may reuse the list for a minute; shared caches for five, refreshing in the background.
  return NextResponse.json(
    { regions },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } }
  );
}

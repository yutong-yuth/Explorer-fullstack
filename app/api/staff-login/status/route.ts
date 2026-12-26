import { NextResponse } from "next/server";

import { getUnapprovedStaffSession } from "@/lib/authz";
import { getStaffLoginDetails } from "@/lib/staff-login";

export const dynamic = "force-dynamic";

/** Polled by the "Confirm it's you" screen. */
export async function GET() {
  const user = await getUnapprovedStaffSession();
  // No unapproved staff session: either approved already, a customer, or signed out.
  if (!user) return NextResponse.json({ state: "NONE" }, { headers: { "Cache-Control": "no-store" } });
  if (!user.staffLoginId) return NextResponse.json({ state: "MISSING" }, { headers: { "Cache-Control": "no-store" } });

  const details = await getStaffLoginDetails(user.staffLoginId, user.id);
  if (!details) return NextResponse.json({ state: "MISSING" }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(
    { state: details.state, expiresAt: details.expiresAt.toISOString(), submitted: details.submitted, approver: details.approver },
    { headers: { "Cache-Control": "no-store" } }
  );
}

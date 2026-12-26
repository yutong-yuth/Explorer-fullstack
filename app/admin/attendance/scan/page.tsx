import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { requirePageAccess } from "@/lib/permissions";

import { ScanStation } from "./scan-station";

export const metadata = { title: "Scan station · Attendance" };

export default async function ScanStationPage() {
  const access = await requirePageAccess("attendance");
  if (!access.permissions.attendance.edit) redirect("/admin/attendance");

  return (
    <div>
      <Link href="/admin/attendance" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Attendance
      </Link>
      <h1 className="mt-2 font-display text-3xl">Scan station</h1>
      <p className="mt-1 text-muted-foreground">
        Put this screen at the entrance. Staff scan their ID card when they arrive and when they leave.
      </p>
      <div className="mt-6">
        <ScanStation />
      </div>
    </div>
  );
}

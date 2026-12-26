import { prisma } from "@/lib/db";

import { TourAssignmentsTable } from "./tour-assignments-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Assign tour guides" };

export default async function AdminTourAssignmentsPage() {
  await requirePageAccess("assignments");
  const now = new Date();
  const [tourDates, guides] = await Promise.all([
    prisma.tourDate.findMany({
      where: {
        OR: [
          { endDate: { gte: now } },
          { guideAssignments: { some: {} } },
        ],
      },
      include: {
        tour: { select: { title: true, country: { select: { name: true } } } },
        guideAssignments: {
          include: {
            guide: { include: { country: { select: { name: true } } } },
            assignedBy: { select: { name: true } },
          },
          orderBy: { assignedAt: "desc" },
        },
      },
      orderBy: { startDate: "asc" },
    }),
    prisma.tourGuide.findMany({
      where: { status: "ACTIVE", isVerified: true },
      select: { id: true, name: true, city: true, country: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div>
      <div>
        <h1 className="font-display text-3xl">Tour guide assignments</h1>
        <p className="mt-1 text-muted-foreground">Assign verified guides to tour dates and review past changes.</p>
      </div>
      <TourAssignmentsTable tourDates={tourDates} guides={guides} />
    </div>
  );
}

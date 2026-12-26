import { prisma } from "@/lib/db";

import { GuidesTable } from "./guides-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage tour guides" };

export default async function AdminGuidesPage() {
  await requirePageAccess("guides");
  const [guides, countries] = await Promise.all([
    prisma.tourGuide.findMany({
      include: {
        country: true,
        assignments: {
          where: { status: "ACTIVE", tourDate: { endDate: { gte: new Date() } } },
          select: { id: true },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
    }),
    prisma.country.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <div>
        <h1 className="font-display text-3xl">Tour guide management</h1>
        <p className="mt-1 text-muted-foreground">Manage guide profiles, verification, and availability.</p>
      </div>
      <GuidesTable guides={guides} countries={countries} />
    </div>
  );
}

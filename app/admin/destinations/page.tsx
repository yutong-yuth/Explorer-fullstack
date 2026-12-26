import { prisma } from "@/lib/db";

import { DestinationsTable } from "./destinations-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage destinations" };

export default async function AdminDestinationsPage() {
  await requirePageAccess("destinations");
  const [destinations, countries] = await Promise.all([
    prisma.destination.findMany({ include: { country: true, _count: { select: { tours: true } } }, orderBy: { name: "asc" } }),
    prisma.country.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <h1 className="font-display text-3xl">Destinations</h1>
      <p className="mt-1 text-muted-foreground">{destinations.length} destinations</p>
      <DestinationsTable destinations={destinations} countries={countries} />
    </div>
  );
}

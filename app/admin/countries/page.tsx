import { prisma } from "@/lib/db";

import { CountriesTable } from "./countries-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage countries" };

export default async function AdminCountriesPage() {
  await requirePageAccess("countries");
  const [countries, regions] = await Promise.all([
    prisma.country.findMany({
      include: { region: true, _count: { select: { destinations: true, tours: true } } },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    }),
    prisma.region.findMany({ orderBy: { displayOrder: "asc" } }),
  ]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl">Countries</h1>
          <p className="mt-1 text-muted-foreground">{countries.length} countries</p>
        </div>
      </div>
      <CountriesTable countries={countries} regions={regions} />
    </div>
  );
}

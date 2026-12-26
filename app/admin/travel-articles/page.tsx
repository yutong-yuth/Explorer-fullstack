import { prisma } from "@/lib/db";

import { TravelArticlesTable } from "./travel-articles-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage travel articles" };

export default async function AdminTravelArticlesPage() {
  await requirePageAccess("articles");
  const [articles, categories] = await Promise.all([
    prisma.travelArticle.findMany({
      include: { category: true },
      orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
    }),
    prisma.travelCategory.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <div>
        <h1 className="font-display text-3xl">Travel articles</h1>
        <p className="mt-1 text-muted-foreground">Write, publish, and organize travel guides.</p>
      </div>
      <TravelArticlesTable articles={articles} categories={categories} />
    </div>
  );
}

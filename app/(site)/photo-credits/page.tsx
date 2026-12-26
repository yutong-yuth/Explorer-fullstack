import type { Metadata } from "next";

import { PageHero } from "@/components/layout/page-hero";
import { LocalizedText } from "@/lib/language";
import { countryTours } from "@/prisma/country-tours-data";
import imageCache from "@/prisma/country-tour-images.json";

export const metadata: Metadata = {
  title: "Photo credits",
  description: "Credits and licences for destination photography used on Explorer.",
};

type Credit = { url: string; file: string; artist: string; license: string; licenseUrl: string | null; sourcePage: string };

/** Lists every Wikimedia Commons photo used by the country tours, as their licences require. */
export default function PhotoCreditsPage() {
  const cache = imageCache as Record<string, Credit | null>;
  const seen = new Set<string>();
  const rows: Array<Credit & { country: string }> = [];

  for (const tour of countryTours) {
    const used = tour.images.map((title) => cache[title]).filter((c): c is Credit => Boolean(c)).slice(0, 3);
    for (const credit of used) {
      if (seen.has(credit.url)) continue;
      seen.add(credit.url);
      rows.push({ ...credit, country: tour.country });
    }
  }

  return (
    <>
    <PageHero
      breadcrumb={[{ label: "Home", href: "/" }, { label: "Photo credits" }]}
      eyebrow="Thank you"
      title="Photo"
      highlight="credits"
      description="Many destination photos on Explorer come from Wikimedia Commons and are used under the licences shown below. Thank you to every photographer."
      overlap
    />
    <div className="bg-secondary/40 pb-20">
    <div className="container relative z-10 -mt-14 max-w-5xl">
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-primary/5 text-left text-xs uppercase tracking-wide text-primary">
            <tr>
              <th className="px-5 py-3">Country</th>
              <th className="px-5 py-3">Photo</th>
              <th className="px-5 py-3">Author</th>
              <th className="px-5 py-3">Licence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {rows.map((row) => (
              <tr key={row.url}>
                <td className="px-5 py-3 font-medium">{row.country}</td>
                <td className="px-5 py-3">
                  <a href={row.sourcePage} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    {row.file.replace(/\.[a-z]+$/i, "").replace(/_/g, " ")}
                  </a>
                </td>
                <td className="px-5 py-3 text-muted-foreground">{row.artist}</td>
                <td className="px-5 py-3">
                  {row.licenseUrl ? (
                    <a href={row.licenseUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {row.license}
                    </a>
                  ) : (
                    row.license
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </div>
    </>
  );
}

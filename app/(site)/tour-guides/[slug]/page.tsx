import type { Metadata } from "next";
import { ArrowLeft, BadgeCheck, Languages, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getPublicTourGuide } from "@/lib/queries-travel-guides";

type PageProps = { params: { slug: string } };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const guide = await getPublicTourGuide(params.slug);
  if (!guide) return { title: "Tour guide not found" };
  return {
    title: `${guide.name} — Verified Tour Guide`,
    description: `${guide.specialization} in ${guide.city}, ${guide.country.name}.`,
  };
}

export default async function TourGuideProfilePage({ params }: PageProps) {
  const guide = await getPublicTourGuide(params.slug);
  if (!guide) notFound();

  return (
    <main className="relative isolate bg-secondary/40">
      <div aria-hidden="true" className="page-band absolute inset-x-0 top-0 -z-10 h-[420px]" />
      <div className="container max-w-5xl pb-24 pt-32 sm:pt-36">
      <Link href="/travel-guides#guides" className="inline-flex items-center gap-2 text-sm font-medium text-white/80 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to travel guides
      </Link>
      <section className="mt-8 grid overflow-hidden rounded-3xl border border-border bg-card shadow-xl shadow-black/5 md:grid-cols-[0.9fr_1.1fr]">
        <div className="relative min-h-80 bg-secondary sm:min-h-[460px]">
          <Image src={guide.profileImage} alt={guide.name} fill priority sizes="(max-width: 768px) 100vw, 40vw" className="object-cover" />
        </div>
        <div className="p-6 sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <BadgeCheck className="h-4 w-4" /> Verified {guide.guideType.toLowerCase()} guide
          </span>
          <h1 className="mt-5 font-display text-4xl sm:text-5xl">{guide.name}</h1>
          <p className="mt-2 text-lg text-primary">{guide.specialization}</p>
          <div className="mt-6 space-y-3 text-sm text-muted-foreground">
            <p className="flex items-center gap-2"><MapPin className="h-4 w-4" /> {guide.city}, <Link href={`/countries/${guide.country.slug}`} className="hover:text-primary hover:underline">{guide.country.name}</Link></p>
            <p className="flex items-center gap-2"><Languages className="h-4 w-4" /> {guide.languages.join(", ")}</p>
            <p>{guide.yearsExperience}+ years of guiding experience · {guide.nationality}</p>
          </div>
          {guide.biography && (
            <div className="mt-8 border-t border-border pt-7">
              <h2 className="font-display text-2xl">About {guide.name.split(" ")[0]}</h2>
              <p className="mt-4 whitespace-pre-line leading-7 text-muted-foreground">{guide.biography}</p>
            </div>
          )}
        </div>
      </section>
      </div>
    </main>
  );
}

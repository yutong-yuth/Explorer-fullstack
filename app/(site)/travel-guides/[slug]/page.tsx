import type { Metadata } from "next";
import { ArrowLeft, Clock3 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getPublishedTravelArticle } from "@/lib/queries-travel-guides";

type PageProps = { params: { slug: string } };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = await getPublishedTravelArticle(params.slug);
  if (!article) return { title: "Travel guide not found" };
  return {
    title: article.title,
    description: article.summary,
    openGraph: { title: article.title, description: article.summary, images: [article.coverImage] },
  };
}

export default async function TravelArticlePage({ params }: PageProps) {
  const article = await getPublishedTravelArticle(params.slug);
  if (!article) notFound();

  return (
    <article>
      <header className="container max-w-5xl pb-8 pt-24 sm:pt-40">
        <Link href="/travel-guides" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" /> All travel guides
        </Link>
        <div className="mt-6 sm:mt-8">
          <Link href={`/travel-guides?category=${encodeURIComponent(article.category.slug)}`} className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            {article.category.name}
          </Link>
        </div>
        <h1 className="mt-4 max-w-4xl font-display text-3xl leading-tight min-[400px]:text-4xl sm:text-5xl md:text-6xl">{article.title}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-muted-foreground">{article.summary}</p>
        <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Clock3 className="h-4 w-4" />
          <span>{article.readingMinutes} min read</span>
          {article.publishedAt && (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={article.publishedAt.toISOString()}>
                {article.publishedAt.toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" })}
              </time>
            </>
          )}
        </div>
      </header>
      <div className="container max-w-6xl">
        <div className="relative aspect-[16/8] overflow-hidden rounded-3xl bg-secondary">
          <Image src={article.coverImage} alt={article.title} fill priority sizes="(max-width: 1280px) 100vw, 1152px" className="object-cover" />
        </div>
      </div>
      <div className="container max-w-3xl py-10 sm:py-14">
        <div className="space-y-6 text-base leading-8 text-foreground/85 sm:text-lg">
          {article.content.split(/\r?\n\s*\r?\n/).filter(Boolean).map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">{paragraph}</p>
          ))}
        </div>
        <div className="mt-12 border-t border-border pt-7">
          <Link href="/travel-guides" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <ArrowLeft className="h-4 w-4" /> Browse more travel guides
          </Link>
        </div>
      </div>
    </article>
  );
}

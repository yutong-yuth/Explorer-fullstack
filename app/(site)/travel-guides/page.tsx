import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, BookOpen, Compass, MapPin, Search, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { ArticleCard } from "@/components/travel-guides/article-card";
import { NewsletterForm } from "@/components/travel-guides/newsletter-form";
import { Button } from "@/components/ui/button";
import { getTravelGuideLandingData } from "@/lib/queries-travel-guides";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Travel Guides",
  description: "Destination inspiration, practical travel advice, and insights from verified local guides.",
};

export default async function TravelGuidesPage({
  searchParams,
}: {
  searchParams: Record<string, string | undefined>;
}) {
  const query = searchParams.q?.trim().slice(0, 100) ?? "";
  const category = searchParams.category?.trim() ?? "";
  const requestedPage = Number(searchParams.page ?? 1);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? Math.floor(requestedPage) : 1;
  const data = await getTravelGuideLandingData({ query, category, page });
  const selectedCategory = data.categories.find((item) => item.slug === category);

  return (
    <>
      <section className="relative flex min-h-[480px] items-center overflow-hidden bg-ink sm:min-h-[600px]">
        <video
          className="absolute inset-0 h-full w-full object-cover object-[72%_center] sm:object-center"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/images/countries-airplane-hero.png"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src="/videos/Tourguide.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/40 to-transparent" />
        <div className="container relative z-10 py-32 text-white">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/75">Travel inspiration</p>
          <h1 className="mt-4 max-w-3xl font-display text-4xl leading-tight sm:text-5xl md:text-6xl">
            Go beyond the guidebook.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-white/85 sm:text-lg">
            Thoughtful destination stories, practical advice, and local perspectives to help you travel with confidence.
          </p>
          <form action="/travel-guides" className="mt-8 flex max-w-xl gap-2 rounded-xl bg-background p-2 shadow-xl">
            <label htmlFor="guide-search" className="sr-only">Search travel guides</label>
            <Search className="ml-2 mt-3 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              id="guide-search"
              name="q"
              defaultValue={query}
              placeholder="Search destinations, tips, and stories"
              className="h-11 min-w-0 flex-1 bg-transparent px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <Button type="submit">Search</Button>
          </form>
        </div>
      </section>

      {data.categories.length > 0 && (
        <section className="container py-14 sm:py-20">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">Explore by interest</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl">Find your next idea</h2>
            </div>
            {selectedCategory && (
              <Link href="/travel-guides" className="hidden items-center gap-1 text-sm font-medium text-primary hover:underline sm:flex">
                Clear filter
              </Link>
            )}
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.categories.map((item) => (
              <Link
                key={item.id}
                href={`/travel-guides?category=${encodeURIComponent(item.slug)}`}
                className={cn(
                  "group relative flex min-h-44 items-end overflow-hidden rounded-2xl border border-border bg-secondary p-5 text-white",
                  selectedCategory?.slug === item.slug && "ring-2 ring-primary ring-offset-2 ring-offset-background"
                )}
              >
                <Image src={item.imageUrl} alt="" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/10" />
                <div className="relative z-10">
                  <h3 className="font-display text-xl">{item.name}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-white/90">{item.description}</p>
                  <span className="mt-3 inline-block text-xs font-semibold">
                    {item._count.articles} {item._count.articles === 1 ? "article" : "articles"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!query && !category && data.featuredArticles.length > 0 && (
        <section className="bg-secondary/35 py-14 sm:py-20">
          <div className="container">
            <div className="mb-7 flex items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-primary">Editor&apos;s picks</p>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl">Stories worth saving</h2>
              </div>
              <span className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex"><BookOpen className="h-4 w-4" /> Handpicked reads</span>
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {data.featuredArticles.map((article) => <ArticleCard key={article.id} article={article} featured />)}
            </div>
          </div>
        </section>
      )}

      <section id="articles" className="container scroll-mt-24 py-14 sm:py-20">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              {selectedCategory?.name ?? (query ? "Search results" : "The latest")}
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">
              {query ? `Results for “${query}”` : selectedCategory ? `${selectedCategory.name} articles` : "Fresh from our journal"}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "article" : "articles"}</p>
        </div>
        {data.articles.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.articles.map((article) => <ArticleCard key={article.id} article={article} />)}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-muted-foreground" />
            <h3 className="mt-4 font-display text-xl">No articles found</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {query || category ? "Try another search or choose a different category." : "Our next travel stories are being prepared. Check back soon."}
            </p>
            {(query || category) && <Button asChild variant="outline" className="mt-5"><Link href="/travel-guides">See all guides</Link></Button>}
          </div>
        )}
        {data.pageCount > 1 && (
          <nav aria-label="Travel guides pages" className="mt-9 flex items-center justify-center gap-2">
            {page > 1 && (
              <Link href={pageHref(page - 1, query, category)} className="inline-flex h-10 items-center gap-1 rounded-full border border-border px-4 text-sm hover:bg-secondary">
                <ArrowLeft className="h-4 w-4" /> Previous
              </Link>
            )}
            <span className="px-3 text-sm text-muted-foreground">Page {page} of {data.pageCount}</span>
            {page < data.pageCount && (
              <Link href={pageHref(page + 1, query, category)} className="inline-flex h-10 items-center gap-1 rounded-full border border-border px-4 text-sm hover:bg-secondary">
                Next <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </nav>
        )}
      </section>

      <section className="container py-14 sm:py-20">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Before you go</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl">Plan a more confident trip</h2>
        </div>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: "Know what is included", text: "Check transport, meals, entry fees, and cancellation terms before booking a tour." },
            { title: "Plan for local currency", text: "Learn which payment methods are common and keep a little cash for small local purchases." },
            { title: "Understand how to get around", text: "Review local transit options, airport transfers, and realistic travel times between stops." },
            { title: "Respect local customs", text: "A few notes on greetings, dress, and seasonal events can make every visit more thoughtful." },
          ].map((tip) => (
            <div key={tip.title} className="rounded-2xl border border-border bg-card p-5">
              <Compass className="h-5 w-5 text-primary" />
              <h3 className="mt-4 font-display text-lg">{tip.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{tip.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-secondary/35 py-14 sm:py-20">
        <div id="guides" className="container scroll-mt-24">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">The people who know</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl">Meet our local guides</h2>
            </div>
            <span className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex"><Users className="h-4 w-4" /> Verified local expertise</span>
          </div>
          {data.guides.length ? (
            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.guides.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/tour-guides/${guide.slug}`}
                  className="group overflow-hidden rounded-2xl border border-border bg-card transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="relative aspect-[4/3] bg-secondary">
                    <Image src={guide.profileImage} alt={guide.name} fill sizes="(max-width: 768px) 100vw, 25vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    <span className="absolute left-3 top-3 rounded-full bg-background/90 px-3 py-1 text-xs font-semibold">{guide.guideType === "LOCAL" ? "Local guide" : "International guide"}</span>
                  </div>
                  <div className="p-5">
                    <h3 className="font-display text-xl">{guide.name}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> {guide.city}, {guide.country.name}</p>
                    <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{guide.specialization}</p>
                    <p className="mt-4 text-xs font-medium text-primary">{guide.yearsExperience}+ years of experience</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-7 rounded-2xl border border-dashed border-border bg-background px-6 py-10 text-center">
              <Compass className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">Verified guide profiles will appear here as our team welcomes them.</p>
            </div>
          )}
        </div>
      </section>

      <section className="container py-14 sm:py-20">
        <div className="grid gap-8 rounded-3xl bg-ink px-6 py-10 text-white dark:ring-1 dark:ring-white/10 sm:px-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <p className="text-sm font-medium text-white/70">A little inspiration, delivered</p>
            <h2 className="mt-2 font-display text-3xl">Travel stories for your inbox</h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-white/75">Get occasional destination ideas and practical travel advice. No noise, just useful inspiration.</p>
          </div>
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}

function pageHref(page: number, query: string, category: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  params.set("page", String(page));
  return `/travel-guides?${params.toString()}#articles`;
}

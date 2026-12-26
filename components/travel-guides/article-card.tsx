import { ArrowUpRight, Clock3 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

type ArticleCardData = {
  slug: string;
  title: string;
  summary: string;
  coverImage: string;
  readingMinutes: number;
  publishedAt: Date | null;
  category: { name: string; slug: string };
};

export function ArticleCard({ article, featured = false }: { article: ArticleCardData; featured?: boolean }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-border bg-card transition hover:-translate-y-1 hover:shadow-lg">
      <Link href={`/travel-guides/${article.slug}`} className="block">
        <div className={`relative overflow-hidden bg-secondary ${featured ? "aspect-[16/9]" : "aspect-[4/3]"}`}>
          <Image
            src={article.coverImage}
            alt=""
            fill
            sizes={featured ? "(max-width: 768px) 100vw, 50vw" : "(max-width: 768px) 100vw, 33vw"}
            className="object-cover transition duration-500 group-hover:scale-105"
          />
          <span className="absolute left-4 top-4 rounded-full bg-background/90 px-3 py-1 text-xs font-semibold text-foreground backdrop-blur">
            {article.category.name}
          </span>
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" />
            <span>{article.readingMinutes} min read</span>
            {article.publishedAt && (
              <>
                <span aria-hidden="true">·</span>
                <time dateTime={article.publishedAt.toISOString()}>
                  {article.publishedAt.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}
                </time>
              </>
            )}
          </div>
          <h3 className="mt-3 font-display text-xl leading-snug group-hover:text-primary">{article.title}</h3>
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">{article.summary}</p>
          <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
            Read article <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </Link>
    </article>
  );
}

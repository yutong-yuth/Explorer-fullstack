import { ReviewStatus } from "@prisma/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { prisma } from "@/lib/db";

import { ReviewsTable } from "./reviews-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage reviews" };

const pageSize = 25;
const statuses = ["ALL", ...Object.values(ReviewStatus)] as const;

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string; rating?: string; page?: string };
}) {
  await requirePageAccess("reviews");
  const q = searchParams.q?.trim().slice(0, 120) ?? "";
  const status = statuses.includes(searchParams.status as (typeof statuses)[number])
    ? searchParams.status!
    : "PENDING";
  const ratingValue = Number(searchParams.rating);
  const rating = Number.isInteger(ratingValue) && ratingValue >= 1 && ratingValue <= 5 ? ratingValue : undefined;
  const where = {
    ...(status !== "ALL" ? { status: status as ReviewStatus } : {}),
    ...(rating ? { rating } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { comment: { contains: q, mode: "insensitive" as const } },
            { displayName: { contains: q, mode: "insensitive" as const } },
            { user: { is: { name: { contains: q, mode: "insensitive" as const } } } },
            { user: { is: { email: { contains: q, mode: "insensitive" as const } } } },
            { tour: { is: { title: { contains: q, mode: "insensitive" as const } } } },
            { booking: { is: { reference: { contains: q, mode: "insensitive" as const } } } },
          ],
        }
      : {}),
  };
  const count = await prisma.review.count({ where });
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const requestedPage = Number(searchParams.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1;
  const reviews = await prisma.review.findMany({
    where,
    include: {
      user: { select: { name: true, email: true, nationality: true } },
      tour: { select: { title: true, slug: true } },
      booking: { select: { reference: true } },
    },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  function pageHref(nextPage: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "ALL") params.set("status", status);
    if (rating) params.set("rating", rating.toString());
    params.set("page", nextPage.toString());
    return `/admin/reviews?${params.toString()}`;
  }

  return (
    <div>
      <h1 className="font-display text-3xl">Customer feedback</h1>
      <p className="mt-1 text-muted-foreground">{count} matching submissions</p>

      <form className="mt-6 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[1fr_180px_140px_auto]">
        <Input name="q" defaultValue={q} placeholder="Search feedback, tour, customer..." aria-label="Search feedback" />
        <select name="status" defaultValue={status} className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
          {statuses.map((value) => <option key={value} value={value}>{value === "ALL" ? "All statuses" : value}</option>)}
        </select>
        <select name="rating" defaultValue={rating?.toString() ?? ""} className="h-11 rounded-lg border border-input bg-card px-3 text-sm">
          <option value="">All ratings</option>
          {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} stars</option>)}
        </select>
        <Button type="submit">Filter</Button>
      </form>

      <ReviewsTable reviews={reviews} />

      <div className="mt-5 flex items-center justify-between text-sm text-muted-foreground">
        <span>Page {page} of {pageCount}</span>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline" aria-disabled={page <= 1} className={page <= 1 ? "pointer-events-none opacity-50" : undefined}>
            <Link href={pageHref(Math.max(1, page - 1))}><ChevronLeft className="h-4 w-4" /> Previous</Link>
          </Button>
          <Button asChild size="sm" variant="outline" aria-disabled={page >= pageCount} className={page >= pageCount ? "pointer-events-none opacity-50" : undefined}>
            <Link href={pageHref(Math.min(pageCount, page + 1))}>Next <ChevronRight className="h-4 w-4" /></Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

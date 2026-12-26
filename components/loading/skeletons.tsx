import { cn } from "@/lib/utils";

/** Pulsing placeholder block. `onDark` for use on the teal band or photos. */
export function Bone({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return <div className={cn("animate-pulse rounded-lg", onDark ? "bg-white/15" : "bg-foreground/[0.07]", className)} />;
}

/** Teal header band, like PageHero and the Tours page. */
export function BandSkeleton({ tall = false, children }: { tall?: boolean; children?: React.ReactNode }) {
  return (
    <section
      className={cn(
        "page-band relative isolate overflow-hidden pt-28 sm:pt-36",
        tall ? "pb-10" : "pb-14 sm:pb-16"
      )}
    >
      <div className="container">
        <Bone onDark className="h-4 w-32" />
        <Bone onDark className="mt-5 h-12 w-full max-w-xl sm:h-16" />
        <Bone onDark className="mt-4 h-5 w-full max-w-md" />
        {children}
      </div>
    </section>
  );
}

/** Photo hero (country / destination pages). */
export function PhotoHeroSkeleton() {
  return (
    <section className="relative flex h-[64vh] min-h-[460px] items-end bg-[hsl(180_62%_12%)]">
      <div className="container pb-14">
        <Bone onDark className="h-4 w-48" />
        <Bone onDark className="mt-4 h-3 w-24" />
        <Bone onDark className="mt-4 h-16 w-72 sm:h-20" />
      </div>
    </section>
  );
}

export function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <Bone className="aspect-[4/3] rounded-none" />
      <div className="space-y-3 p-5">
        <Bone className="h-3 w-28" />
        <Bone className="h-5 w-4/5" />
        <Bone className="h-4 w-1/2" />
        <div className="flex items-end justify-between pt-3">
          <Bone className="h-3 w-24" />
          <Bone className="h-7 w-16" />
        </div>
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-6 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

export function TextBlockSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: lines }).map((_, i) => (
        <Bone key={i} className={cn("h-4", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}

/** Admin page: title, number tiles and a table. */
export function AdminPageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-3">
          <Bone className="h-8 w-56" />
          <Bone className="h-4 w-72" />
        </div>
        <Bone className="h-10 w-32 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-border bg-card p-5">
            <Bone className="h-3 w-24" />
            <Bone className="mt-4 h-8 w-20" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="bg-secondary px-5 py-3.5">
          <Bone className="h-3 w-2/3" />
        </div>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-6 border-t border-border px-5 py-4">
            <Bone className="h-4 w-1/4" />
            <Bone className="h-4 w-1/5" />
            <Bone className="h-4 w-16" />
            <Bone className="ml-auto h-7 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

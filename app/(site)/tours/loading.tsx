import { BandSkeleton, Bone, CardGridSkeleton } from "@/components/loading/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading tours">
      <BandSkeleton tall>
        <Bone onDark className="mt-8 h-14 w-full rounded-full" />
        <div className="mt-8 flex gap-2 overflow-hidden pb-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Bone key={i} onDark className="h-9 w-28 shrink-0 rounded-full" />
          ))}
        </div>
      </BandSkeleton>
      <div className="bg-secondary/40">
        <div className="container grid gap-10 py-8 sm:py-12 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="hidden h-[560px] rounded-2xl border border-border bg-card p-5 lg:block">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="mb-6 space-y-2">
                <Bone className="h-3 w-24" />
                <Bone className="h-9 w-full" />
              </div>
            ))}
          </div>
          <div>
            <div className="flex justify-between">
              <Bone className="h-6 w-40" />
              <Bone className="h-10 w-44 rounded-full" />
            </div>
            <CardGridSkeleton className="mt-6" />
          </div>
        </div>
      </div>
    </div>
  );
}

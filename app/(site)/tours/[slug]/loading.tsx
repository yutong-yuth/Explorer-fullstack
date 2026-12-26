import { Bone, TextBlockSkeleton } from "@/components/loading/skeletons";

export default function Loading() {
  return (
    <div className="container pb-20 pt-28" aria-busy="true" aria-label="Loading tour">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <Bone className="aspect-[16/10] w-full rounded-3xl" />
          <div className="mt-3 flex gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Bone key={i} className="h-20 w-28 rounded-xl" />
            ))}
          </div>
          <Bone className="mt-8 h-4 w-48" />
          <Bone className="mt-4 h-10 w-3/4" />
          <div className="mt-8">
            <TextBlockSkeleton lines={5} />
          </div>
        </div>
        <div className="h-fit space-y-4 rounded-2xl border border-border bg-card p-6">
          <Bone className="h-8 w-32" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

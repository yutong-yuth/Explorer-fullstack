import { Bone, TextBlockSkeleton } from "@/components/loading/skeletons";

export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Bone className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Bone key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-6">
        <TextBlockSkeleton lines={4} />
      </div>
    </div>
  );
}

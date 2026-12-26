import { CardGridSkeleton, PhotoHeroSkeleton, TextBlockSkeleton } from "@/components/loading/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PhotoHeroSkeleton />
      <div className="container space-y-10 py-14">
        <div className="max-w-2xl">
          <TextBlockSkeleton lines={3} />
        </div>
        <CardGridSkeleton count={3} />
      </div>
    </div>
  );
}

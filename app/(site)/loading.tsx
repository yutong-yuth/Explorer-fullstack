import { BandSkeleton, CardGridSkeleton } from "@/components/loading/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <BandSkeleton />
      <div className="container py-12">
        <CardGridSkeleton count={3} />
      </div>
    </div>
  );
}

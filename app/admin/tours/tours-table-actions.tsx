"use client";

import type { TourStatus } from "@prisma/client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { toggleTourStatus } from "@/lib/actions/admin";

export function ToursTableActions({ tourId, status }: { tourId: string; status: TourStatus }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleToggle() {
    setLoading(true);
    const result = await toggleTourStatus(tourId);
    setLoading(false);
    if (result.success) {
      toast.success(result.status === "PUBLISHED" ? "Tour published" : "Tour archived");
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  const variant = status === "PUBLISHED" ? "success" : status === "DRAFT" ? "outline" : "warning";

  return (
    <button onClick={handleToggle} disabled={loading} title="Click to toggle published/archived">
      <Badge variant={variant as any} className="cursor-pointer">
        {status}
      </Badge>
    </button>
  );
}

"use client";

import type { TourDate, TourGuide, TourGuideAssignment } from "@prisma/client";
import { format } from "date-fns";
import { AlertTriangle, History, Loader2, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { assignGuideToTourDate } from "@/lib/actions/travel-guides";

type GuideOption = Pick<TourGuide, "id" | "name" | "city"> & { country: { name: string } };
type AssignmentRow = TourGuideAssignment & {
  guide: TourGuide & { country: { name: string } };
  assignedBy: { name: string | null } | null;
};
type TourDateRow = TourDate & {
  tour: { title: string; country: { name: string } };
  guideAssignments: AssignmentRow[];
};

export function TourAssignmentsTable({ tourDates, guides }: { tourDates: TourDateRow[]; guides: GuideOption[] }) {
  return (
    <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-5 py-3">Tour schedule</th>
            <th className="px-5 py-3">Assigned guide</th>
            <th className="px-5 py-3">Assignment history</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {tourDates.map((tourDate) => (
            <TourDateAssignmentRow key={tourDate.id} tourDate={tourDate} guides={guides} />
          ))}
        </tbody>
      </table>
      {tourDates.length === 0 && (
        <div className="p-12 text-center">
          <UserCheck className="mx-auto h-7 w-7 text-muted-foreground" />
          <p className="mt-3 font-medium">No tour dates to assign</p>
          <p className="mt-1 text-sm text-muted-foreground">Add tour dates first, then assign an active verified guide.</p>
        </div>
      )}
      {guides.length === 0 && tourDates.length > 0 && (
        <p className="border-t border-border bg-amber-500/10 px-5 py-4 text-sm text-amber-800 dark:text-amber-200">
          There are no active verified guides available. Add and verify a profile in Tour guide management first.
        </p>
      )}
    </div>
  );
}

function TourDateAssignmentRow({ tourDate, guides }: { tourDate: TourDateRow; guides: GuideOption[] }) {
  const router = useRouter();
  const activeAssignments = tourDate.guideAssignments.filter((assignment) => assignment.status === "ACTIVE");
  const current = activeAssignments[0];
  const canEdit = !tourDate.isDisabled && tourDate.endDate >= new Date();
  const [selectedGuideId, setSelectedGuideId] = useState(current?.guideId ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => setSelectedGuideId(current?.guideId ?? ""), [current?.guideId]);

  async function saveAssignment() {
    setSaving(true);
    const result = await assignGuideToTourDate({ tourDateId: tourDate.id, guideId: selectedGuideId });
    setSaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to update guide assignment");
      return;
    }
    toast.success(selectedGuideId ? "Guide assignment saved" : "Guide unassigned");
    router.refresh();
  }

  const guideNeedsReview = current && (current.guide.status !== "ACTIVE" || !current.guide.isVerified);

  return (
    <tr className="align-top">
      <td className="min-w-64 px-5 py-4">
        <p className="font-medium">{tourDate.tour.title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{tourDate.tour.country.name}</p>
        <p className="mt-2 text-sm">{format(tourDate.startDate, "MMM d, yyyy")} – {format(tourDate.endDate, "MMM d, yyyy")}</p>
        {tourDate.isDisabled && <Badge variant="outline" className="mt-2">Disabled</Badge>}
        {!canEdit && !tourDate.isDisabled && <Badge variant="outline" className="mt-2">Completed</Badge>}
        {activeAssignments.length > 1 && <p className="mt-2 flex items-center gap-1 text-xs font-medium text-destructive"><AlertTriangle className="h-3.5 w-3.5" /> Multiple active assignments</p>}
      </td>
      <td className="min-w-72 px-5 py-4">
        {guideNeedsReview && (
          <p className="mb-2 flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" /> This guide is inactive or unverified.
          </p>
        )}
        {canEdit ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={selectedGuideId}
              onChange={(event) => setSelectedGuideId(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
              aria-label={`Select guide for ${tourDate.tour.title}`}
            >
              <option value="">Unassigned</option>
              {current && !guides.some((guide) => guide.id === current.guideId) && (
                <option value={current.guideId}>{current.guide.name} — inactive or unverified</option>
              )}
              {guides.map((guide) => <option key={guide.id} value={guide.id}>{guide.name} — {guide.city}, {guide.country.name}</option>)}
            </select>
            <Button type="button" size="sm" onClick={saveAssignment} disabled={saving || selectedGuideId === (current?.guideId ?? "")}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </div>
        ) : current ? (
          <p className="font-medium">{current.guide.name}<span className="block text-xs font-normal text-muted-foreground">{current.guide.city}, {current.guide.country.name}</span></p>
        ) : <span className="text-muted-foreground">No guide assigned</span>}
      </td>
      <td className="min-w-56 px-5 py-4">
        <details>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium hover:text-primary">
            <History className="h-4 w-4" /> {tourDate.guideAssignments.length} {tourDate.guideAssignments.length === 1 ? "change" : "changes"}
          </summary>
          {tourDate.guideAssignments.length > 0 ? (
            <ol className="mt-3 space-y-3 border-l border-border pl-4">
              {tourDate.guideAssignments.map((assignment) => (
                <li key={assignment.id} className="text-xs">
                  <p className="font-medium">{assignment.guide.name} <span className="font-normal text-muted-foreground">· {assignment.status.toLowerCase()}</span></p>
                  <p className="mt-1 text-muted-foreground">Assigned {format(assignment.assignedAt, "MMM d, yyyy 'at' h:mm a")}</p>
                  {assignment.unassignedAt && <p className="text-muted-foreground">Ended {format(assignment.unassignedAt, "MMM d, yyyy 'at' h:mm a")}</p>}
                  {assignment.assignedBy?.name && <p className="text-muted-foreground">By {assignment.assignedBy.name}</p>}
                </li>
              ))}
            </ol>
          ) : <p className="mt-3 text-xs text-muted-foreground">No assignment history yet.</p>}
        </details>
      </td>
    </tr>
  );
}

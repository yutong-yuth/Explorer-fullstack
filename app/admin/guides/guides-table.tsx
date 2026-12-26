"use client";

import type { Country, TourGuide } from "@prisma/client";
import { BadgeCheck, Loader2, Pencil, Plus, UserRoundX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createTourGuide, deactivateTourGuide, updateTourGuide } from "@/lib/actions/travel-guides";
import { shrinkPhoto } from "@/lib/shrink-photo";

type GuideRow = TourGuide & {
  country: Country;
  assignments: { id: string }[];
};
type GuideForm = {
  name: string;
  slug: string;
  profileImage: string;
  guideType: "LOCAL" | "INTERNATIONAL";
  nationality: string;
  countryId: string;
  city: string;
  languages: string;
  yearsExperience: string;
  specialization: string;
  biography: string;
  email: string;
  phone: string;
  status: "PENDING_VERIFICATION" | "ACTIVE" | "INACTIVE";
  isVerified: boolean;
};

const blankGuide = (countryId = ""): GuideForm => ({
  name: "",
  slug: "",
  profileImage: "",
  guideType: "LOCAL",
  nationality: "",
  countryId,
  city: "",
  languages: "",
  yearsExperience: "0",
  specialization: "",
  biography: "",
  email: "",
  phone: "",
  status: "PENDING_VERIFICATION",
  isVerified: false,
});

function toSlug(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/g, "");
}

export function GuidesTable({ guides, countries }: { guides: GuideRow[]; countries: Country[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<GuideRow | null>(null);
  const [form, setForm] = useState<GuideForm>(blankGuide(countries[0]?.id));
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<GuideRow | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm(blankGuide(countries[0]?.id));
    setOpen(true);
  }

  function openEdit(guide: GuideRow) {
    setEditing(guide);
    setForm({
      name: guide.name,
      slug: guide.slug,
      profileImage: guide.profileImage,
      guideType: guide.guideType,
      nationality: guide.nationality,
      countryId: guide.countryId,
      city: guide.city,
      languages: guide.languages.join(", "),
      yearsExperience: String(guide.yearsExperience),
      specialization: guide.specialization,
      biography: guide.biography,
      email: guide.email ?? "",
      phone: guide.phone ?? "",
      status: guide.status,
      isVerified: guide.isVerified,
    });
    setOpen(true);
  }

  async function uploadProfileImage(file?: File) {
    if (!file) return;
    setUploadingImage(true);
    const body = new FormData();

    try {
      // Big camera photos are shrunk first (also keeps them under the host's 4.5 MB upload limit).
      body.append("file", await shrinkPhoto(file));
      const response = await fetch("/api/admin/guide-images", { method: "POST", body });
      const result: { url?: unknown; error?: unknown } = await response.json();
      const uploadedImageUrl = result.url;
      if (!response.ok || typeof uploadedImageUrl !== "string") {
        toast.error(typeof result.error === "string" ? result.error : "Unable to upload profile image");
        return;
      }
      setForm((current) => ({ ...current, profileImage: uploadedImageUrl }));
      toast.success("Profile image uploaded");
    } catch {
      toast.error("Unable to upload profile image. Please try again.");
    } finally {
      setUploadingImage(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const input = {
      ...form,
      languages: form.languages.split(",").map((language) => language.trim()).filter(Boolean),
      yearsExperience: Number(form.yearsExperience),
    };
    const result = editing ? await updateTourGuide(editing.id, input) : await createTourGuide(input);
    setSaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to save guide");
      return;
    }
    if ("upcomingAssignments" in result && typeof result.upcomingAssignments === "number" && result.upcomingAssignments > 0) {
      toast.warning(`Guide saved. Review ${result.upcomingAssignments} upcoming tour assignment(s) for reassignment.`);
    } else {
      toast.success(editing ? "Guide updated" : "Guide created");
    }
    setOpen(false);
    router.refresh();
  }

  async function deactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    const result = await deactivateTourGuide(deactivateTarget.id);
    setDeactivating(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to deactivate guide");
      return;
    }
    if (typeof result.upcomingAssignments === "number" && result.upcomingAssignments > 0) {
      toast.warning(`Guide deactivated. Review ${result.upcomingAssignments} upcoming tour assignment(s) for reassignment.`);
    } else {
      toast.success("Guide deactivated; profile and assignment history were retained.");
    }
    setDeactivateTarget(null);
    router.refresh();
  }

  return (
    <div className="mt-6">
      <div className="flex justify-end">
        <Button onClick={openCreate} disabled={countries.length === 0}><Plus className="h-4 w-4" /> Add tour guide</Button>
      </div>
      {countries.length === 0 && <p className="mt-3 text-right text-sm text-muted-foreground">Create a country before adding a guide profile.</p>}
      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Guide</th>
              <th className="px-5 py-3">Location</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Upcoming assignments</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {guides.map((guide) => (
              <tr key={guide.id}>
                <td className="px-5 py-4">
                  <p className="font-medium">{guide.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{guide.specialization}</p>
                </td>
                <td className="px-5 py-4 text-muted-foreground">{guide.city}, {guide.country.name}</td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={guide.status === "ACTIVE" ? "success" : "outline"}>{guide.status.replace(/_/g, " ").toLowerCase()}</Badge>
                    {guide.isVerified ? <BadgeCheck className="h-5 w-5 text-emerald-600" aria-label="Verified" /> : <Badge variant="outline">Unverified</Badge>}
                  </div>
                </td>
                <td className="px-5 py-4">
                  {guide.assignments.length ? (
                    <span className={guide.status === "ACTIVE" && guide.isVerified ? "" : "font-medium text-amber-600"}>
                      {guide.assignments.length}{guide.status === "ACTIVE" && guide.isVerified ? "" : " · review reassignment"}
                    </span>
                  ) : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-5 py-4">
                  <div className="flex justify-end gap-2">
                    {guide.status === "ACTIVE" && guide.isVerified && <Button asChild size="sm" variant="outline"><a href={`/tour-guides/${guide.slug}`} target="_blank" rel="noreferrer">View</a></Button>}
                    <Button type="button" size="sm" variant="outline" onClick={() => openEdit(guide)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                    {guide.status !== "INACTIVE" && <Button type="button" size="sm" variant="ghost" aria-label={`Deactivate ${guide.name}`} onClick={() => setDeactivateTarget(guide)}><UserRoundX className="h-4 w-4" /></Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {guides.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No guide profiles yet.</p>}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Edit tour guide" : "Add tour guide"}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="guide-name">Full name</Label>
                <Input
                  id="guide-name"
                  required
                  value={form.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setForm((current) => ({
                      ...current,
                      name,
                      slug: !editing && current.slug === toSlug(current.name) ? toSlug(name) : current.slug,
                    }));
                  }}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="guide-slug">Profile URL slug</Label>
                <Input
                  id="guide-slug"
                  required
                  value={form.slug}
                  onChange={(event) => setForm((current) => ({ ...current, slug: toSlug(event.target.value) }))}
                  className="mt-1.5"
                />
                <p className="mt-1 text-xs text-muted-foreground">Generated from the guide’s name; pasted or typed text is formatted automatically.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="guide-image">Upload profile image</Label>
                <Input
                  id="guide-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required={!form.profileImage}
                  disabled={saving || uploadingImage}
                  onChange={(event) => {
                    void uploadProfileImage(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                  className="mt-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {uploadingImage ? "Uploading…" : form.profileImage ? "Image uploaded. Choose another file to replace it." : "JPEG, PNG, or WebP; up to 5 MB."}
                </p>
              </div>
              <div>
                <Label htmlFor="guide-type">Guide type</Label>
                <select id="guide-type" value={form.guideType} onChange={(event) => setForm({ ...form, guideType: event.target.value as GuideForm["guideType"] })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="LOCAL">Local</option><option value="INTERNATIONAL">International</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><Label htmlFor="guide-nationality">Nationality</Label><Input id="guide-nationality" required value={form.nationality} onChange={(event) => setForm({ ...form, nationality: event.target.value })} className="mt-1.5" /></div>
              <div>
                <Label htmlFor="guide-country">Country</Label>
                <select id="guide-country" required value={form.countryId} onChange={(event) => setForm({ ...form, countryId: event.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  {countries.map((country) => <option key={country.id} value={country.id}>{country.name}</option>)}
                </select>
              </div>
              <div><Label htmlFor="guide-city">City</Label><Input id="guide-city" required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className="mt-1.5" /></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><Label htmlFor="guide-languages">Languages (comma-separated)</Label><Input id="guide-languages" required placeholder="English, Japanese" value={form.languages} onChange={(event) => setForm({ ...form, languages: event.target.value })} className="mt-1.5" /></div>
              <div><Label htmlFor="guide-experience">Years of experience</Label><Input id="guide-experience" type="number" min={0} max={70} required value={form.yearsExperience} onChange={(event) => setForm({ ...form, yearsExperience: event.target.value })} className="mt-1.5" /></div>
              <div><Label htmlFor="guide-specialization">Specialization</Label><Input id="guide-specialization" required value={form.specialization} onChange={(event) => setForm({ ...form, specialization: event.target.value })} className="mt-1.5" /></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="guide-email">Private email (admin only)</Label><Input id="guide-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1.5" /></div>
              <div><Label htmlFor="guide-phone">Private phone (admin only)</Label><Input id="guide-phone" type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-1.5" /></div>
            </div>
            <div><Label htmlFor="guide-bio">Biography (optional)</Label><Textarea id="guide-bio" maxLength={5000} rows={6} value={form.biography} onChange={(event) => setForm({ ...form, biography: event.target.value })} className="mt-1.5" /></div>
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isVerified} onChange={(event) => setForm({ ...form, isVerified: event.target.checked })} /> Verified by admin</label>
              <label className="flex items-center gap-2 text-sm">
                Status
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as GuideForm["status"] })} className="h-9 rounded-lg border border-input bg-background px-2">
                  <option value="PENDING_VERIFICATION">Pending verification</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
                </select>
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving || uploadingImage}>{(saving || uploadingImage) && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? "Save changes" : "Create guide"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deactivateTarget)} onOpenChange={(value) => !value && !deactivating && setDeactivateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deactivate {deactivateTarget?.name}?</DialogTitle>
            <DialogDescription>
              This hides the guide profile from the public site but keeps assignment history. Any upcoming assignments will be flagged for reassignment.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDeactivateTarget(null)} disabled={deactivating}>Cancel</Button>
            <Button type="button" variant="sunset" onClick={deactivate} disabled={deactivating}>
              {deactivating && <Loader2 className="h-4 w-4 animate-spin" />} Deactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

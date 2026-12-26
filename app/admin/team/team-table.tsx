"use client";

import type { TeamMember } from "@prisma/client";
import { Camera, Loader2, Pencil, Plus } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createTeamMember, deleteTeamMember, updateTeamMember } from "@/lib/actions/team";
import { shrinkPhoto } from "@/lib/shrink-photo";

const socialFields = [
  { key: "facebookUrl", label: "Facebook", placeholder: "https://facebook.com/…" },
  { key: "instagramUrl", label: "Instagram", placeholder: "https://instagram.com/…" },
  { key: "linkedinUrl", label: "LinkedIn", placeholder: "https://linkedin.com/in/…" },
  { key: "telegramUrl", label: "Telegram", placeholder: "https://t.me/…" },
  { key: "xUrl", label: "X (Twitter)", placeholder: "https://x.com/…" },
  { key: "websiteUrl", label: "Website", placeholder: "https://…" },
] as const;

type SocialKey = (typeof socialFields)[number]["key"];

type FormState = {
  name: string;
  role: string;
  group: "MENTOR" | "TEAM";
  photo: string;
  bio: string;
  displayOrder: number;
  isActive: boolean;
} & Record<SocialKey, string>;

const emptyForm: FormState = {
  name: "",
  role: "",
  group: "TEAM",
  photo: "",
  bio: "",
  displayOrder: 0,
  isActive: true,
  facebookUrl: "",
  instagramUrl: "",
  linkedinUrl: "",
  telegramUrl: "",
  xUrl: "",
  websiteUrl: "",
};

export function TeamTable({ members }: { members: TeamMember[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusLoadingId, setStatusLoadingId] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(member: TeamMember) {
    setEditing(member);
    setForm({
      name: member.name,
      role: member.role,
      group: member.group,
      photo: member.photo,
      bio: member.bio ?? "",
      displayOrder: member.displayOrder,
      isActive: member.isActive,
      facebookUrl: member.facebookUrl ?? "",
      instagramUrl: member.instagramUrl ?? "",
      linkedinUrl: member.linkedinUrl ?? "",
      telegramUrl: member.telegramUrl ?? "",
      xUrl: member.xUrl ?? "",
      websiteUrl: member.websiteUrl ?? "",
    });
    setOpen(true);
  }

  async function uploadPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Use an image smaller than 25 MB.");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", await shrinkPhoto(file));
      const response = await fetch("/api/admin/team-images", { method: "POST", body });
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        toast.error(result.error ?? "Photo upload failed");
        return;
      }
      setForm((current) => ({ ...current, photo: result.url! }));
    } catch (error) {
      console.error("Team photo upload failed:", error);
      toast.error("Photo upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.photo) {
      toast.error("Upload a photo first");
      return;
    }
    setSaving(true);
    try {
      const result = editing ? await updateTeamMember(editing.id, form) : await createTeamMember(form);
      if (!result.success) {
        toast.error(result.error ?? "Could not save");
        return;
      }
      toast.success(editing ? "Profile updated" : "Profile added");
      setOpen(false);
      router.refresh();
    } catch (error) {
      console.error("Saving team member failed:", error);
      toast.error("Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleVisibility(member: TeamMember) {
    setStatusLoadingId(member.id);
    try {
      const result = await updateTeamMember(member.id, { isActive: !member.isActive });
      if (!result.success) {
        toast.error(result.error ?? "Could not update");
        return;
      }
      toast.success(member.isActive ? "Hidden from the About page" : "Shown on the About page");
      router.refresh();
    } finally {
      setStatusLoadingId(null);
    }
  }

  return (
    <div className="mt-6">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add person
        </Button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Person</th>
              <th className="px-5 py-3">Group</th>
              <th className="px-5 py-3">Order</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {members.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">
                  No one yet. Click &ldquo;Add person&rdquo; to add your first mentor or team member.
                </td>
              </tr>
            )}
            {members.map((member) => (
              <tr key={member.id}>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-secondary">
                      <Image src={member.photo} alt="" fill sizes="40px" className="object-cover" />
                    </span>
                    <div>
                      <p className="font-medium">{member.name}</p>
                      <p className="text-xs text-muted-foreground">{member.role}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <Badge variant="outline">{member.group === "MENTOR" ? "Mentor" : "Team"}</Badge>
                </td>
                <td className="px-5 py-3 text-muted-foreground">{member.displayOrder}</td>
                <td className="px-5 py-3">
                  <Badge variant={member.isActive ? "success" : "outline"}>{member.isActive ? "Shown" : "Hidden"}</Badge>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEdit(member)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleVisibility(member)} disabled={statusLoadingId === member.id}>
                      {statusLoadingId === member.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {member.isActive ? "Hide" : "Show"}
                    </Button>
                    <ConfirmButton
                      label="Delete"
                      title={`Delete ${member.name}?`}
                      description="This removes the profile from the About page. The Boss can restore it from the recycle bin."
                      action={() => deleteTeamMember(member.id)}
                      onDone={() => router.refresh()}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : "Add person"}</DialogTitle>
          </DialogHeader>
          <form id="team-member-form" onSubmit={handleSubmit} className="max-h-[62vh] space-y-4 overflow-y-auto pr-1">
            <div className="flex items-center gap-4">
              <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-secondary">
                {form.photo && <Image src={form.photo} alt="" fill sizes="80px" className="object-cover" />}
              </span>
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-input px-4 text-sm font-medium hover:bg-secondary">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {form.photo ? "Change photo" : "Upload photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={uploadPhoto} />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="team-name">Name</Label>
                <Input id="team-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1.5" required />
              </div>
              <div>
                <Label htmlFor="team-role">Role</Label>
                <Input id="team-role" placeholder="e.g. Founder, Mentor, Designer" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1.5" required />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="team-group">Show under</Label>
                <select
                  id="team-group"
                  value={form.group}
                  onChange={(e) => setForm({ ...form, group: e.target.value === "MENTOR" ? "MENTOR" : "TEAM" })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="MENTOR">Mentors</option>
                  <option value="TEAM">Our team</option>
                </select>
              </div>
              <div>
                <Label htmlFor="team-order">Order (lower shows first)</Label>
                <Input id="team-order" type="number" min={0} max={999} value={form.displayOrder} onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })} className="mt-1.5" />
              </div>
            </div>

            <div>
              <Label htmlFor="team-bio">Short bio (optional)</Label>
              <Textarea id="team-bio" maxLength={300} rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="mt-1.5" />
              <p className="mt-1 text-xs text-muted-foreground">{form.bio.length}/300</p>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Social links (optional)</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {socialFields.map((field) => (
                  <div key={field.key}>
                    <Label htmlFor={`team-${field.key}`} className="text-xs text-muted-foreground">{field.label}</Label>
                    <Input
                      id={`team-${field.key}`}
                      type="url"
                      placeholder={field.placeholder}
                      value={form[field.key]}
                      onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                ))}
              </div>
            </fieldset>

            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Show on the About page
            </label>
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="team-member-form" disabled={saving || uploading}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Add person"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

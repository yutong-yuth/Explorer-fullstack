"use client";

import type { Country, Destination } from "@prisma/client";
import { Loader2, Pencil, Plus } from "lucide-react";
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
import { createDestination, deleteDestination, updateDestination } from "@/lib/actions/admin";
import { slugify } from "@/lib/utils";

type Row = Destination & { country: Country; _count: { tours: number } };

const emptyForm = { name: "", slug: "", description: "", heroImage: "", countryId: "", attractions: "", isActive: true };

export function DestinationsTable({ destinations, countries }: { destinations: Row[]; countries: Country[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, countryId: countries[0]?.id ?? "" });
    setOpen(true);
  }

  function openEdit(d: Row) {
    setEditing(d);
    setForm({
      name: d.name,
      slug: d.slug,
      description: d.description,
      heroImage: d.heroImage,
      countryId: d.countryId,
      attractions: d.attractions.join(", "),
      isActive: d.isActive,
    });
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const payload = { ...form, attractions: form.attractions.split(",").map((a) => a.trim()).filter(Boolean) };
    const result = editing ? await updateDestination(editing.id, payload) : await createDestination(payload);
    setLoading(false);
    if (result.success) {
      toast.success(editing ? "Destination updated" : "Destination created");
      setOpen(false);
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  return (
    <div className="mt-6">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add destination
        </Button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Destination</th>
              <th className="px-5 py-3">Country</th>
              <th className="px-5 py-3">Tours</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {destinations.map((d) => (
              <tr key={d.id}>
                <td className="px-5 py-4 font-medium">{d.name}</td>
                <td className="px-5 py-4 text-muted-foreground">{d.country.name}</td>
                <td className="px-5 py-4 text-muted-foreground">{d._count.tours}</td>
                <td className="px-5 py-4">
                  <Badge variant={d.isActive ? "success" : "outline"}>{d.isActive ? "Active" : "Inactive"}</Badge>
                </td>
                <td className="px-5 py-4">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEdit(d)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <ConfirmButton
                      label="Delete"
                      title={`Delete ${d.name}?`}
                      description="This also removes its tours. The Boss can restore it from the recycle bin."
                      action={() => deleteDestination(d.id)}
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
            <DialogTitle>{editing ? "Edit destination" : "Add destination"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            <div>
              <Label>Country</Label>
              <select value={form.countryId} onChange={(e) => setForm({ ...form, countryId: e.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: editing ? form.slug : slugify(e.target.value) })} className="mt-1.5" required />
              </div>
              <div>
                <Label>Slug</Label>
                <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="mt-1.5" required />
              </div>
            </div>
            <div>
              <Label>Hero image URL</Label>
              <Input value={form.heroImage} onChange={(e) => setForm({ ...form, heroImage: e.target.value })} className="mt-1.5" required />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1.5" required />
            </div>
            <div>
              <Label>Attractions (comma-separated)</Label>
              <Input value={form.attractions} onChange={(e) => setForm({ ...form, attractions: e.target.value })} className="mt-1.5" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="h-4 w-4 rounded border-input" />
              Active (visible on the site)
            </label>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Save changes" : "Create destination"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

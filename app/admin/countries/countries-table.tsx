"use client";

import type { Country, Region } from "@prisma/client";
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
import { createCountry, deleteCountry, updateCountry } from "@/lib/actions/admin";
import { slugify } from "@/lib/utils";

type CountryRow = Country & { region: { name: string } | null; _count: { destinations: number; tours: number } };

const emptyForm = {
  name: "",
  slug: "",
  description: "",
  heroImage: "",
  continent: "",
  regionId: "",
  badge: "",
  displayOrder: 0,
  currency: "",
  language: "",
  bestTimeToVisit: "",
  isActive: true,
};

export function CountriesTable({ countries, regions }: { countries: CountryRow[]; regions: Region[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CountryRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [statusLoadingId, setStatusLoadingId] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(c: CountryRow) {
    setEditing(c);
    setForm({
      name: c.name,
      slug: c.slug,
      description: c.description,
      heroImage: c.heroImage,
      continent: c.continent ?? "",
      regionId: c.regionId ?? "",
      badge: c.badge ?? "",
      displayOrder: c.displayOrder,
      currency: c.currency ?? "",
      language: c.language ?? "",
      bestTimeToVisit: c.bestTimeToVisit ?? "",
      isActive: c.isActive,
    });
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const input = { ...form, regionId: form.regionId || null, badge: form.badge || null };
    const result = editing ? await updateCountry(editing.id, input) : await createCountry(input);
    setLoading(false);
    if (result.success) {
      toast.success(editing ? "Country updated" : "Country created");
      setOpen(false);
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong");
    }
  }

  async function toggleCountryStatus(country: CountryRow) {
    setStatusLoadingId(country.id);
    try {
      const result = await updateCountry(country.id, { isActive: !country.isActive });
      if (!result.success) {
        toast.error(result.error ?? "Could not update country status");
        return;
      }

      toast.success(country.isActive ? "Country removed from the public site" : "Country restored to the public site");
      router.refresh();
    } catch (error) {
      console.error(`Could not update country status (${country.id}):`, error);
      toast.error("Could not update country status. Please try again.");
    } finally {
      setStatusLoadingId(null);
    }
  }

  return (
    <div className="mt-6">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add country
        </Button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Country</th>
              <th className="px-5 py-3">Region</th>
              <th className="px-5 py-3">Badge</th>
              <th className="px-5 py-3">Destinations</th>
              <th className="px-5 py-3">Tours</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {countries.map((c) => (
              <tr key={c.id}>
                <td className="px-5 py-4 font-medium">{c.name}</td>
                <td className="px-5 py-4 text-muted-foreground">{c.region?.name ?? "—"}</td>
                <td className="px-5 py-4">
                  {c.badge ? <Badge variant="outline">{c.badge}</Badge> : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-5 py-4 text-muted-foreground">{c._count.destinations}</td>
                <td className="px-5 py-4 text-muted-foreground">{c._count.tours}</td>
                <td className="px-5 py-4">
                  <Badge variant={c.isActive ? "success" : "outline"}>{c.isActive ? "Active" : "Inactive"}</Badge>
                </td>
                <td className="px-5 py-4">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEdit(c)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleCountryStatus(c)}
                      disabled={statusLoadingId === c.id}
                    >
                      {statusLoadingId === c.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {c.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <ConfirmButton
                      label="Delete"
                      title={`Delete ${c.name}?`}
                      description="This also removes its destinations and tours. The Boss can restore it from the recycle bin."
                      action={() => deleteCountry(c.id)}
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
            <DialogTitle>{editing ? "Edit country" : "Add country"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value, slug: editing ? form.slug : slugify(e.target.value) })}
                  className="mt-1.5"
                  required
                />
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
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Region</Label>
                <select
                  value={form.regionId}
                  onChange={(e) => setForm({ ...form, regionId: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Unassigned</option>
                  {regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
                </select>
              </div>
              <div>
                <Label>Badge</Label>
                <select
                  value={form.badge}
                  onChange={(e) => setForm({ ...form, badge: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">None</option>
                  <option value="Popular">Popular</option>
                  <option value="New">New</option>
                  <option value="Top Seller">Top Seller</option>
                </select>
              </div>
              <div>
                <Label>Display order</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.displayOrder}
                  onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                  className="mt-1.5"
                />
              </div>
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1.5" required />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Continent</Label>
                <Input value={form.continent} onChange={(e) => setForm({ ...form, continent: e.target.value })} className="mt-1.5" />
              </div>
              <div>
                <Label>Currency</Label>
                <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="mt-1.5" />
              </div>
              <div>
                <Label>Language</Label>
                <Input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className="mt-1.5" />
              </div>
            </div>
            <div>
              <Label>Best time to visit</Label>
              <Input value={form.bestTimeToVisit} onChange={(e) => setForm({ ...form, bestTimeToVisit: e.target.value })} className="mt-1.5" />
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
                {editing ? "Save changes" : "Create country"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

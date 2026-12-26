"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateDealSettings } from "@/lib/actions/admin";
import type { DealSettingsInput } from "@/lib/validations";

export function DealSettingsForm({ initial }: { initial: DealSettingsInput }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await updateDealSettings(form);
    setLoading(false);
    if (!res.success) {
      toast.error(res.error ?? "Could not save settings");
      return;
    }
    toast.success("Deal settings saved");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5">
      <label className="flex items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          checked={form.dealsEnabled}
          onChange={(e) => setForm({ ...form, dealsEnabled: e.target.checked })}
        />
        Show the deals section on the homepage
      </label>

      <div className="grid max-w-xs gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="dealsLimit">Tours to show</Label>
          <Input
            id="dealsLimit"
            type="number"
            min={1}
            max={24}
            value={form.dealsLimit}
            onChange={(e) => setForm({ ...form, dealsLimit: Number(e.target.value) })}
          />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Add discounted prices under Tour dates using the discount percentage field. If no tour has a special price, the section is hidden.
      </p>

      <Button type="submit" disabled={loading}>
        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Save
      </Button>
    </form>
  );
}

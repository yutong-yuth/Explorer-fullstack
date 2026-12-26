"use client";

import { Check, Crown, Loader2, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { resetRolePermissions, saveRolePermissions } from "@/lib/actions/staff";
import type { ConfigurableRole, Permission, PermissionMap, Resource } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ROLES: { key: ConfigurableRole; label: string; hint: string }[] = [
  { key: "MANAGER", label: "Manager", hint: "Runs day-to-day operations" },
  { key: "ADMIN", label: "Admin", hint: "Handles bookings & content" },
  { key: "STAFF", label: "Staff", hint: "Customer support" },
];
const ACTIONS: (keyof Permission)[] = ["view", "edit", "delete"];
const ACTION_LABEL = { view: "View", edit: "Edit", delete: "Delete" };

type Matrix = Record<ConfigurableRole, PermissionMap>;

export function PermissionsMatrix({
  resources,
  initial,
}: {
  resources: { key: string; label: string }[];
  initial: Matrix;
}) {
  const router = useRouter();
  const [matrix, setMatrix] = useState<Matrix>(initial);
  const [saving, setSaving] = useState(false);
  const dirty = useMemo(() => JSON.stringify(matrix) !== JSON.stringify(initial), [matrix, initial]);

  function toggle(role: ConfigurableRole, resource: Resource, action: keyof Permission) {
    setMatrix((current) => {
      const next = { ...current[role][resource], [action]: !current[role][resource][action] };
      // Edit/delete need view; removing view removes the rest.
      if (action !== "view" && next[action]) next.view = true;
      if (action === "view" && !next.view) {
        next.edit = false;
        next.delete = false;
      }
      return { ...current, [role]: { ...current[role], [resource]: next } };
    });
  }

  async function save() {
    setSaving(true);
    const rows = ROLES.flatMap(({ key: role }) =>
      resources.map(({ key }) => ({ role, resource: key, ...matrix[role][key as Resource] }))
    );
    const result = await saveRolePermissions(rows);
    setSaving(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Permissions saved. They apply straight away.");
    router.refresh();
  }

  async function reset() {
    if (!window.confirm("Reset every role to the default permissions?")) return;
    setSaving(true);
    const result = await resetRolePermissions();
    setSaving(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Permissions reset to defaults.");
    window.location.reload();
  }

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-sunset/30 bg-sunset/5 px-4 py-3 text-sm">
        <Crown className="h-4 w-4 shrink-0 text-sunset" />
        <span><span className="font-semibold">Boss</span> — full access to everything. Can&apos;t be limited.</span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border bg-secondary/50">
              <th rowSpan={2} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Area
              </th>
              {ROLES.map((role) => (
                <th key={role.key} colSpan={3} className="border-l border-border px-3 pb-1 pt-3 text-center">
                  <span className="block font-semibold">{role.label}</span>
                  <span className="block text-[11px] font-normal text-muted-foreground">{role.hint}</span>
                </th>
              ))}
            </tr>
            <tr className="border-b border-border bg-secondary/50 text-[11px] uppercase tracking-wide text-muted-foreground">
              {ROLES.map((role) =>
                ACTIONS.map((action, index) => (
                  <th key={`${role.key}-${action}`} className={cn("px-2 pb-2 font-medium", index === 0 && "border-l border-border")}>
                    {ACTION_LABEL[action]}
                  </th>
                ))
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {resources.map(({ key, label }) => (
              <tr key={key} className="hover:bg-secondary/30">
                <td className="px-5 py-2.5 font-medium">{label}</td>
                {ROLES.map((role) =>
                  ACTIONS.map((action, index) => {
                    const checked = matrix[role.key][key as Resource][action];
                    return (
                      <td key={`${role.key}-${action}`} className={cn("px-2 py-2.5 text-center", index === 0 && "border-l border-border")}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={`${role.label} can ${action} ${label}`}
                          onClick={() => toggle(role.key, key as Resource, action)}
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors",
                            checked
                              ? action === "delete"
                                ? "border-destructive bg-destructive text-white"
                                : "border-primary bg-primary text-primary-foreground"
                              : "border-border hover:border-primary/50"
                          )}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </button>
                      </td>
                    );
                  })
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sticky bottom-4 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur">
        <Button variant="ghost" onClick={reset} disabled={saving}>
          <RotateCcw className="h-4 w-4" /> Reset to defaults
        </Button>
        <div className="flex items-center gap-3">
          {dirty && <span className="text-sm text-muted-foreground">You have unsaved changes</span>}
          <Button onClick={save} disabled={saving || !dirty}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save permissions
          </Button>
        </div>
      </div>
    </div>
  );
}

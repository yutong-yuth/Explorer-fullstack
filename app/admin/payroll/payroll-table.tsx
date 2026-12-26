"use client";

import type { SalaryStatus } from "@prisma/client";
import { CheckCircle2, Loader2, Pencil, Trash2, Undo2, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteSalaryPayment, generatePayroll, setSalaryPaid, updateSalaryPayment } from "@/lib/actions/staff";

export interface SalaryRow {
  id: string;
  employeeName: string;
  position: string;
  baseSalary: number;
  bonus: number;
  deduction: number;
  netPay: number;
  status: SalaryStatus;
  paidAt: string | null;
  note: string;
}

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function PayrollTable({
  rows,
  year,
  month,
  monthLabel,
  waiting,
  canEdit,
  canDelete,
}: {
  rows: SalaryRow[];
  year: number;
  month: number;
  monthLabel: string;
  waiting: number;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<SalaryRow | null>(null);
  const [form, setForm] = useState({ baseSalary: "", bonus: "", deduction: "", note: "" });

  async function generate() {
    setBusy("generate");
    const result = await generatePayroll({ year, month });
    setBusy(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(`Created ${result.created ?? 0} salary record${result.created === 1 ? "" : "s"} for ${monthLabel}`);
    router.refresh();
  }

  async function togglePaid(row: SalaryRow) {
    setBusy(row.id);
    const result = await setSalaryPaid(row.id, row.status !== "PAID");
    setBusy(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(row.status === "PAID" ? `${row.employeeName} marked unpaid` : `${row.employeeName} marked paid`);
    router.refresh();
  }

  async function remove(row: SalaryRow) {
    if (!window.confirm(`Delete ${row.employeeName}'s salary record for ${monthLabel}? The Boss can restore it from the recycle bin.`)) return;
    const result = await deleteSalaryPayment(row.id);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Salary record deleted");
    router.refresh();
  }

  function openEdit(row: SalaryRow) {
    setEditing(row);
    setForm({
      baseSalary: (row.baseSalary / 100).toFixed(2),
      bonus: (row.bonus / 100).toFixed(2),
      deduction: (row.deduction / 100).toFixed(2),
      note: row.note,
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setBusy("save");
    const result = await updateSalaryPayment(editing.id, form);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Salary updated");
    setEditing(null);
    router.refresh();
  }

  const preview =
    Math.round(Number(form.baseSalary || 0) * 100) +
    Math.round(Number(form.bonus || 0) * 100) -
    Math.round(Number(form.deduction || 0) * 100);

  return (
    <div className="mt-8">
      {canEdit && waiting > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sunset/30 bg-sunset/5 p-4">
          <p className="flex items-center gap-2 text-sm">
            <UsersRound className="h-4 w-4 text-sunset" />
            {waiting} employee{waiting === 1 ? " has" : "s have"} no salary record for {monthLabel} yet.
          </p>
          <Button variant="sunset" size="sm" onClick={generate} disabled={busy === "generate"}>
            {busy === "generate" && <Loader2 className="h-4 w-4 animate-spin" />}
            Create salary records
          </Button>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Employee</th>
              <th className="px-5 py-3 text-right">Salary</th>
              <th className="px-5 py-3 text-right">Bonus</th>
              <th className="px-5 py-3 text-right">Deductions</th>
              <th className="px-5 py-3 text-right">Net pay</th>
              <th className="px-5 py-3">Status</th>
              {(canEdit || canDelete) && <th className="px-5 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-5 py-4">
                  <p className="font-medium">{row.employeeName}</p>
                  <p className="text-xs text-muted-foreground">{row.position}</p>
                  {row.note && <p className="mt-1 text-xs italic text-muted-foreground">{row.note}</p>}
                </td>
                <td className="px-5 py-4 text-right tabular-nums">{money(row.baseSalary)}</td>
                <td className="px-5 py-4 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                  {row.bonus ? `+${money(row.bonus)}` : "—"}
                </td>
                <td className="px-5 py-4 text-right tabular-nums text-destructive">{row.deduction ? `−${money(row.deduction)}` : "—"}</td>
                <td className="px-5 py-4 text-right font-semibold tabular-nums">{money(row.netPay)}</td>
                <td className="px-5 py-4">
                  {row.status === "PAID" ? (
                    <Badge variant="success">
                      Paid{row.paidAt ? ` · ${new Date(row.paidAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}
                    </Badge>
                  ) : (
                    <Badge variant="warning">Pending</Badge>
                  )}
                </td>
                {(canEdit || canDelete) && (
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      {canEdit && (
                        <Button size="sm" variant={row.status === "PAID" ? "ghost" : "outline"} onClick={() => togglePaid(row)} disabled={busy === row.id}>
                          {busy === row.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : row.status === "PAID" ? (
                            <Undo2 className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {row.status === "PAID" ? "Undo" : "Mark paid"}
                        </Button>
                      )}
                      {canEdit && row.status !== "PAID" && (
                        <Button size="icon" variant="ghost" onClick={() => openEdit(row)} aria-label={`Edit ${row.employeeName}'s salary`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button size="icon" variant="ghost" onClick={() => remove(row)} aria-label={`Delete ${row.employeeName}'s salary record`}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No salary records for {monthLabel}.{" "}
            {canEdit && waiting === 0 && "Add employees with a monthly salary on the Employees page first."}
          </p>
        )}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.employeeName} — {monthLabel}</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {(["baseSalary", "bonus", "deduction"] as const).map((key) => (
                <div key={key}>
                  <Label className="mb-1.5 block text-xs font-medium">
                    {key === "baseSalary" ? "Salary" : key === "bonus" ? "Bonus" : "Deductions"} (USD)
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form[key]}
                    onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div>
              <Label className="mb-1.5 block text-xs font-medium">Note (optional)</Label>
              <Input placeholder="e.g. Overtime for Angkor group" value={form.note} maxLength={300}
                onChange={(e) => setForm((current) => ({ ...current, note: e.target.value }))} />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-4 py-3">
              <span className="text-sm text-muted-foreground">Net pay</span>
              <span className={preview < 0 ? "font-display text-xl text-destructive" : "font-display text-xl"}>{money(preview)}</span>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={busy === "save" || preview < 0}>
                {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

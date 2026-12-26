"use client";

import { Loader2, RotateCcw, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteForever, emptyRecycleBin, restoreDeletedItem } from "@/lib/actions/recycle-bin";
import type { BinKind } from "@/lib/recycle-bin";
import { cn } from "@/lib/utils";

export interface BinRow {
  id: string;
  kind: BinKind;
  label: string;
  detail: string;
  summary: string;
  deletedByName: string;
  deletedAt: string;
}

function formatWhen(iso: string) {
  const date = new Date(iso);
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  const exact = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
  const relative = days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
  return { relative, exact };
}

export function RecycleBin({ items, kinds }: { items: BinRow[]; kinds: Record<BinKind, string> }) {
  const router = useRouter();
  const [kind, setKind] = useState<BinKind | "">("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<BinKind, number>();
    for (const item of items) map.set(item.kind, (map.get(item.kind) ?? 0) + 1);
    return map;
  }, [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (!kind || item.kind === kind) &&
        (!q || [item.label, item.detail, item.summary, item.deletedByName].some((text) => text.toLowerCase().includes(q)))
    );
  }, [items, kind, query]);

  async function restore(item: BinRow) {
    setBusy(item.id);
    const result = await restoreDeletedItem(item.id);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Restored");
    router.refresh();
  }

  async function remove(item: BinRow) {
    if (!window.confirm(`Delete "${item.label}" for good? It can't be restored after this.`)) return;
    setBusy(item.id);
    const result = await deleteForever(item.id);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Deleted for good");
    router.refresh();
  }

  async function emptyBin() {
    if (!window.confirm(`Delete all ${items.length} items in the recycle bin for good? None of them can be restored after this.`)) return;
    setBusy("all");
    const result = await emptyRecycleBin();
    setBusy(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Recycle bin emptied");
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <Trash2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <p className="mt-3 font-medium">The recycle bin is empty</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Tours, places, employees, salary records and anything else deleted in the admin area will appear here.
        </p>
      </div>
    );
  }

  const actionButtons = (item: BinRow) => (
    <>
      <Button size="sm" onClick={() => restore(item)} disabled={busy !== null}>
        {busy === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Restore
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => remove(item)}
        disabled={busy !== null}
        className="text-destructive hover:text-destructive"
        aria-label={`Delete ${item.label} for good`}
      >
        <Trash2 className="h-3.5 w-3.5" /> Delete forever
      </Button>
    </>
  );

  return (
    <div className="mt-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 lg:flex-row lg:items-center">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-lg border border-input bg-background px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search deleted items…"
            aria-label="Search deleted items"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <Button variant="outline" onClick={emptyBin} disabled={busy !== null} className="h-11 text-destructive hover:text-destructive">
          {busy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Empty recycle bin
        </Button>
      </div>

      {/* Type filter */}
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by type">
        {[["", "All", items.length] as const, ...(Object.keys(kinds) as BinKind[]).filter((key) => counts.has(key)).map((key) => [key, kinds[key], counts.get(key) ?? 0] as const)].map(
          ([value, label, count]) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => setKind(value)}
              aria-pressed={kind === value}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                kind === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-secondary"
              )}
            >
              {label} <span className={kind === value ? "text-primary-foreground/80" : "text-muted-foreground"}>{count}</span>
            </button>
          )
        )}
      </div>

      {/* Phones: cards */}
      <ul className="mt-4 space-y-3 md:hidden">
        {visible.map((item) => {
          const when = formatWhen(item.deletedAt);
          return (
            <li key={item.id} className="rounded-2xl border border-border bg-card p-4">
              <Badge variant="outline">{kinds[item.kind]}</Badge>
              <p className="mt-2 font-medium">{item.label}</p>
              {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
              {item.summary && <p className="mt-1 text-xs text-muted-foreground">Also restores: {item.summary}</p>}
              <p className="mt-2 text-xs text-muted-foreground" title={when.exact}>
                Deleted {when.relative.toLowerCase()} by {item.deletedByName}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">{actionButtons(item)}</div>
            </li>
          );
        })}
      </ul>

      {/* Tablets and up: table */}
      <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-border bg-card md:block">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Deleted by</th>
              <th className="px-4 py-3">Deleted</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((item) => {
              const when = formatWhen(item.deletedAt);
              return (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <Badge variant="outline">{kinds[item.kind]}</Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-medium">{item.label}</p>
                    {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
                    {item.summary && <p className="mt-0.5 text-xs text-muted-foreground">Also restores: {item.summary}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">{item.deletedByName}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground" title={when.exact}>
                    {when.relative}
                    <span className="block text-xs">{when.exact}</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-1">{actionButtons(item)}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {visible.length === 0 && <p className="mt-4 text-center text-sm text-muted-foreground">No deleted items match.</p>}
    </div>
  );
}

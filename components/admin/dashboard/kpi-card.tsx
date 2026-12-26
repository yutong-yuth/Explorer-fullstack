import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A tiny trend line, drawn as plain SVG on the server (no chart library needed). */
function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const width = 120;
  const height = 36;
  const max = Math.max(...values, 1);
  const points = values.map((value, i) => [(i / (values.length - 1)) * width, height - 3 - (value / max) * (height - 6)] as const);
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={cn("h-9 w-full", className)} aria-hidden="true">
      <path d={area} fill="currentColor" opacity={0.12} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** "+12%" / "−8%" against the previous period, or "New" when there was nothing before. */
export function Delta({ current, previous, previousLabel }: { current: number; previous: number; previousLabel: string }) {
  if (current === 0 && previous === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Minus className="h-3.5 w-3.5" aria-hidden="true" /> No change vs {previousLabel}
      </span>
    );
  }
  if (previous === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs">
        <span className="rounded-full bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">New</span>
        <span className="text-muted-foreground">none in {previousLabel}</span>
      </span>
    );
  }
  const change = (current - previous) / previous;
  const up = change >= 0;
  const Icon = Math.abs(change) < 0.005 ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const percent = Math.abs(change * 100);
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums",
          up ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-rose-500/10 text-rose-700 dark:text-rose-400"
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="sr-only">{up ? "Up" : "Down"} </span>
        {percent >= 100 ? Math.round(percent) : percent.toFixed(1).replace(/\.0$/, "")}%
      </span>
      <span className="text-muted-foreground">vs {previousLabel}</span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  delta,
  series,
  footer,
  tone = "primary",
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  delta?: ReactNode;
  series?: number[];
  footer?: ReactNode;
  tone?: "primary" | "sunset" | "sky" | "sand";
}) {
  const tones = {
    primary: { chip: "bg-primary/10 text-primary", line: "text-primary" },
    sunset: { chip: "bg-sunset/10 text-sunset", line: "text-sunset" },
    sky: { chip: "bg-sky-500/10 text-sky-600 dark:text-sky-400", line: "text-sky-500" },
    sand: { chip: "bg-sand/15 text-[hsl(39_60%_36%)] dark:text-sand", line: "text-[hsl(39_80%_48%)]" },
  }[tone];

  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", tones.chip)}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-1 truncate font-display text-[28px] leading-tight tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {delta && <div className="mt-1.5">{delta}</div>}
      {series && series.length > 1 && <Sparkline values={series} className={cn("mt-3", tones.line)} />}
      {footer && (
        <div className="mt-auto pt-3">
          <div className="border-t border-border pt-3 text-xs text-muted-foreground">{footer}</div>
        </div>
      )}
    </div>
  );
}

import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Dashboard number tile. `accent` fills it with the brand teal. */
export function StatCard({
  label,
  value,
  sub,
  accent,
  icon: Icon,
  tone = "primary",
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
  icon?: LucideIcon;
  tone?: "primary" | "sunset" | "sand";
}) {
  const toneClass = {
    primary: "bg-primary/10 text-primary",
    sunset: "bg-sunset/10 text-sunset",
    sand: "bg-sand/15 text-[hsl(39_43%_40%)] dark:text-sand",
  }[tone];

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border p-5",
        accent
          ? "border-transparent bg-[hsl(180_62%_17%)] text-white shadow-lg shadow-primary/20"
          : "border-border bg-card"
      )}
    >
      {accent && <div aria-hidden="true" className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[hsl(178_63%_28%)] blur-2xl" />}
      <div className="relative flex items-start justify-between gap-3">
        <p className={cn("text-sm font-medium", accent ? "text-white/75" : "text-muted-foreground")}>{label}</p>
        {Icon && (
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", accent ? "bg-white/15 text-white" : toneClass)}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="relative mt-3 font-display text-3xl tracking-tight">{value}</p>
      {sub && <p className={cn("relative mt-1 text-xs", accent ? "text-white/70" : "text-muted-foreground")}>{sub}</p>}
    </div>
  );
}

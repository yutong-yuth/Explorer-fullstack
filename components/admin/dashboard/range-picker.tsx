import Link from "next/link";

import { DASHBOARD_RANGES, type DashboardRangeKey } from "@/lib/queries-dashboard";
import { cn } from "@/lib/utils";

/** 7 days / 30 days / 90 days / 12 months. Lives in the URL (?range=90d), so a view can be bookmarked or shared. */
export function RangePicker({ value }: { value: DashboardRangeKey }) {
  return (
    <nav aria-label="Date range" className="inline-flex rounded-full border border-border bg-card p-1 shadow-sm">
      {DASHBOARD_RANGES.map((range) => (
        <Link
          key={range.key}
          href={range.key === "30d" ? "/admin" : `/admin?range=${range.key}`}
          scroll={false}
          aria-current={value === range.key ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-semibold transition sm:px-3.5",
            value === range.key ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          <span className="sm:hidden">{range.key.toUpperCase()}</span>
          <span className="hidden sm:inline">{range.label}</span>
        </Link>
      ))}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";

type Option = { months: number; label: string };

/**
 * Period length pills (1 / 3 / 6 / 12 months) plus the month the period ends in.
 * Both live in the URL (?period=3&end=2026-12), so every view can be shared or bookmarked.
 */
export function PeriodPicker({
  basePath,
  options,
  months,
  endKey,
  endMonths,
}: {
  basePath: string;
  options: readonly Option[];
  months: number;
  endKey: string;
  endMonths: { key: string; label: string }[];
}) {
  const router = useRouter();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <nav aria-label="Report period" className="inline-flex rounded-full border border-border bg-card p-1">
        {options.map((option) => (
          <Link
            key={option.months}
            href={`${basePath}?period=${option.months}&end=${endKey}`}
            aria-current={option.months === months ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              option.months === months ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </Link>
        ))}
      </nav>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        Ending
        <select
          value={endKey}
          onChange={(event) => router.push(`${basePath}?period=${months}&end=${event.target.value}`)}
          className="h-9 rounded-full border border-border bg-card px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          {endMonths.map((month) => (
            <option key={month.key} value={month.key}>
              {month.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

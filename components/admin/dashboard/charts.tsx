"use client";

import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { STATUS_STYLES } from "@/components/admin/dashboard/status-styles";
import type { TrendPoint } from "@/lib/queries-dashboard";
import { cn } from "@/lib/utils";

const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cents / 100);
const compactMoney = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(cents / 100);

type Series = { key: "revenue" | "bookings"; label: string; data: TrendPoint[]; format: (v: number) => string; axis: (v: number) => string };

/** Revenue / bookings over the chosen range, with the previous period as a dashed line. */
export function PerformanceChart({
  revenue,
  bookings,
  showMoney,
  previousLabel,
}: {
  revenue: TrendPoint[];
  bookings: TrendPoint[];
  showMoney: boolean;
  previousLabel: string;
}) {
  const series: Series[] = [
    ...(showMoney ? [{ key: "revenue" as const, label: "Revenue", data: revenue, format: money, axis: compactMoney }] : []),
    {
      key: "bookings" as const,
      label: "Bookings",
      data: bookings,
      format: (v: number) => `${v} booking${v === 1 ? "" : "s"}`,
      axis: (v: number) => String(v),
    },
  ];
  const [active, setActive] = useState(series[0].key);
  const current = series.find((s) => s.key === active) ?? series[0];
  const gradientId = useId().replace(/:/g, "");
  const hasData = current.data.some((point) => point.current > 0 || point.previous > 0);
  const total = current.data.reduce((sum, point) => sum + point.current, 0);
  const longRange = current.data.length > 14;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {series.length > 1 ? (
          <div role="tablist" aria-label="Chart metric" className="inline-flex rounded-full bg-secondary p-1">
            {series.map((s) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={active === s.key}
                onClick={() => setActive(s.key)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                  active === s.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-sm font-medium text-muted-foreground">{current.label}</span>
        )}
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" /> This period
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-3 border-t-2 border-dashed border-muted-foreground/60" aria-hidden="true" /> {previousLabel}
          </span>
        </div>
      </div>

      <div className="relative mt-4 h-[280px]" role="img" aria-label={`${current.label} chart: ${current.format(total)} in this period.`}>
        {!hasData && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <p className="rounded-full bg-card/90 px-4 py-2 text-sm text-muted-foreground ring-1 ring-border">
              No {current.label.toLowerCase()} in this period yet
            </p>
          </div>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={current.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              fontSize={12}
              stroke="hsl(var(--muted-foreground))"
              interval={longRange ? "preserveStartEnd" : 0}
              minTickGap={longRange ? 24 : 4}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={current.key === "revenue" ? 56 : 32}
              fontSize={12}
              stroke="hsl(var(--muted-foreground))"
              allowDecimals={false}
              tickFormatter={current.axis}
            />
            <Tooltip
              cursor={{ stroke: "hsl(var(--muted-foreground))", strokeOpacity: 0.3, strokeWidth: 1 }}
              content={({ active: on, payload }) => {
                if (!on || !payload?.length) return null;
                const point = payload[0].payload as TrendPoint;
                const change = point.previous ? (point.current - point.previous) / point.previous : null;
                return (
                  <div className="min-w-[180px] rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs shadow-lg">
                    <p className="font-medium text-muted-foreground">{point.tooltip}</p>
                    <p className="mt-1 text-base font-semibold text-foreground">{current.format(point.current)}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {previousLabel}: {current.format(point.previous)}
                      {change !== null && (
                        <span className={cn("ml-1 font-medium", change >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                          ({change >= 0 ? "+" : ""}
                          {Math.round(change * 100)}%)
                        </span>
                      )}
                    </p>
                  </div>
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="previous"
              stroke="hsl(var(--muted-foreground))"
              strokeOpacity={0.55}
              strokeDasharray="5 5"
              strokeWidth={1.5}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="current"
              stroke="hsl(var(--primary))"
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "hsl(var(--card))", fill: "hsl(var(--primary))" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* The same numbers for screen readers. */}
      <table className="sr-only">
        <caption>{current.label} per period</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">This period</th>
            <th scope="col">{previousLabel}</th>
          </tr>
        </thead>
        <tbody>
          {current.data.map((point) => (
            <tr key={point.tooltip}>
              <th scope="row">{point.tooltip}</th>
              <td>{current.format(point.current)}</td>
              <td>{current.format(point.previous)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Booking status donut with the total in the middle. The legend is rendered beside it by the page. */
export function StatusDonut({ data }: { data: { status: keyof typeof STATUS_STYLES; count: number }[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const slices = data.filter((item) => item.count > 0);

  return (
    <div
      className="relative mx-auto h-[180px] w-[180px] shrink-0"
      role="img"
      aria-label={`Booking status: ${data.map((item) => `${item.count} ${STATUS_STYLES[item.status].label.toLowerCase()}`).join(", ")}.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={total ? slices : [{ status: "NONE", count: 1 }]}
            dataKey="count"
            nameKey="status"
            innerRadius={62}
            outerRadius={84}
            paddingAngle={slices.length > 1 ? 3 : 0}
            cornerRadius={slices.length > 1 ? 4 : 0}
            stroke="none"
            isAnimationActive={total > 0}
          >
            {(total ? slices : [{ status: "NONE" }]).map((item) => (
              <Cell
                key={item.status}
                fill={item.status === "NONE" ? "hsl(var(--secondary))" : STATUS_STYLES[item.status as keyof typeof STATUS_STYLES].color}
              />
            ))}
          </Pie>
          {total > 0 && (
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0].payload as { status: keyof typeof STATUS_STYLES; count: number };
                return (
                  <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-lg">
                    <span className="font-semibold">{STATUS_STYLES[item.status].label}</span>: {item.count} (
                    {Math.round((item.count / total) * 100)}%)
                  </div>
                );
              }}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl leading-none tracking-tight">{total}</span>
        <span className="mt-1 text-xs text-muted-foreground">{total === 1 ? "booking" : "bookings"}</span>
      </div>
    </div>
  );
}

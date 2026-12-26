"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const TEAL = "#114B4E";
const SUNSET = "#E85D3D";

const axisProps = { fontSize: 12, stroke: "hsl(var(--muted-foreground))", tickLine: false, axisLine: false } as const;

function ChartTooltip({
  active,
  payload,
  label,
  format,
  name,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  format: (value: number) => string;
  name: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{label}</p>
      <p className="mt-0.5 text-muted-foreground">
        {name}: <span className="font-semibold text-foreground">{format(payload[0].value)}</span>
      </p>
    </div>
  );
}

const money = (dollars: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(dollars);

/** Bookings per month (one series, so no legend). */
export function MonthlyBookingsChart({ data }: { data: { month: string; bookings: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="month" {...axisProps} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "hsl(var(--secondary))" }}
          content={<ChartTooltip name="Bookings" format={(v) => String(v)} />}
        />
        <Bar dataKey="bookings" fill={TEAL} radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Paid revenue per month in dollars (separate chart: different scale from bookings). */
export function MonthlyRevenueChart({ data }: { data: { month: string; revenue: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="month" {...axisProps} />
        <YAxis {...axisProps} tickFormatter={(v: number) => money(v)} width={64} />
        <Tooltip
          cursor={{ fill: "hsl(var(--secondary))" }}
          content={<ChartTooltip name="Paid revenue" format={money} />}
        />
        <Bar dataKey="revenue" fill={SUNSET} radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}

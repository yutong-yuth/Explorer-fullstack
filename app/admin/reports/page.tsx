import { FileText } from "lucide-react";
import Link from "next/link";

import { PeriodPicker } from "@/components/admin/period-picker";
import { MonthlyBookingsChart, MonthlyRevenueChart } from "@/components/admin/report-charts";
import { Button } from "@/components/ui/button";
import { requirePageAccess } from "@/lib/permissions";
import { getPeriodReport, getReportMonths, PERIOD_OPTIONS, periodQuery, resolvePeriod } from "@/lib/queries-reports";
import { cn, formatCurrency } from "@/lib/utils";

import { DownloadCsvButton } from "./download-csv-button";

export const metadata = { title: "Booking records" };
export const dynamic = "force-dynamic";

function change(current: number, previous: number, previousLabel: string) {
  if (previous === 0) return current > 0 ? `New vs ${previousLabel}` : `Same as ${previousLabel}`;
  const percent = Math.round(((current - previous) / previous) * 100);
  return `${percent >= 0 ? "+" : ""}${percent}% vs ${previousLabel}`;
}

function SummaryTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export default async function BookingRecordsPage({ searchParams }: { searchParams: { period?: string; end?: string } }) {
  await requirePageAccess("reports");
  const endMonths = await getReportMonths();
  const period = resolvePeriod(searchParams, endMonths);
  const data = await getPeriodReport(period);

  const byDay = period.granularity === "day";
  const unit = byDay ? "day" : "month";
  const previousLabel = period.months === 1 ? "previous month" : period.months === 12 ? "previous year" : `previous ${period.months} months`;
  const chartData = data.records.map((r) => ({ month: r.label, bookings: r.bookings, revenue: Math.round(r.revenue / 100) }));
  const hasBookings = data.totals.bookings + data.totals.cancelled > 0;
  const maxCountry = data.topCountries[0]?.bookings ?? 0;
  // A month has ~30 day rows; only list the days that had activity.
  const tableRows = byDay ? data.records.filter((r) => r.bookings + r.cancelled > 0) : data.records;

  const csvRows: (string | number)[][] = [
    [byDay ? "Day" : "Month", "Bookings", "Cancelled", "Travelers", "Paid revenue (USD)", "Top countries"],
    ...data.records.map((r) => [
      r.label,
      r.bookings,
      r.cancelled,
      r.travelers,
      (r.revenue / 100).toFixed(2),
      r.topCountries.map((c) => `${c.country} (${c.bookings})`).join("; "),
    ]),
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Booking records</h1>
          <p className="mt-1 text-muted-foreground">
            {period.label}, by the date each booking was made.
          </p>
        </div>
        <Button asChild>
          <Link href={`/admin/reports/invoice?${periodQuery(period)}`}>
            <FileText className="h-4 w-4" aria-hidden="true" /> Invoice for {period.label}
          </Link>
        </Button>
      </div>

      <PeriodPicker basePath="/admin/reports" options={PERIOD_OPTIONS} months={period.months} endKey={period.endKey} endMonths={endMonths} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile label="Bookings" value={String(data.totals.bookings)} sub={change(data.totals.bookings, data.previous.bookings, previousLabel)} />
        <SummaryTile label="Paid revenue" value={formatCurrency(data.totals.revenue)} sub={change(data.totals.revenue, data.previous.revenue, previousLabel)} />
        <SummaryTile label="Travelers" value={String(data.totals.travelers)} sub={data.busiest ? `Busiest ${unit}: ${data.busiest}` : undefined} />
        <SummaryTile label="Cancelled bookings" value={String(data.totals.cancelled)} sub="Not counted in bookings" />
      </div>

      {!hasBookings ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center text-muted-foreground">
          No bookings were made in {period.label}.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-lg">Bookings per {unit}</h2>
              <div className="mt-4">
                <MonthlyBookingsChart data={chartData} />
              </div>
            </section>
            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-lg">Paid revenue per {unit}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">What customers paid. Your costs are not included, so this is not profit.</p>
              <div className="mt-3">
                <MonthlyRevenueChart data={chartData} />
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="rounded-2xl border border-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-4 px-6 pt-6">
                <div>
                  <h2 className="font-display text-lg">{byDay ? "Day by day" : "Month by month"}</h2>
                  {byDay && <p className="mt-0.5 text-xs text-muted-foreground">Only days with bookings are listed.</p>}
                </div>
                <DownloadCsvButton filename={`booking-records-${period.months}m-to-${period.endKey}.csv`} rows={csvRows} />
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-6 py-3">{byDay ? "Day" : "Month"}</th>
                      <th className="px-4 py-3 text-right">Bookings</th>
                      <th className="px-4 py-3 text-right">Travelers</th>
                      <th className="px-4 py-3 text-right">Paid revenue</th>
                      <th className="px-6 py-3">Top countries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {tableRows.map((r) => (
                      <tr key={r.label} className={r.bookings === 0 && r.cancelled === 0 ? "text-muted-foreground" : undefined}>
                        <td className="px-6 py-3 font-medium">{r.label}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {r.bookings}
                          {r.cancelled > 0 && <span className="ml-1 text-xs text-muted-foreground">(+{r.cancelled} cancelled)</span>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.travelers}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(r.revenue)}</td>
                        <td className="px-6 py-3">
                          {r.topCountries.length ? (
                            <div className="flex flex-wrap gap-1.5">
                              {r.topCountries.map((c, index) => (
                                <span
                                  key={c.country}
                                  className={cn(
                                    "rounded-full px-2.5 py-0.5 text-xs",
                                    index === 0 ? "bg-primary/10 font-medium text-primary" : "bg-secondary text-foreground"
                                  )}
                                >
                                  {c.country} · {c.bookings}
                                </span>
                              ))}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-border font-semibold">
                    <tr>
                      <td className="px-6 py-3">Total</td>
                      <td className="px-4 py-3 text-right tabular-nums">{data.totals.bookings}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{data.totals.travelers}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(data.totals.revenue)}</td>
                      <td className="px-6 py-3" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-lg">Most-booked countries</h2>
              {data.topCountries.length ? (
                <ol className="mt-5 space-y-4">
                  {data.topCountries.map((c, index) => (
                    <li key={c.country}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">
                          <span className="mr-2 text-muted-foreground tabular-nums">{index + 1}.</span>
                          {c.country}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {c.bookings} {c.bookings === 1 ? "booking" : "bookings"}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(c.bookings / maxCountry) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-5 text-sm text-muted-foreground">Only cancelled bookings in this period.</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

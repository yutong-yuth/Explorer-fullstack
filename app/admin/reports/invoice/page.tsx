import { format } from "date-fns";
import Link from "next/link";

import { PeriodPicker } from "@/components/admin/period-picker";
import { InvoiceFootnote, InvoiceLetterhead, InvoiceMeta, InvoiceSheet } from "@/components/invoice/invoice-parts";
import { PrintInvoiceButton } from "@/components/invoice/print-button";
import { requirePageAccess } from "@/lib/permissions";
import { getPeriodInvoice, getReportMonths, PERIOD_OPTIONS, periodQuery, resolvePeriod } from "@/lib/queries-reports";
import { formatCurrencyExact as formatCurrency } from "@/lib/utils";

import { DownloadCsvButton } from "../download-csv-button";

export const metadata = { title: "Sales invoice" };
export const dynamic = "force-dynamic";

function SummaryFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-secondary/60 px-4 py-3 print:border print:border-neutral-300 print:bg-white">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/**
 * Sales invoice for a period: every paid booking made in that period, with
 * totals. Unpaid and refunded bookings are left out and summarised underneath.
 */
export default async function PeriodInvoicePage({ searchParams }: { searchParams: { period?: string; end?: string } }) {
  await requirePageAccess("reports");
  const endMonths = await getReportMonths();
  const period = resolvePeriod(searchParams, endMonths);
  const invoice = await getPeriodInvoice(period);
  const lastDay = new Date(period.end.getTime() - 1);
  const invoiceNumber = `INV-${period.endKey}-${period.months}M`;

  const csvRows: (string | number)[][] = [
    ["Booked on", "Reference", "Customer", "Tour", "Departure", "Travelers", "Payment method", "Amount (USD)"],
    ...invoice.lines.map((line) => [
      format(line.bookedOn, "yyyy-MM-dd"),
      line.reference,
      line.customer,
      line.tour,
      format(line.departure, "yyyy-MM-dd"),
      line.travelers,
      line.method,
      (line.amount / 100).toFixed(2),
    ]),
    ["", "", "", "", "Total", invoice.totals.travelers, "", (invoice.totals.amount / 100).toFixed(2)],
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href={`/admin/reports?${periodQuery(period)}`} className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to booking records
          </Link>
          <div className="flex flex-wrap gap-2">
            <DownloadCsvButton filename={`sales-invoice-${period.months}m-to-${period.endKey}.csv`} rows={csvRows} />
            <PrintInvoiceButton />
          </div>
        </div>
        <PeriodPicker basePath="/admin/reports/invoice" options={PERIOD_OPTIONS} months={period.months} endKey={period.endKey} endMonths={endMonths} />
      </div>

      <InvoiceSheet>
        <InvoiceLetterhead title="Sales invoice">
          <InvoiceMeta label="Invoice no." value={invoiceNumber} mono />
          <InvoiceMeta label="Period" value={`${format(period.start, "MMM d, yyyy")} – ${format(lastDay, "MMM d, yyyy")}`} />
          <InvoiceMeta label="Issued" value={format(new Date(), "MMM d, yyyy")} />
        </InvoiceLetterhead>

        <section className="grid grid-cols-2 gap-3 py-6 sm:grid-cols-4">
          <SummaryFigure label="Paid bookings" value={String(invoice.totals.bookings)} />
          <SummaryFigure label="Travelers" value={String(invoice.totals.travelers)} />
          <SummaryFigure label="Paid revenue" value={formatCurrency(invoice.totals.amount)} />
          <SummaryFigure
            label="Average per booking"
            value={invoice.totals.bookings ? formatCurrency(Math.round(invoice.totals.amount / invoice.totals.bookings)) : "—"}
          />
        </section>

        {invoice.lines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            No paid bookings were made in {period.label}.
          </p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            {/* Fits an A4/Letter page when printed: no minimum width, smaller type. */}
            <table className="w-full min-w-[760px] text-sm print:min-w-0 print:text-[11px]">
              <thead className="border-y border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-3 pr-3 font-medium">Booked</th>
                  <th className="px-3 py-3 font-medium">Reference</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Tour</th>
                  <th className="px-3 py-3 text-right font-medium">Travelers</th>
                  <th className="px-3 py-3 font-medium">Method</th>
                  <th className="py-3 pl-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invoice.lines.map((line) => (
                  <tr key={line.id} className="align-top [break-inside:avoid]">
                    <td className="whitespace-nowrap py-3 pr-3 tabular-nums">{format(line.bookedOn, "MMM d, yyyy")}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-xs print:text-[10px]">
                      <Link href={`/admin/bookings/${line.id}/invoice`} className="hover:underline print:no-underline">
                        {line.reference}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium">{line.customer}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p>{line.tour}</p>
                      <p className="text-xs text-muted-foreground print:text-[10px]">
                        Departs {format(line.departure, "MMM d, yyyy")}
                        {line.cancelled && <span className="text-sunset"> · cancelled</span>}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{line.travelers}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{line.method}</td>
                    <td className="whitespace-nowrap py-3 pl-3 text-right tabular-nums">{formatCurrency(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
              {/* Printed once at the end, not repeated at the bottom of every page. */}
              <tfoot className="border-t-2 border-foreground/80 font-semibold print:[display:table-row-group]">
                <tr>
                  <td className="py-3 pr-3" colSpan={4}>
                    Total, {invoice.totals.bookings} paid {invoice.totals.bookings === 1 ? "booking" : "bookings"}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{invoice.totals.travelers}</td>
                  <td className="px-3 py-3" />
                  <td className="py-3 pl-3 text-right text-base tabular-nums print:text-[12px]">{formatCurrency(invoice.totals.amount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {(invoice.unpaid.count > 0 || invoice.refunded.count > 0) && (
          <section className="mt-6 space-y-1 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Not included above</p>
            {invoice.unpaid.count > 0 && (
              <p>
                {invoice.unpaid.count} unpaid {invoice.unpaid.count === 1 ? "booking" : "bookings"} still to collect:{" "}
                <span className="font-medium text-foreground">{formatCurrency(invoice.unpaid.amount)}</span>
              </p>
            )}
            {invoice.refunded.count > 0 && (
              <p>
                {invoice.refunded.count} refunded {invoice.refunded.count === 1 ? "booking" : "bookings"}:{" "}
                <span className="font-medium text-foreground">{formatCurrency(invoice.refunded.amount)}</span>
              </p>
            )}
          </section>
        )}

        <InvoiceFootnote>
          Covers bookings made between {format(period.start, "MMMM d, yyyy")} and {format(lastDay, "MMMM d, yyyy")} that are marked paid. Amounts are what customers paid, before costs, so this is not profit.
        </InvoiceFootnote>
      </InvoiceSheet>
    </div>
  );
}

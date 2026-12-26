import type { BookingStatus, PaymentStatus } from "@prisma/client";
import { format } from "date-fns";

import { companyContact } from "@/lib/site-content";
import { cn, formatCurrencyExact as formatCurrency } from "@/lib/utils";

export type BookingInvoiceData = {
  reference: string;
  issuedAt: Date;
  bookedAt: Date;
  customerName: string;
  customerPhone?: string | null;
  tourTitle: string;
  startDate: Date;
  endDate: Date;
  travelers: number;
  pricePerPerson: number;
  totalPrice: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  /** Amount actually received, when it differs from the total (test payments). */
  amountReceived?: number;
  paymentMethod?: string;
  paidAt?: Date | null;
  /** Bakong test mode: a tiny payment that does not settle the booking. */
  testPayment?: boolean;
};

const STATUS_STYLE: Record<PaymentStatus, { label: string; className: string }> = {
  PAID: { label: "Paid", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300" },
  UNPAID: { label: "Payment due", className: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300" },
  REFUNDED: { label: "Refunded", className: "bg-secondary text-muted-foreground ring-border" },
};

const CANCELLED_STYLE = { label: "Cancelled", className: "bg-sunset/10 text-sunset ring-sunset/20" };

function Divider() {
  return <hr className="my-4 border-0 border-t border-dashed border-border print:my-2.5 print:border-neutral-400" />;
}

function Row({ label, value, strong = false, mono = false }: { label: string; value: React.ReactNode; strong?: boolean; mono?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong && "text-base font-semibold print:text-[12px]")}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className={cn("text-right tabular-nums", mono && "font-mono text-xs print:text-[9px]")}>{value}</dd>
    </div>
  );
}

/**
 * One booking's invoice as a compact receipt-style slip. Shared by the customer
 * account and the admin bookings page. Prints on a small page (see `@page receipt`
 * in globals.css), not A4.
 */
export function BookingInvoice({ data, footnote }: { data: BookingInvoiceData; footnote: React.ReactNode }) {
  // A cancelled booking that was never paid owes nothing.
  const voided = data.status === "CANCELLED" && data.paymentStatus === "UNPAID";
  const status = voided ? CANCELLED_STYLE : STATUS_STYLE[data.paymentStatus];
  const received = data.amountReceived ?? data.totalPrice;
  const balance =
    voided
      ? 0
      : data.paymentStatus === "UNPAID"
      ? data.totalPrice
      : data.paymentStatus === "PAID" && data.testPayment
        ? Math.max(0, data.totalPrice - received)
        : 0;

  return (
    <article className="invoice-receipt mx-auto w-full max-w-sm rounded-2xl border border-border bg-card px-6 py-7 text-sm text-foreground shadow-sm print:max-w-none print:rounded-none print:border-0 print:bg-white print:p-0 print:text-[10px] print:text-black print:shadow-none">
      <header className="text-center">
        <p className="text-xl font-semibold tracking-tight print:text-[15px]">
          Expl<span className="text-sunset">o</span>rer
        </p>
        <p className="mt-1 text-xs text-muted-foreground print:text-[8.5px]">{companyContact.address}</p>
        <p className="text-xs text-muted-foreground print:text-[8.5px]">
          {companyContact.email} · {companyContact.phone}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2 print:mt-3">
          <h1 className="text-xs font-semibold uppercase tracking-[0.2em] print:text-[9px]">Invoice</h1>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset print:text-[8.5px]", status.className)}>
            {status.label}
          </span>
        </div>
      </header>

      <Divider />
      <dl className="space-y-1.5 print:space-y-1">
        <Row label="Invoice no." value={data.reference} mono />
        <Row label="Issued" value={format(data.issuedAt, "MMM d, yyyy")} />
        <Row label="Booked" value={format(data.bookedAt, "MMM d, yyyy")} />
      </dl>

      <Divider />
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground print:text-[8.5px]">Billed to</p>
        <p className="mt-1 font-medium">{data.customerName}</p>
        {data.customerPhone && <p className="text-muted-foreground">{data.customerPhone}</p>}
      </div>

      <Divider />
      <div>
        <p className="font-medium leading-snug">{data.tourTitle}</p>
        <p className="mt-0.5 text-xs text-muted-foreground print:text-[8.5px]">
          {format(data.startDate, "MMM d")} – {format(data.endDate, "MMM d, yyyy")}
        </p>
        <div className="mt-2 flex items-baseline justify-between gap-4 print:mt-1.5">
          <span className="text-muted-foreground">
            {data.travelers} {data.travelers === 1 ? "traveler" : "travelers"} × {formatCurrency(data.pricePerPerson)}
          </span>
          <span className="tabular-nums">{formatCurrency(data.totalPrice)}</span>
        </div>
      </div>

      <Divider />
      <dl className="space-y-1.5 print:space-y-1">
        <Row label="Total" value={formatCurrency(data.totalPrice)} />
        {data.paymentStatus === "PAID" && <Row label={data.testPayment ? "Test payment" : "Paid"} value={`−${formatCurrency(received)}`} />}
        {data.paymentStatus === "REFUNDED" && <Row label="Refunded" value={formatCurrency(data.totalPrice)} />}
        <div className="pt-1">
          <Row label={data.paymentStatus === "UNPAID" && !voided ? "Amount due" : "Balance"} value={formatCurrency(balance)} strong />
        </div>
      </dl>
      {data.testPayment && <p className="mt-2 text-xs text-amber-700">Test mode: this small payment does not settle a real booking.</p>}

      {(data.paymentStatus === "PAID" || data.status === "CANCELLED") && (
        <>
          <Divider />
          <dl className="space-y-1.5 print:space-y-1">
            {data.paymentStatus === "PAID" && <Row label="Paid by" value={data.paymentMethod ?? "—"} />}
            {data.paymentStatus === "PAID" && data.paidAt && <Row label="Received" value={format(data.paidAt, "MMM d, yyyy")} />}
            {data.status === "CANCELLED" && <Row label="Booking" value={<span className="font-medium text-sunset">Cancelled</span>} />}
          </dl>
        </>
      )}

      <Divider />
      <p className="text-center text-xs leading-relaxed text-muted-foreground print:text-[8.5px]">{footnote}</p>
    </article>
  );
}

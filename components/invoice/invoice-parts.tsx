import { companyContact } from "@/lib/site-content";
import { cn } from "@/lib/utils";

/** Company block + document title, shared by booking and period invoices. */
export function InvoiceLetterhead({
  title,
  children,
}: {
  title: string;
  /** Right-hand column: reference numbers, dates. */
  children: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
      <div>
        <p className="text-lg font-semibold tracking-tight">
          Expl<span className="text-sunset">o</span>rer
        </p>
        <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
          <p>{companyContact.address}</p>
          <p>
            {companyContact.email} · {companyContact.phone}
          </p>
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">{title}</h1>
      </div>
      <div className="space-y-1 text-right text-sm">{children}</div>
    </header>
  );
}

export function InvoiceMeta({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <p>
      <span className="text-muted-foreground">{label} </span>
      <span className={cn("font-medium", mono && "font-mono")}>{value}</span>
    </p>
  );
}

export function InvoiceFootnote({ children }: { children: React.ReactNode }) {
  return <footer className="mt-10 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">{children}</footer>;
}

/** The paper itself: a card on screen, plain page when printed. */
export function InvoiceSheet({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <article
      className={cn(
        "rounded-2xl border border-border bg-card p-6 text-foreground sm:p-10 print:rounded-none print:border-0 print:bg-white print:p-0 print:text-black",
        className
      )}
    >
      {children}
    </article>
  );
}

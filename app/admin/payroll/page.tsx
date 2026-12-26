import { prisma } from "@/lib/db";
import { requirePageAccess } from "@/lib/permissions";
import { PayrollTable, type SalaryRow } from "./payroll-table";

export const metadata = { title: "Salaries" };

function parseMonth(value: string | undefined) {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const month = match ? Number(match[2]) : now.getMonth() + 1;
  return month >= 1 && month <= 12 && year >= 2000 && year <= 2100 ? { year, month } : { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export default async function PayrollPage({ searchParams }: { searchParams?: { month?: string } }) {
  const access = await requirePageAccess("payroll");
  const { year, month } = parseMonth(searchParams?.month);

  const [payments, waiting] = await Promise.all([
    prisma.salaryPayment.findMany({
      where: { periodYear: year, periodMonth: month },
      include: { employee: { select: { fullName: true, position: true, department: true } } },
      orderBy: { employee: { fullName: "asc" } },
    }),
    prisma.employee.count({
      where: { status: { in: ["ACTIVE", "ON_LEAVE"] }, salaryPayments: { none: { periodYear: year, periodMonth: month } } },
    }),
  ]);

  const rows: SalaryRow[] = payments.map((payment) => ({
    id: payment.id,
    employeeName: payment.employee.fullName,
    position: `${payment.employee.position} · ${payment.employee.department}`,
    baseSalary: payment.baseSalary,
    bonus: payment.bonus,
    deduction: payment.deduction,
    netPay: payment.netPay,
    status: payment.status,
    paidAt: payment.paidAt?.toISOString() ?? null,
    note: payment.note ?? "",
  }));

  const total = rows.reduce((sum, row) => sum + row.netPay, 0);
  const paid = rows.filter((row) => row.status === "PAID").reduce((sum, row) => sum + row.netPay, 0);
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  const monthValue = `${year}-${String(month).padStart(2, "0")}`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Salaries</h1>
          <p className="mt-1 text-muted-foreground">Monthly pay for your employees — {monthLabel}.</p>
        </div>
        <form className="flex items-center gap-2">
          <label htmlFor="month" className="text-sm text-muted-foreground">Month</label>
          <input
            id="month"
            name="month"
            type="month"
            defaultValue={monthValue}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm"
          />
          <button type="submit" className="h-10 rounded-full border border-border px-4 text-sm font-medium hover:bg-secondary">
            Show
          </button>
        </form>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-primary p-5 text-primary-foreground">
          <p className="text-sm text-primary-foreground/80">Total to pay</p>
          <p className="mt-1 font-display text-2xl">{money(total)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Paid</p>
          <p className="mt-1 font-display text-2xl text-emerald-600 dark:text-emerald-400">{money(paid)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Still to pay</p>
          <p className="mt-1 font-display text-2xl">{money(total - paid)}</p>
        </div>
      </div>

      <PayrollTable
        rows={rows}
        year={year}
        month={month}
        monthLabel={monthLabel}
        waiting={waiting}
        canEdit={access.permissions.payroll.edit}
        canDelete={access.permissions.payroll.delete}
      />
    </div>
  );
}

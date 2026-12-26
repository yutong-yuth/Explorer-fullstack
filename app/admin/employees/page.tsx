import { prisma } from "@/lib/db";
import { getIssuedPasswords } from "@/lib/issued-passwords";
import { requirePageAccess } from "@/lib/permissions";
import { staffNumber } from "@/lib/staff-card";
import { EmployeesTable, type EmployeeRow } from "./employees-table";

export const metadata = { title: "Employees" };

export default async function EmployeesPage() {
  const access = await requirePageAccess("employees");
  const showSalary = access.permissions.payroll.view;

  const employees = await prisma.employee.findMany({
    include: { user: { select: { email: true, role: true } }, manager: { select: { id: true, fullName: true } } },
    orderBy: [{ status: "asc" }, { employeeNo: "asc" }],
  });

  // Boss only: work-login passwords the Boss issued (decrypted on the server).
  const issued = access.role === "BOSS"
    ? await getIssuedPasswords(employees.filter((employee) => employee.userId).map((employee) => employee.id))
    : new Map();

  const rows: EmployeeRow[] = employees.map((employee) => ({
    id: employee.id,
    eid: staffNumber(employee.employeeNo),
    fullName: employee.fullName,
    position: employee.position,
    department: employee.department,
    email: employee.email ?? "",
    phone: employee.phone ?? "",
    startDate: employee.startDate.toISOString().slice(0, 10),
    endDate: employee.endDate ? employee.endDate.toISOString().slice(0, 10) : "",
    employmentType: employee.employmentType,
    managerId: employee.managerId ?? "",
    managerName: employee.manager?.fullName ?? "",
    status: employee.status,
    notes: employee.notes ?? "",
    // Salary never leaves the server for roles that may not see it.
    baseSalary: showSalary ? employee.baseSalary : null,
    // Login emails are only sent to the Boss.
    accountEmail: access.role === "BOSS" ? (employee.user?.email ?? "") : "",
    accountRole: employee.user?.role ?? null,
    issuedPassword: issued.get(employee.id) ?? null,
  }));

  const active = employees.filter((employee) => employee.status === "ACTIVE").length;
  const onLeave = employees.filter((employee) => employee.status === "ON_LEAVE").length;
  const monthlyPayroll = employees
    .filter((employee) => employee.status !== "LEFT")
    .reduce((sum, employee) => sum + employee.baseSalary, 0);

  return (
    <div>
      <h1 className="font-display text-3xl">Employees</h1>
      <p className="mt-1 text-muted-foreground">Your team, their jobs and who can sign in to the admin area.</p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Employees" value={String(employees.length)} />
        <Stat label="Active" value={String(active)} />
        <Stat label="On leave" value={String(onLeave)} />
        {showSalary && (
          <Stat
            label="Monthly salaries"
            value={new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(monthlyPayroll / 100)}
            accent
          />
        )}
      </div>

      <EmployeesTable
        employees={rows}
        canEdit={access.permissions.employees.edit}
        canDelete={access.permissions.employees.delete}
        showSalary={showSalary}
        canEditSalary={access.permissions.payroll.edit}
        isBoss={access.role === "BOSS"}
      />
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={accent ? "min-w-0 rounded-2xl bg-primary p-4 text-primary-foreground sm:p-5" : "min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5"}>
      <p className={accent ? "text-sm text-primary-foreground/80" : "text-sm text-muted-foreground"}>{label}</p>
      <p className="mt-1 font-display text-xl sm:text-2xl">{value}</p>
    </div>
  );
}

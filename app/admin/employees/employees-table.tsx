"use client";

import type { EmployeeStatus, EmploymentType, Role } from "@prisma/client";
import { Copy, Eye, EyeOff, IdCard, KeyRound, Loader2, Mail, Pencil, Phone, Plus, Search, Trash2, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteEmployee, resetStaffPassword, saveEmployee } from "@/lib/actions/staff";
import { DEPARTMENT_NAMES, DEPARTMENTS, findPosition } from "@/lib/employee-roles";
import type { IssuedPasswordState } from "@/lib/issued-passwords";

export interface EmployeeRow {
  id: string;
  /** Staff number, e.g. EXP-0001. Assigned by the database, never edited. */
  eid: string;
  fullName: string;
  position: string;
  department: string;
  email: string;
  phone: string;
  startDate: string;
  /** "" while open-ended. */
  endDate: string;
  employmentType: EmploymentType;
  /** "" for no manager. */
  managerId: string;
  managerName: string;
  status: EmployeeStatus;
  notes: string;
  baseSalary: number | null;
  accountEmail: string;
  accountRole: Role | null;
  /** Boss only. */
  issuedPassword: IssuedPasswordState | null;
}

const STATUS: Record<EmployeeStatus, { label: string; variant: "success" | "warning" | "outline" }> = {
  ACTIVE: { label: "Active", variant: "success" },
  ON_LEAVE: { label: "On leave", variant: "warning" },
  LEFT: { label: "Left", variant: "outline" },
};
const EMPLOYMENT_TYPE: Record<EmploymentType, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERN: "Intern",
};
const ROLE_LABEL: Record<Role, string> = { BOSS: "Boss", MANAGER: "Manager", ADMIN: "Admin", STAFF: "Staff", USER: "No access" };

type FormState = Omit<EmployeeRow, "id" | "eid" | "managerName" | "baseSalary" | "accountRole" | "issuedPassword"> & {
  baseSalary: string;
  accountRole: Role;
  accountPassword: string;
};

const blank = (): FormState => ({
  fullName: "",
  position: "",
  department: "",
  email: "",
  phone: "",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  employmentType: "FULL_TIME",
  managerId: "",
  status: "ACTIVE",
  notes: "",
  baseSalary: "",
  accountEmail: "",
  accountRole: "STAFF",
  accountPassword: "",
});

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

/** "2026-01-12" -> "12 Jan 2026". Dates are stored as UTC midnight, so format in UTC. */
function formatDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

/** Length of service from the start date to the end date (or today), e.g. "2 yrs 3 mos". */
function serviceLength(start: string, end: string) {
  const from = new Date(start);
  const to = end ? new Date(end) : new Date();
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  if (months < 0) return "Not started yet";
  if (months === 0) return "Less than a month";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years && `${years} yr${years > 1 ? "s" : ""}`, rest && `${rest} mo${rest > 1 ? "s" : ""}`].filter(Boolean).join(" ");
}

const selectClass = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm";
/** Position dropdown value for "type my own title". */
const OTHER_POSITION = "__other__";

export function EmployeesTable({
  employees,
  canEdit,
  canDelete,
  showSalary,
  canEditSalary,
  isBoss,
}: {
  employees: EmployeeRow[];
  canEdit: boolean;
  canDelete: boolean;
  showSalary: boolean;
  canEditSalary: boolean;
  isBoss: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(blank);
  const [saving, setSaving] = useState(false);
  /** True when the position is typed by hand instead of picked from the list. */
  const [customPosition, setCustomPosition] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [passwordFor, setPasswordFor] = useState<EmployeeRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [passwordSet, setPasswordSet] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [type, setType] = useState<EmploymentType | "">("");
  const [status, setStatus] = useState<EmployeeStatus | "">("");

  const departments = useMemo(
    () => Array.from(new Set(employees.map((employee) => employee.department))).sort((a, b) => a.localeCompare(b)),
    [employees]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return employees.filter((employee) => {
      if (department && employee.department !== department) return false;
      if (type && employee.employmentType !== type) return false;
      if (status && employee.status !== status) return false;
      if (!q) return true;
      return (
        employee.eid.toLowerCase().includes(q) ||
        employee.fullName.toLowerCase().includes(q) ||
        employee.email.toLowerCase().includes(q) ||
        employee.position.toLowerCase().includes(q) ||
        (digits.length >= 3 && employee.phone.replace(/\D/g, "").includes(digits))
      );
    });
  }, [employees, query, department, type, status]);
  const filtered = Boolean(query || department || type || status);

  const viewing = employees.find((employee) => employee.id === viewingId) ?? null;
  const directReports = viewing ? employees.filter((employee) => employee.managerId === viewing.id) : [];

  function openPassword(employee: EmployeeRow) {
    setPasswordFor(employee);
    setNewPassword("");
    setPasswordSet(null);
  }

  function generatePassword() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    // 14 random characters, re-rolled until it has both letters and numbers (the password rule).
    let password = "";
    while (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      const bytes = crypto.getRandomValues(new Uint32Array(14));
      password = Array.from(bytes, (value) => chars[value % chars.length]).join("");
    }
    setNewPassword(password);
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (!passwordFor) return;
    setSaving(true);
    const result = await resetStaffPassword(passwordFor.id, newPassword);
    setSaving(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setPasswordSet(newPassword);
    toast.success("Password changed");
    router.refresh();
  }

  function openCreate() {
    setEditing(null);
    setForm(blank());
    setCustomPosition(false);
    setOpen(true);
  }

  function openEdit(employee: EmployeeRow) {
    setViewingId(null);
    setEditing(employee);
    const { id: _id, eid: _eid, managerName: _manager, issuedPassword: _issued, ...fields } = employee;
    // A listed position (any letter case) snaps to the list and its department.
    const listed = findPosition(employee.position);
    setCustomPosition(!listed);
    setForm({
      ...fields,
      position: listed?.position ?? employee.position,
      department: listed?.department ?? (DEPARTMENT_NAMES.includes(employee.department) ? employee.department : ""),
      baseSalary: employee.baseSalary === null ? "" : (employee.baseSalary / 100).toFixed(2),
      accountRole: employee.accountRole && employee.accountRole !== "USER" ? employee.accountRole : "STAFF",
      accountPassword: "",
    });
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const { baseSalary, accountEmail, accountRole, accountPassword, ...rest } = form;
    const result = await saveEmployee(editing?.id ?? null, {
      ...rest,
      ...(canEditSalary ? { baseSalary: baseSalary || "0" } : {}),
      ...(isBoss ? { accountEmail, accountRole, accountPassword } : {}),
    });
    setSaving(false);
    if (!result.success) {
      toast.error(result.error);
      router.refresh();
      return;
    }
    toast.success(editing ? "Employee updated" : "Employee added");
    setOpen(false);
    router.refresh();
  }

  async function remove(employee: EmployeeRow) {
    if (!window.confirm(`Delete ${employee.fullName} (${employee.eid})? Their salary, time off and attendance records go with them and they lose admin access. The Boss can restore it from the recycle bin.`)) return;
    const result = await deleteEmployee(employee.id);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Employee deleted");
    setViewingId(null);
    router.refresh();
  }

  function clearFilters() {
    setQuery("");
    setDepartment("");
    setType("");
    setStatus("");
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));
  // Anyone except the person being edited; people who left only if already chosen.
  const managerOptions = employees.filter(
    (employee) => employee.id !== editing?.id && (employee.status !== "LEFT" || employee.id === form.managerId)
  );

  return (
    <div className="mt-8">
      {/* Toolbar: search, filters, add */}
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,170px))_auto]">
        <label className="flex h-11 items-center gap-2 rounded-lg border border-input bg-background px-3 sm:col-span-2 lg:col-span-1">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search EID, name, phone…" title="Search by EID, name, phone or email"
            aria-label="Search employees"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department" className={selectClass}>
          <option value="">All departments</option>
          {departments.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value as EmploymentType | "")} aria-label="Employment type" className={selectClass}>
          <option value="">All types</option>
          {Object.entries(EMPLOYMENT_TYPE).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as EmployeeStatus | "")} aria-label="Status" className={selectClass}>
          <option value="">All statuses</option>
          {Object.entries(STATUS).map(([value, { label }]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        {canEdit && (
          <Button onClick={openCreate} className="h-11 sm:col-span-2 lg:col-span-1">
            <Plus className="h-4 w-4" /> Add employee
          </Button>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <p>
          {filtered ? `Showing ${visible.length} of ${employees.length} employees` : `${employees.length} employees`}
        </p>
        {filtered && (
          <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 py-1.5 font-medium text-primary hover:underline">
            <X className="h-3.5 w-3.5" /> Clear filters
          </button>
        )}
      </div>

      {/* Phones: one card per employee */}
      <ul className="mt-3 space-y-3 md:hidden">
        {visible.map((employee) => (
          <li key={employee.id} className={employee.status === "LEFT" ? "opacity-60" : undefined}>
            <button
              type="button"
              onClick={() => setViewingId(employee.id)}
              className="w-full rounded-2xl border border-border bg-card p-4 text-left transition hover:border-foreground/20"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">{employee.eid}</p>
                  <p className="mt-0.5 font-medium">{employee.fullName}</p>
                  <p className="text-xs text-muted-foreground">{employee.position} · {employee.department}</p>
                </div>
                <Badge variant={STATUS[employee.status].variant}>{STATUS[employee.status].label}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>{EMPLOYMENT_TYPE[employee.employmentType]}</span>
                {employee.phone && <span>{employee.phone}</span>}
                <span>Since {formatDate(employee.startDate)}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>

      {/* Tablets and up: the full directory table */}
      <div className="mt-3 hidden overflow-x-auto rounded-2xl border border-border bg-card md:block">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">EID</th>
              <th className="px-4 py-3">Employee name</th>
              <th className="px-4 py-3">Position</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Start date</th>
              <th className="px-4 py-3">Status</th>
              {showSalary && <th className="px-4 py-3 text-right">Monthly salary</th>}
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((employee) => (
              <tr key={employee.id} className={employee.status === "LEFT" ? "opacity-60" : undefined}>
                <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs">{employee.eid}</td>
                <td className="px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => setViewingId(employee.id)}
                    className="text-left font-medium hover:text-primary hover:underline"
                  >
                    {employee.fullName}
                  </button>
                  {employee.accountRole && employee.accountRole !== "USER" && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <KeyRound className="h-3 w-3 text-primary" aria-hidden="true" /> {ROLE_LABEL[employee.accountRole]} access
                    </p>
                  )}
                </td>
                <td className="px-4 py-3.5 text-muted-foreground">{employee.position}</td>
                <td className="px-4 py-3.5 text-muted-foreground">{employee.department}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">{EMPLOYMENT_TYPE[employee.employmentType]}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                  {employee.phone ? <a href={`tel:${employee.phone.replace(/[^+\d]/g, "")}`} className="hover:text-foreground">{employee.phone}</a> : "—"}
                </td>
                <td className="max-w-[200px] px-4 py-3.5 text-muted-foreground">
                  {employee.email ? (
                    <a href={`mailto:${employee.email}`} className="block truncate hover:text-foreground" title={employee.email}>{employee.email}</a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">{formatDate(employee.startDate)}</td>
                <td className="px-4 py-3.5">
                  <Badge variant={STATUS[employee.status].variant}>{STATUS[employee.status].label}</Badge>
                </td>
                {showSalary && (
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums">{money(employee.baseSalary ?? 0)}</td>
                )}
                <td className="px-4 py-3.5">
                  <div className="flex justify-end gap-0.5">
                    <Button size="icon" variant="ghost" className="h-9 w-9" asChild>
                      <Link href={`/admin/employees/${employee.id}/card`} aria-label={`ID card for ${employee.fullName}`} title="ID card">
                        <IdCard className="h-4 w-4" />
                      </Link>
                    </Button>
                    {canEdit && (
                      <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(employee)} aria-label={`Edit ${employee.fullName}`} title="Edit">
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => remove(employee)} aria-label={`Delete ${employee.fullName}`} title="Delete">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="p-10 text-center text-sm text-muted-foreground">{filtered ? "No employees match these filters." : "No employees yet."}</p>
        )}
      </div>
      {visible.length === 0 && (
        <p className="mt-3 rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground md:hidden">
          {filtered ? "No employees match these filters." : "No employees yet."}
        </p>
      )}

      {/* Employee profile */}
      <Dialog open={Boolean(viewing)} onOpenChange={(isOpen) => !isOpen && setViewingId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {viewing && (
            <>
              <DialogHeader>
                <p className="font-mono text-xs text-muted-foreground">{viewing.eid}</p>
                <DialogTitle className="text-xl">{viewing.fullName}</DialogTitle>
                <p className="text-sm text-muted-foreground">{viewing.position} · {viewing.department}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge variant={STATUS[viewing.status].variant}>{STATUS[viewing.status].label}</Badge>
                  <Badge variant="outline">{EMPLOYMENT_TYPE[viewing.employmentType]}</Badge>
                </div>
              </DialogHeader>

              <ProfileSection title="Contact">
                <ProfileItem label="Phone">
                  {viewing.phone ? (
                    <a href={`tel:${viewing.phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
                      <Phone className="h-3.5 w-3.5" /> {viewing.phone}
                    </a>
                  ) : "—"}
                </ProfileItem>
                <ProfileItem label="Work email">
                  {viewing.email ? (
                    <a href={`mailto:${viewing.email}`} className="inline-flex min-w-0 items-center gap-1.5 break-all text-primary hover:underline">
                      <Mail className="h-3.5 w-3.5 shrink-0" /> {viewing.email}
                    </a>
                  ) : "—"}
                </ProfileItem>
              </ProfileSection>

              <ProfileSection title="Employment">
                <ProfileItem label="Employment type">{EMPLOYMENT_TYPE[viewing.employmentType]}</ProfileItem>
                <ProfileItem label="Reports to">
                  {viewing.managerId ? (
                    <button type="button" onClick={() => setViewingId(viewing.managerId)} className="text-left text-primary hover:underline">
                      {viewing.managerName}
                    </button>
                  ) : "—"}
                </ProfileItem>
                <ProfileItem label="Start date">{formatDate(viewing.startDate)}</ProfileItem>
                <ProfileItem label={viewing.status === "LEFT" ? "Last working day" : "End date"}>
                  {viewing.endDate ? formatDate(viewing.endDate) : "Open-ended"}
                </ProfileItem>
                <ProfileItem label="Length of service">{serviceLength(viewing.startDate, viewing.endDate)}</ProfileItem>
                {showSalary && <ProfileItem label="Monthly salary">{money(viewing.baseSalary ?? 0)}</ProfileItem>}
                <ProfileItem label="Direct reports" wide>
                  {directReports.length === 0 ? (
                    "None"
                  ) : (
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {directReports.map((report) => (
                        <button key={report.id} type="button" onClick={() => setViewingId(report.id)} className="text-primary hover:underline">
                          {report.fullName}
                        </button>
                      ))}
                    </span>
                  )}
                </ProfileItem>
              </ProfileSection>

              <ProfileSection title="Admin access">
                {viewing.accountRole && viewing.accountRole !== "USER" ? (
                  <>
                    <ProfileItem label="Role">
                      <span className="inline-flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5 text-primary" /> {ROLE_LABEL[viewing.accountRole]}</span>
                    </ProfileItem>
                    {viewing.accountEmail && (
                      <ProfileItem label="Login email">
                        <span className="break-all">{viewing.accountEmail}</span>
                        {isBoss && viewing.issuedPassword && <IssuedPassword value={viewing.issuedPassword} />}
                      </ProfileItem>
                    )}
                  </>
                ) : (
                  <ProfileItem label="Role" wide>No access to the admin area</ProfileItem>
                )}
              </ProfileSection>

              {viewing.notes && (
                <ProfileSection title="Notes">
                  <p className="col-span-2 whitespace-pre-line text-sm text-muted-foreground">{viewing.notes}</p>
                </ProfileSection>
              )}

              <DialogFooter className="flex-wrap gap-2 sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild>
                    <Link href={`/admin/employees/${viewing.id}/card`}><IdCard className="h-4 w-4" /> ID card</Link>
                  </Button>
                  {isBoss && viewing.accountEmail && (
                    <Button variant="outline" onClick={() => openPassword(viewing)}>
                      <KeyRound className="h-4 w-4" /> Password
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {canDelete && (
                    <Button variant="ghost" onClick={() => remove(viewing)} className="text-destructive hover:text-destructive">
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  )}
                  {canEdit && (
                    <Button onClick={() => openEdit(viewing)}>
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add / edit */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.fullName}` : "Add employee"}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {editing ? (
                <>Employee ID <span className="font-mono font-medium text-foreground">{editing.eid}</span></>
              ) : (
                "The employee ID (EID) is assigned automatically when you save."
              )}
            </p>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-5">
            <FormSection title="Basic information">
              <Field label="Full name" className="sm:col-span-2">
                <Input required value={form.fullName} onChange={(e) => set("fullName", e.target.value)} />
              </Field>
              <Field label="Phone">
                <Input type="tel" autoComplete="off" placeholder="+855 12 345 678" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
              </Field>
              <Field label="Work email">
                <Input type="email" autoComplete="off" value={form.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
            </FormSection>

            <FormSection title="Job">
              <Field label="Position" hint={customPosition ? undefined : "Pick the job title; its department is filled in for you."}>
                <select
                  required
                  value={customPosition ? OTHER_POSITION : form.position}
                  onChange={(e) => {
                    if (e.target.value === OTHER_POSITION) {
                      setCustomPosition(true);
                      setForm((current) => ({ ...current, position: "", department: "" }));
                      return;
                    }
                    const listed = findPosition(e.target.value);
                    setCustomPosition(false);
                    setForm((current) => ({ ...current, position: e.target.value, department: listed?.department ?? "" }));
                  }}
                  className={selectClass}
                >
                  <option value="" disabled>Choose a position</option>
                  {DEPARTMENTS.map((group) => (
                    <optgroup key={group.name} label={group.name}>
                      {group.positions.map((position) => (
                        <option key={position} value={position}>{position}</option>
                      ))}
                    </optgroup>
                  ))}
                  <option value={OTHER_POSITION}>Other position…</option>
                </select>
              </Field>
              <Field label="Department" hint={customPosition ? "Choose the department for this position." : "Set automatically from the position."}>
                {customPosition ? (
                  <select required value={form.department} onChange={(e) => set("department", e.target.value)} className={selectClass}>
                    <option value="" disabled>Choose a department</option>
                    {DEPARTMENT_NAMES.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                ) : (
                  <Input readOnly tabIndex={-1} value={form.department} placeholder="Choose a position first" className="cursor-default bg-secondary/60" aria-readonly="true" />
                )}
              </Field>
              {customPosition && (
                <Field label="Position title" className="sm:col-span-2">
                  <Input
                    required
                    autoFocus={!editing}
                    placeholder="e.g. Driver"
                    value={form.position}
                    onChange={(e) => {
                      // Typing a listed title switches back to the list, with its department.
                      const listed = findPosition(e.target.value);
                      if (listed) {
                        setCustomPosition(false);
                        setForm((current) => ({ ...current, position: listed.position, department: listed.department }));
                      } else {
                        set("position", e.target.value);
                      }
                    }}
                  />
                </Field>
              )}
              <Field label="Employment type">
                <select value={form.employmentType} onChange={(e) => set("employmentType", e.target.value as EmploymentType)} className={selectClass}>
                  {Object.entries(EMPLOYMENT_TYPE).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Reports to">
                <select value={form.managerId} onChange={(e) => set("managerId", e.target.value)} className={selectClass}>
                  <option value="">No manager</option>
                  {managerOptions.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.fullName} — {employee.position} ({employee.eid})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Start date">
                <Input required type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
              </Field>
              <Field label="End date" hint={form.status === "LEFT" ? "Last working day. Today if left empty." : "Contract end. Leave empty if open-ended."}>
                <Input type="date" min={form.startDate} value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
              </Field>
              <Field label="Status">
                <select value={form.status} onChange={(e) => set("status", e.target.value as EmployeeStatus)} className={selectClass}>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On leave</option>
                  <option value="LEFT">Left the company</option>
                </select>
              </Field>
              {showSalary && (
                <Field label="Monthly salary (USD)">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.baseSalary}
                    disabled={!canEditSalary}
                    onChange={(e) => set("baseSalary", e.target.value)}
                  />
                </Field>
              )}
            </FormSection>

            <Field label="Notes">
              <Textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </Field>

            {isBoss ? (
              <div className="rounded-xl border border-border bg-secondary/40 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <KeyRound className="h-4 w-4 text-primary" /> Admin access (Boss only)
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Enter a login email and choose a role. If no account uses that email yet, also set a password and the
                  login is created for them — any email works, even a made-up one for testing. Leave the email empty for no access.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px]">
                  <Input
                    type="email"
                    placeholder="their-account@email.com"
                    value={form.accountEmail}
                    onChange={(e) => set("accountEmail", e.target.value)}
                  />
                  <select
                    value={form.accountRole}
                    onChange={(e) => set("accountRole", e.target.value as Role)}
                    className="h-11 rounded-lg border border-input bg-card px-3 text-sm"
                  >
                    <option value="STAFF">Staff</option>
                    <option value="ADMIN">Admin</option>
                    <option value="MANAGER">Manager</option>
                    <option value="BOSS">Boss</option>
                  </select>
                </div>
                {form.accountEmail.trim() && form.accountEmail.trim().toLowerCase() !== (editing?.accountEmail ?? "").toLowerCase() && (
                  <div className="mt-3">
                    <Input
                      type="text"
                      autoComplete="new-password"
                      placeholder="Password for a new login (10+ characters, letters and numbers)"
                      value={form.accountPassword}
                      onChange={(e) => set("accountPassword", e.target.value)}
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Only used if this email has no account yet. Existing accounts keep their own password.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              editing?.accountRole && editing.accountRole !== "USER" && (
                <p className="text-xs text-muted-foreground">Admin access: {ROLE_LABEL[editing.accountRole]} (only the Boss can change this).</p>
              )
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Save changes" : "Add employee"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(passwordFor)} onOpenChange={(open) => !open && setPasswordFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{passwordFor?.fullName} — login</DialogTitle>
          </DialogHeader>
          <div className="rounded-xl bg-secondary/60 p-4 text-sm">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Login email</p>
            <p className="mt-0.5 font-medium">{passwordFor?.accountEmail}</p>
            <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground">Current password</p>
            <p className="mt-0.5 text-muted-foreground">
              {passwordFor?.issuedPassword?.state === "issued"
                ? "Shown on their profile (the one you issued). Set a new one below to replace it."
                : "Not available — set a new one below and it will be saved for you to look up."}
            </p>
          </div>

          {passwordSet ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">New password set. Give it to {passwordFor?.fullName}:</p>
                <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-card px-3 py-2">
                  <span className="font-mono text-lg tracking-wide">{passwordSet}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await navigator.clipboard.writeText(passwordSet);
                      toast.success("Password copied");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">You can look it up again on this page while it&apos;s unchanged.</p>
              </div>
              <DialogFooter>
                <Button onClick={() => setPasswordFor(null)}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={savePassword} className="space-y-3">
              <Label className="block text-xs font-medium">New password</Label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  required
                  placeholder="10+ characters, letters and numbers"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="font-mono"
                />
                <Button type="button" variant="outline" onClick={generatePassword}>
                  <Wand2 className="h-4 w-4" /> Generate
                </Button>
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setPasswordFor(null)}>Cancel</Button>
                <Button type="submit" disabled={saving || newPassword.length < 10}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Set new password
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function IssuedPassword({ value }: { value: IssuedPasswordState }) {
  const [visible, setVisible] = useState(false);
  if (value.state === "personal") {
    return <p className="mt-0.5 text-[11px] italic text-muted-foreground">Password changed by staff — hidden</p>;
  }
  if (value.state === "unknown") {
    return <p className="mt-0.5 text-[11px] italic text-muted-foreground">Password not recorded — use Password to set one</p>;
  }
  return (
    <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-secondary/70 py-0.5 pl-2 pr-0.5">
      <span className="font-mono text-[11px]">{visible ? value.password : "••••••••"}</span>
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="rounded p-2 text-muted-foreground hover:bg-background hover:text-foreground sm:p-1"
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
      </button>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(value.password);
          toast.success("Password copied");
        }}
        className="rounded p-2 text-muted-foreground hover:bg-background hover:text-foreground sm:p-1"
        aria-label="Copy password"
      >
        <Copy className="h-3 w-3" />
      </button>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-xs font-medium">{label}</Label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ProfileSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border pt-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</dl>
    </section>
  );
}

function ProfileItem({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

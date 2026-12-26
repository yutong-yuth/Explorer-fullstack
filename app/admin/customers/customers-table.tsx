"use client";

import type { Role, User } from "@prisma/client";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { setUserRole } from "@/lib/actions/admin";

type Row = User & { _count: { bookings: number; reviews: number } };

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: "USER", label: "Customer" },
  { value: "STAFF", label: "Staff" },
  { value: "ADMIN", label: "Admin" },
  { value: "MANAGER", label: "Manager" },
  { value: "BOSS", label: "Boss" },
];

export function CustomersTable({ customers, canChangeRoles }: { customers: Row[]; canChangeRoles: boolean }) {
  const router = useRouter();

  async function handleRoleChange(id: string, role: Role) {
    const result = await setUserRole(id, role);
    if (!result.success) {
      toast.error(result.error ?? "Could not change the role.");
      router.refresh();
      return;
    }
    toast.success(`Role changed to ${ROLE_OPTIONS.find((option) => option.value === role)?.label ?? role}`);
    router.refresh();
  }

  return (
    <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-5 py-3">Customer</th>
            <th className="px-5 py-3">Joined</th>
            <th className="px-5 py-3">Bookings</th>
            <th className="px-5 py-3">Reviews</th>
            <th className="px-5 py-3">Role</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {customers.map((c) => (
            <tr key={c.id}>
              <td className="px-5 py-4">
                <p className="font-medium">{c.name ?? "—"}</p>
                <p className="text-xs text-muted-foreground">{c.email}</p>
              </td>
              <td className="px-5 py-4 text-muted-foreground">{format(c.createdAt, "MMM d, yyyy")}</td>
              <td className="px-5 py-4 text-muted-foreground">{c._count.bookings}</td>
              <td className="px-5 py-4 text-muted-foreground">{c._count.reviews}</td>
              <td className="px-5 py-4">
                {canChangeRoles ? (
                  <select
                    defaultValue={c.role}
                    onChange={(e) => handleRoleChange(c.id, e.target.value as Role)}
                    className="rounded-full border border-border bg-transparent px-2 py-1 text-xs font-medium"
                  >
                    {ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                ) : (
                  <Badge variant={c.role === "USER" ? "outline" : "success"}>
                    {ROLE_OPTIONS.find((option) => option.value === c.role)?.label ?? c.role}
                  </Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {customers.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No customers yet.</p>}
    </div>
  );
}

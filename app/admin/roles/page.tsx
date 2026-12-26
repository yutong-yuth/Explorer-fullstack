import { redirect } from "next/navigation";

import { CONFIGURABLE_ROLES, RESOURCES, getRolePermissions, getStaffAccess } from "@/lib/permissions";
import { PermissionsMatrix } from "./permissions-matrix";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  const access = await getStaffAccess();
  if (!access) redirect("/login");
  if (access.role !== "BOSS") redirect("/admin?denied=1");

  const entries = await Promise.all(CONFIGURABLE_ROLES.map(async (role) => [role, await getRolePermissions(role)] as const));
  const permissions = Object.fromEntries(entries) as Record<(typeof CONFIGURABLE_ROLES)[number], Awaited<ReturnType<typeof getRolePermissions>>>;
  const resources = Object.entries(RESOURCES).map(([key, label]) => ({ key, label }));

  return (
    <div>
      <h1 className="font-display text-3xl">Roles & permissions</h1>
      <p className="mt-1 max-w-2xl text-muted-foreground">
        Choose what each role can do. <span className="font-medium text-foreground">Boss</span> always has full access to
        everything, including this page and changing people&apos;s roles.
      </p>
      <PermissionsMatrix resources={resources} initial={permissions} />
    </div>
  );
}

import { prisma } from "@/lib/db";

import { CustomersTable } from "./customers-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Manage customers" };

export default async function AdminCustomersPage() {
  const access = await requirePageAccess("customers");
  const customers = await prisma.user.findMany({
    include: { _count: { select: { bookings: true, reviews: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <h1 className="font-display text-3xl">Customers</h1>
      <p className="mt-1 text-muted-foreground">{customers.length} accounts</p>
      <CustomersTable customers={customers} canChangeRoles={access.role === "BOSS"} />
    </div>
  );
}

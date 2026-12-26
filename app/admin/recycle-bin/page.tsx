import { redirect } from "next/navigation";

import { prisma } from "@/lib/db";
import { getStaffAccess } from "@/lib/permissions";
import { BIN_KINDS, type BinKind } from "@/lib/recycle-bin";
import { RecycleBin, type BinRow } from "./recycle-bin";

export const metadata = { title: "Recycle bin" };

export default async function RecycleBinPage() {
  const access = await getStaffAccess();
  if (!access) redirect("/login");
  if (access.role !== "BOSS") redirect("/admin?denied=1");

  const items = await prisma.deletedItem.findMany({
    // The snapshot can be large and is only needed when restoring.
    select: { id: true, kind: true, label: true, detail: true, summary: true, deletedByName: true, deletedAt: true },
    orderBy: { deletedAt: "desc" },
  });

  const rows: BinRow[] = items.map((item) => ({
    id: item.id,
    kind: (item.kind in BIN_KINDS ? item.kind : "tour") as BinKind,
    label: item.label,
    detail: item.detail ?? "",
    summary: item.summary ?? "",
    deletedByName: item.deletedByName,
    deletedAt: item.deletedAt.toISOString(),
  }));

  return (
    <div>
      <h1 className="font-display text-3xl">Recycle bin</h1>
      <p className="mt-1 max-w-2xl text-muted-foreground">
        Everything deleted in the admin area is kept here. Restore puts it back exactly as it was — with everything that was
        deleted along with it — so nothing has to be filled in again. Only you (the Boss) can see this page.
      </p>
      <RecycleBin items={rows} kinds={BIN_KINDS} />
    </div>
  );
}

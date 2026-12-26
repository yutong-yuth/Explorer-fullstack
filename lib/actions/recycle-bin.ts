"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { denyUnlessBoss } from "@/lib/permissions";
import { RestoreError, restoreSnapshot } from "@/lib/recycle-bin";

type Result = { success: true; message?: string } | { success: false; error: string };

const idSchema = z.string().uuid();

/** Puts a deleted item back exactly as it was and removes it from the bin. Boss only. */
export async function restoreDeletedItem(id: string): Promise<Result> {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { success: false, error: "Invalid item." };

  try {
    const label = await prisma.$transaction(async (tx) => {
      const item = await tx.deletedItem.findUnique({ where: { id: parsed.data } });
      if (!item) throw new RestoreError("This item is no longer in the recycle bin.");
      await restoreSnapshot(tx, item.snapshot);
      await tx.deletedItem.delete({ where: { id: item.id } });
      return item.label;
    });
    // A restore can touch tours, places, staff and the public site, so refresh every page.
    revalidatePath("/", "layout");
    return { success: true, message: `${label} restored` };
  } catch (error) {
    if (error instanceof RestoreError) return { success: false, error: error.message };
    console.error(`Restoring recycle bin item ${parsed.data} failed:`, error);
    return { success: false, error: "Could not restore this item. Nothing was changed." };
  }
}

/** Removes an item from the bin for good. Boss only. */
export async function deleteForever(id: string): Promise<Result> {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { success: false, error: "Invalid item." };
  await prisma.deletedItem.deleteMany({ where: { id: parsed.data } });
  revalidatePath("/admin/recycle-bin");
  return { success: true };
}

/** Empties the whole bin. Boss only. */
export async function emptyRecycleBin(): Promise<Result> {
  const denied = await denyUnlessBoss();
  if (denied) return denied;
  const { count } = await prisma.deletedItem.deleteMany({});
  revalidatePath("/admin/recycle-bin");
  return { success: true, message: `${count} item${count === 1 ? "" : "s"} deleted for good` };
}

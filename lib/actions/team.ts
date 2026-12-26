"use server";

import { denyUnless } from "@/lib/permissions";

import { revalidatePath } from "next/cache";


import { prisma } from "@/lib/db";
import { teamMemberSchema } from "@/lib/validations";
import { moveToBin } from "@/lib/recycle-bin";

function refreshTeamPages() {
  revalidatePath("/admin/team");
  revalidatePath("/about");
}

export async function createTeamMember(input: unknown) {
  const denied = await denyUnless("team", "edit");
  if (denied) return denied;
  const parsed = teamMemberSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.teamMember.create({ data: parsed.data });
  refreshTeamPages();
  return { success: true };
}

export async function updateTeamMember(id: string, input: unknown) {
  const denied = await denyUnless("team", "edit");
  if (denied) return denied;
  const parsed = teamMemberSchema.partial().safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message };

  await prisma.teamMember.update({ where: { id }, data: parsed.data });
  refreshTeamPages();
  return { success: true };
}

export async function deleteTeamMember(id: string) {
  const denied = await denyUnless("team", "delete");
  if (denied) return denied;
  await moveToBin("teamMember", id, (tx) => tx.teamMember.delete({ where: { id } }));
  refreshTeamPages();
  return { success: true };
}

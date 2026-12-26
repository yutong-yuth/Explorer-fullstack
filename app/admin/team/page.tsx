import { prisma } from "@/lib/db";

import { TeamTable } from "./team-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Mentors & team" };

export default async function AdminTeamPage() {
  await requirePageAccess("team");
  const members = await prisma.teamMember.findMany({
    orderBy: [{ group: "asc" }, { displayOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div>
      <h1 className="font-display text-3xl">Mentors &amp; team</h1>
      <p className="mt-1 text-muted-foreground">
        People shown in the &ldquo;Mentors &amp; team&rdquo; section of the About page. Hidden people stay saved but are not shown.
      </p>
      <TeamTable members={members} />
    </div>
  );
}

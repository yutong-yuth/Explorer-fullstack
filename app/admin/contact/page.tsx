import { prisma } from "@/lib/db";

import { ContactMessagesTable } from "./contact-messages-table";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Contact messages" };

export default async function AdminContactPage() {
  await requirePageAccess("messages");
  const messages = await prisma.contactMessage.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <h1 className="font-display text-3xl">Contact messages</h1>
      <p className="mt-1 text-muted-foreground">{messages.length} submissions received from site visitors.</p>
      <ContactMessagesTable messages={messages} />
    </div>
  );
}

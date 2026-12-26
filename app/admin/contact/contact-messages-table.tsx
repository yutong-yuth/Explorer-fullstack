"use client";

import type { ContactMessage } from "@prisma/client";
import { format } from "date-fns";
import { MessageSquareText } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { updateContactMessageStatus } from "@/lib/actions/admin";

type ContactStatus = "NEW" | "IN_PROGRESS" | "RESOLVED";

const statusStyles: Record<ContactStatus, "default" | "outline" | "warning" | "success"> = {
  NEW: "warning",
  IN_PROGRESS: "default",
  RESOLVED: "success",
};

export function ContactMessagesTable({ messages }: { messages: ContactMessage[] }) {
  const router = useRouter();

  async function changeStatus(id: string, status: ContactStatus) {
    const result = await updateContactMessageStatus(id, status);

    if (!result.success) {
      toast.error(result.error ?? "Could not update the message status.");
      return;
    }

    toast.success(`Status updated to ${status.replace("_", " ")}.`);
    router.refresh();
  }

  return (
    <div className="mt-6 space-y-4">
      {messages.map((message) => {
        const messageStatus = (message.status as ContactStatus | undefined) ?? "NEW";

        return (
          <div key={message.id} className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="font-medium">{message.name}</p>
                  <Badge variant={statusStyles[messageStatus] ?? "outline"}>{messageStatus.replace("_", " ")}</Badge>
                </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {message.email} · {format(new Date(message.createdAt), "MMM d, yyyy · h:mma")}
              </p>
              <p className="mt-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">{message.subject}</p>
                <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{message.message}</p>
              </div>

              <div className="flex shrink-0 flex-col gap-2">
                <button
                  type="button"
                  onClick={() => changeStatus(message.id, "IN_PROGRESS")}
                  className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary/80"
                >
                  In progress
                </button>
                <button
                  type="button"
                  onClick={() => changeStatus(message.id, "RESOLVED")}
                  className="rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/20"
                >
                  Resolved
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {messages.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <MessageSquareText className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-4 text-sm text-muted-foreground">No contact messages yet.</p>
        </div>
      )}
    </div>
  );
}

"use client";

import { PencilLine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { Button } from "@/components/ui/button";
import { deleteMyFeedback } from "@/lib/actions/feedback";
import { useLanguage } from "@/lib/language";

export function FeedbackActions({ reviewId }: { reviewId: string }) {
  const router = useRouter();
  const { t } = useLanguage();

  return (
    <div className="flex shrink-0 gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href={`/account/feedback?edit=${reviewId}`}><PencilLine className="h-4 w-4" />{t("Edit")}</Link>
      </Button>
      <ConfirmButton
        label={t("Delete")}
        title={t("Delete your feedback?")}
        description={t("This permanently removes your submission.")}
        action={() => deleteMyFeedback(reviewId)}
        onDone={() => router.refresh()}
      />
    </div>
  );
}

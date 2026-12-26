"use client";

import { Copy, Download, ExternalLink, Loader2, Printer, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { reissueStaffCard } from "@/lib/actions/staff";

export function CardActions({
  employeeId,
  name,
  qrImage,
  verifyUrl,
  canReissue,
  hasPhoto,
}: {
  employeeId: string;
  name: string;
  qrImage: string;
  verifyUrl: string;
  canReissue: boolean;
  hasPhoto: boolean;
}) {
  const router = useRouter();
  const [reissuing, setReissuing] = useState(false);
  const localOnly = /\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(verifyUrl);

  async function reissue() {
    if (!window.confirm(`Reissue ${name}'s card? The QR code on the old card will stop working.`)) return;
    setReissuing(true);
    const result = await reissueStaffCard(employeeId);
    setReissuing(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("New card issued. Print it and collect the old one.");
    router.refresh();
  }

  async function copyLink() {
    await navigator.clipboard.writeText(verifyUrl);
    toast.success("Verification link copied");
  }

  return (
    <div className="max-w-md space-y-6">
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print card
        </Button>
        <Button asChild variant="outline">
          <a href={qrImage} download={`${name.replace(/\s+/g, "-").toLowerCase()}-staff-qr.png`}>
            <Download className="h-4 w-4" /> Download QR
          </a>
        </Button>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 text-sm">
        <p className="font-semibold">Verification link</p>
        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{verifyUrl}</p>
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" onClick={copyLink}><Copy className="h-3.5 w-3.5" /> Copy</Button>
          <Button size="sm" variant="outline" asChild>
            <a href={verifyUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" /> Open</a>
          </Button>
        </div>
        {localOnly && (
          <p className="mt-3 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
            This link uses <span className="font-mono">localhost</span>, so a phone can&apos;t open it yet. It will work once the site
            runs on your real domain (set <span className="font-mono">NEXT_PUBLIC_APP_URL</span>).
          </p>
        )}
      </div>

      {!hasPhoto && (
        <p className="text-xs text-muted-foreground">
          No photo yet: the card shows initials. The photo comes from the employee&apos;s linked login account — they can add one on
          their profile page.
        </p>
      )}

      {canReissue && (
        <div className="rounded-2xl border border-destructive/30 p-5 text-sm">
          <p className="font-semibold">Lost or stolen card?</p>
          <p className="mt-1 text-muted-foreground">Reissue it to make the old QR code stop working.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={reissue} disabled={reissuing}>
            {reissuing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Reissue card
          </Button>
        </div>
      )}
    </div>
  );
}

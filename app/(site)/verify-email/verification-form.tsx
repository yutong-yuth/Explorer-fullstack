"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";

export function EmailVerificationForm({ token }: { token: string }) {
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const { t } = useLanguage();
  const { update: updateSession } = useSession();

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/account/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? t("We could not verify this email address. Please try again."));
        return;
      }
      setVerified(true);
      try {
        await updateSession();
      } catch (sessionError) {
        console.error("Could not refresh the account session after email verification:", sessionError);
      }
    } catch (requestError) {
      console.error("Email verification request failed:", requestError);
      setError(t("We could not verify this email address. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  if (verified) {
    return (
      <div className="mt-6 space-y-4">
        <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {t("Your new email address is verified and ready to use.")}
        </p>
        <Button asChild>
          <Link href="/account/profile?emailChange=verified">{t("Continue to your profile")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={confirm} className="mt-6 space-y-4">
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={loading}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {loading ? t("Verifying...") : t("Confirm email change")}
      </Button>
    </form>
  );
}

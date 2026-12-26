import { KeyRound } from "lucide-react";
import Link from "next/link";

import { AuthPageLayout } from "@/components/auth/auth-page-layout";
import { LocalizedText } from "@/lib/language";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPageLayout>
      <div className="py-4 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1a7473]/10 text-[#1a7473] dark:bg-white/10 dark:text-white">
          <KeyRound className="h-7 w-7" />
        </span>
        <h1 className="mt-5 font-display text-3xl text-[#103a3c] dark:text-white"><LocalizedText text="Reset your password" /></h1>
        <p className="mt-3 text-sm leading-relaxed text-[#45625f] dark:text-white/70">
          <LocalizedText text="Password reset emails aren't wired up in this starter yet. Add a `PasswordResetToken` model plus an email provider (Resend, Postmark, etc.) to enable this flow." />
        </p>
        <p className="mt-4 rounded-xl bg-white/70 p-3 text-sm text-[#45625f] dark:bg-white/5 dark:text-white/70">
          <LocalizedText text="Need help now? Contact our team and we'll reset it for you." />
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Link href="/login" className="inline-flex h-12 items-center justify-center rounded-full bg-sunset text-sm font-semibold text-white">
            <LocalizedText text="Back to login" />
          </Link>
          <Link href="/contact" className="inline-flex h-12 items-center justify-center rounded-full border border-[#cfdcd9] text-sm font-semibold text-[#103a3c] dark:border-white/15 dark:text-white">
            <LocalizedText text="Contact us" />
          </Link>
        </div>
      </div>
    </AuthPageLayout>
  );
}

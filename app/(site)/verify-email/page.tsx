import { LocalizedText } from "@/lib/language";

import { EmailVerificationForm } from "./verification-form";

export const metadata = {
  title: "Verify email address",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage({ searchParams }: { searchParams: { token?: string } }) {
  const token = searchParams.token;
  const validToken = token && /^[A-Za-z0-9_-]{40,100}$/.test(token) ? token : null;

  return (
    <div className="container flex min-h-[65vh] items-center justify-center py-16">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <h1 className="font-display text-3xl"><LocalizedText text="Verify your new email" /></h1>
        <p className="mt-3 text-sm text-muted-foreground">
          <LocalizedText text="Confirm that you control this address to finish changing your Explore sign-in email." />
        </p>
        {validToken ? (
          <EmailVerificationForm token={validToken} />
        ) : (
          <p role="alert" className="mt-6 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <LocalizedText text="This verification link is invalid or expired. Request a new one from your profile." />
          </p>
        )}
      </div>
    </div>
  );
}

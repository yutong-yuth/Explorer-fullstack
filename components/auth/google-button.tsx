"use client";

import { useEffect, useState } from "react";
import { getProviders, signIn } from "next-auth/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

export function GoogleButton({
  callbackUrl,
  label,
  className,
  separatorClassName,
}: {
  callbackUrl: string;
  label: string;
  className?: string;
  separatorClassName?: string;
}) {
  const [availableProviders, setAvailableProviders] = useState<string[] | null>(null);
  const { t } = useLanguage();

  useEffect(() => {
    let active = true;

    getProviders()
      .then((providers) => {
        if (active) setAvailableProviders(Object.keys(providers ?? {}));
      })
      .catch(() => {
        if (active) {
          setAvailableProviders([]);
          toast.error(t("Could not load social sign-in. Please refresh and try again."));
        }
      });

    return () => {
      active = false;
    };
  }, [t]);

  const providers = availableProviders;
  if (!providers) return null;

  const hasGoogle = providers.includes("google");
  const hasApple = providers.includes("apple");

  if (!hasGoogle && !hasApple) return null;

  function startSocialSignIn(provider: "google" | "apple") {
    if (!providers || !providers.includes(provider)) {
      toast.error(t(`${provider === "google" ? "Google" : "Apple"} sign-in is not configured.`));
      return;
    }
    void signIn(provider, { callbackUrl });
  }

  return (
    <>
      <div className={cn("my-5 flex items-center gap-3 text-xs text-muted-foreground", separatorClassName)}>
        <span className="h-px flex-1 bg-border" /> {t("or")} <span className="h-px flex-1 bg-border" />
      </div>
      {hasGoogle && (
        <Button
          type="button"
          variant="outline"
          className={cn("w-full gap-3", className)}
          onClick={() => startSocialSignIn("google")}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          {label}
        </Button>
      )}
      {hasApple && (
        <Button
          type="button"
          variant="outline"
          className={cn(hasGoogle && "mt-3", "w-full gap-3", className)}
          onClick={() => startSocialSignIn("apple")}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M16.7 13.1c0-2.5 2-3.7 2.1-3.8-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.2-.8-1.7 0-3.2 1-4.1 2.5-1.8 3.1-.5 7.6 1.2 10.1.8 1.2 1.8 2.5 3.1 2.4 1.2-.1 1.7-.8 3.2-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.6-1-2.6-4.2ZM14.2 5.8c.7-.9 1.2-2.1 1.1-3.3-1.1 0-2.4.7-3.2 1.6-.7.8-1.3 2.1-1.1 3.2 1.2.1 2.4-.6 3.2-1.5Z" />
          </svg>
          Continue with Apple
        </Button>
      )}
    </>
  );
}

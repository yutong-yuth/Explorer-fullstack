"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { AuthPageLayout } from "@/components/auth/auth-page-layout";
import { AuthModeSwitch } from "@/components/auth/auth-visual";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/language";
import { loginSchema, type LoginInput } from "@/lib/validations";

function getSafeCallbackUrl(value: string | null) {
  if (!value) return "/account";

  try {
    const url = new URL(value, "http://localhost");
    if (url.origin !== "http://localhost") return "/account";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/account";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [callbackUrl, setCallbackUrl] = useState("/account");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { t } = useLanguage();

  useEffect(() => {
    setCallbackUrl(getSafeCallbackUrl(new URLSearchParams(window.location.search).get("callbackUrl")));
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(data: LoginInput) {
    setLoading(true);
    try {
      const res = await signIn("credentials", { ...data, redirect: false });
      if (res?.error === "TooManyAttempts") {
        toast.error(t("Too many sign-in attempts. Please wait 15 minutes and try again."));
        return;
      }
      if (!res || !res.ok || res.error) {
        toast.error(t("Invalid email or password."));
        return;
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (error) {
      console.error("Could not sign in:", error);
      toast.error(t("Could not sign in. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageLayout>
      <AuthModeSwitch mode="login" />
      <div className="pt-8 text-center">
        <h1 className="text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t("Welcome Back!")}</h1>
        <p className="mt-1.5 text-sm font-medium text-[#45625f] dark:text-slate-300">{t("Log in to continue your journey")}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7">
        <div className="space-y-3">
          <div>
            <Label htmlFor="email" className="sr-only">{t("Email address")}</Label>
            <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "login-email-error" : undefined} placeholder={t("Email address")} className="h-[52px] rounded-2xl border-[#cfdcd9] bg-white/75 text-[#103a3c] placeholder:text-[#6b817e] dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-50 dark:placeholder:text-slate-400" {...register("email")} />
            {errors.email && <p id="login-email-error" role="alert" className="mt-1 text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div>
            <Label htmlFor="password" className="sr-only">{t("Password")}</Label>
            <div className="relative">
              <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "login-password-error" : undefined} placeholder={t("Password")} className="h-[52px] rounded-2xl border-[#cfdcd9] bg-white/75 pr-12 text-[#103a3c] placeholder:text-[#6b817e] dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-50 dark:placeholder:text-slate-400" {...register("password")} />
              <button
                type="button"
                aria-label={t(showPassword ? "Hide password" : "Show password")}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#56716e] dark:text-slate-300"
              >
                {showPassword ? <Eye aria-hidden="true" className="h-4 w-4" /> : <EyeOff aria-hidden="true" className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p id="login-password-error" role="alert" className="mt-1 text-xs text-destructive">{errors.password.message}</p>}
          </div>
        </div>
        <div className="mt-[7px] mb-5 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <label className="flex items-center gap-2 py-1.5 font-medium text-[#2a5254] dark:text-slate-300">
            <input type="checkbox" className="h-[18px] w-[18px] rounded border-[#9fb8b4] accent-[#1a7473] dark:accent-sunset" defaultChecked />
            {t("Remember me")}
          </label>
          <Link href="/forgot-password" className="py-1.5 font-bold text-[#155f5e] hover:underline dark:text-[#ff9a79]">
            {t("Forgot password?")}
          </Link>
        </div>
        <Button type="submit" variant="sunset" className="h-12 w-full rounded-full text-[15px] font-semibold" disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {!loading && <LogIn className="h-5 w-5" />}
          {t("Log In")}
        </Button>
      </form>

      <GoogleButton
        className="h-[46px] rounded-full border-[#d8e3e0] bg-white/85 text-sm font-semibold text-[#134244] hover:bg-white dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-100 dark:hover:bg-[#163a3b]"
        callbackUrl={callbackUrl}
        label={t("Continue with Google")}
        separatorClassName="my-4"
      />

      <p className="mt-5 text-center text-xs font-medium text-[#45625f] dark:text-slate-300 sm:text-sm">
        {t("Don't have an account?")}{" "}
        <Link href="/register" className="font-semibold text-foreground underline underline-offset-4">{t("Sign Up")}</Link>
      </p>
    </AuthPageLayout>
  );
}

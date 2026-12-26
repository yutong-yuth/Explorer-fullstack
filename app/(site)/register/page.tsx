"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { AuthPageLayout } from "@/components/auth/auth-page-layout";
import { AuthModeSwitch } from "@/components/auth/auth-visual";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/language";
import { registerSchema, type RegisterInput } from "@/lib/validations";

type RegistrationErrorResponse = {
  error?: string | {
    formErrors?: string[];
    fieldErrors?: Record<string, string[]>;
  };
};

export default function RegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { t } = useLanguage();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  async function onSubmit(data: RegisterInput) {
    setLoading(true);
    let accountCreated = false;

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null) as RegistrationErrorResponse | null;
        const apiError = body?.error;
        const fieldError = apiError && typeof apiError !== "string"
          ? Object.values(apiError.fieldErrors ?? {}).flat()[0]
          : undefined;
        const message = typeof apiError === "string"
          ? apiError
          : apiError?.formErrors?.[0] ?? fieldError ?? t("Could not create your account.");
        toast.error(message);
        return;
      }

      accountCreated = true;
      const signInRes = await signIn("credentials", {
        email: data.email,
        password: data.password,
        redirect: false,
      });

      if (!signInRes || !signInRes.ok || signInRes.error) {
        toast.success(t("Account created — please log in."));
        router.push("/login");
        return;
      }

      router.push("/account");
      router.refresh();
    } catch (error) {
      console.error("Could not complete account registration:", error);
      if (accountCreated) {
        toast.success(t("Account created — please log in."));
        router.push("/login");
      } else {
        toast.error(t("Could not create your account. Please try again."));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageLayout>
      <AuthModeSwitch mode="register" />
      <div className="pt-6 text-center">
        <h1 className="text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t("Create Account")}</h1>
        <p className="mt-1.5 text-sm font-medium text-[#45625f] dark:text-slate-300">{t("Start your next adventure")}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-3">
        <div>
          <Label htmlFor="name" className="sr-only">{t("Full name")}</Label>
          <Input id="name" autoComplete="name" aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "register-name-error" : undefined} placeholder={t("Full name")} className="h-[50px] rounded-2xl border-[#cfdcd9] bg-white/75 text-[#103a3c] placeholder:text-[#6b817e] dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-50 dark:placeholder:text-slate-400" {...register("name")} />
          {errors.name && <p id="register-name-error" role="alert" className="mt-1 text-xs text-destructive">{errors.name.message}</p>}
        </div>
        <div>
          <Label htmlFor="email" className="sr-only">{t("Email address")}</Label>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "register-email-error" : undefined} placeholder={t("Email address")} className="h-[50px] rounded-2xl border-[#cfdcd9] bg-white/75 text-[#103a3c] placeholder:text-[#6b817e] dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-50 dark:placeholder:text-slate-400" {...register("email")} />
          {errors.email && <p id="register-email-error" role="alert" className="mt-1 text-xs text-destructive">{errors.email.message}</p>}
        </div>
        <div>
          <Label htmlFor="password" className="sr-only">{t("Password")}</Label>
          <div className="relative">
            <Input id="password" type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={72} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "register-password-error" : "register-password-hint"} placeholder={t("Password")} className="h-[50px] rounded-2xl border-[#cfdcd9] bg-white/75 pr-12 text-[#103a3c] placeholder:text-[#6b817e] dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-50 dark:placeholder:text-slate-400" {...register("password")} />
            <button type="button" aria-label={t(showPassword ? "Hide password" : "Show password")} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)} className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#56716e] dark:text-slate-300">
              {showPassword ? <Eye aria-hidden="true" className="h-4 w-4" /> : <EyeOff aria-hidden="true" className="h-4 w-4" />}
            </button>
          </div>
          {errors.password ? (
            <p id="register-password-error" role="alert" className="mt-1 text-xs text-destructive">{t(errors.password.message ?? "")}</p>
          ) : (
            <p id="register-password-hint" className="mt-1 px-1 text-xs text-[#56716e] dark:text-slate-400">{t("At least 10 characters, with letters and numbers.")}</p>
          )}
        </div>
        <Button type="submit" variant="sunset" className="h-12 w-full rounded-full text-[15px] font-semibold" disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("Sign Up")}
        </Button>
      </form>

      <GoogleButton
        className="h-[46px] rounded-full border-[#d8e3e0] bg-white/85 text-sm font-semibold text-[#134244] hover:bg-white dark:border-white/15 dark:bg-[#0f2a2b]/85 dark:text-slate-100 dark:hover:bg-[#163a3b]"
        callbackUrl="/account"
        label={t("Sign up with Google")}
        separatorClassName="my-3"
      />

      <p className="mt-4 text-center text-xs font-medium text-[#45625f] dark:text-slate-300 sm:text-sm">
        {t("Already have an account?")}{" "}
        <Link href="/login" className="font-semibold text-foreground underline underline-offset-4">{t("Login")}</Link>
      </p>
    </AuthPageLayout>
  );
}

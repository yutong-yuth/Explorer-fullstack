"use client";

import Link from "next/link";
import { ArrowLeft, CalendarDays, Globe2, LogIn, ShieldCheck, UserRoundPlus } from "lucide-react";

import { Logo } from "@/components/logo";
import { useLanguage } from "@/lib/language";

export function AuthVisual() {
  return (
    <div className="hidden min-h-screen flex-1 items-center px-8 text-white lg:flex xl:px-12">
      <div className="w-full max-w-[440px]">
        <Link href="/" aria-label="Explorer home" className="text-white">
          <Logo className="text-5xl" />
        </Link>

        <div className="mt-8">
          <h2 className="text-3xl font-bold leading-tight xl:text-4xl">
            Explore More.<br />Travel Further.
          </h2>
          <div className="mt-4 h-px w-24 bg-white/80" />
          <div className="mt-6 grid max-w-[330px] grid-cols-3 gap-5">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/50 bg-white/10 backdrop-blur-sm">
                <Globe2 className="h-7 w-7" />
              </div>
              <span className="mt-3 text-xs font-semibold leading-tight">Worldwide<br />Destinations</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/50 bg-white/10 backdrop-blur-sm">
                <CalendarDays className="h-7 w-7" />
              </div>
              <span className="mt-3 text-xs font-semibold leading-tight">Easy<br />Booking</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/50 bg-white/10 backdrop-blur-sm">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <span className="mt-3 text-xs font-semibold leading-tight">Secure &amp;<br />Reliable</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthModeSwitch({ mode }: { mode: "login" | "register" }) {
  const { t } = useLanguage();

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/"
        aria-label={t("Explore home")}
        title={t("Explore home")}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#cfdcd9] bg-white/75 text-[#103a3c] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a7473] focus-visible:ring-offset-2 dark:border-white/15 dark:bg-[#0f2a2b]/80 dark:text-white dark:hover:bg-[#163a3b]"
      >
        <ArrowLeft aria-hidden="true" className="h-5 w-5" />
      </Link>
      <div aria-label={t("Account access")} className="grid min-w-0 flex-1 grid-cols-2 border-b border-[#b0c7c3]/80 dark:border-white/15">
        <Link
          href="/login"
          aria-current={mode === "login" ? "page" : undefined}
          className={`flex h-14 items-center justify-center gap-2 border-b-2 text-[15px] font-bold transition-colors ${
            mode === "login"
              ? "border-foreground text-foreground"
              : "border-transparent text-[#45625f] hover:text-foreground dark:text-slate-300"
          }`}
        >
          <LogIn className="h-5 w-5" />
          {t("Login")}
        </Link>
        <Link
          href="/register"
          aria-current={mode === "register" ? "page" : undefined}
          className={`flex h-14 items-center justify-center gap-2 border-b-2 text-[15px] font-bold transition-colors ${
            mode === "register"
              ? "border-foreground text-foreground"
              : "border-transparent text-[#45625f] hover:text-foreground dark:text-slate-300"
          }`}
        >
          <UserRoundPlus className="h-5 w-5" />
          {t("Sign Up")}
        </Link>
      </div>
    </div>
  );
}

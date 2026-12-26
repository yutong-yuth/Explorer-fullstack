"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { AuthVisual } from "@/components/auth/auth-visual";
import { Logo } from "@/components/logo";

export function AuthPageLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#1f5a5a] dark:bg-[#061a1b]">
      <Image
        src="/images/auth-preah-khan.png"
        alt=""
        aria-hidden="true"
        fill
        priority
        sizes="100vw"
        className="object-cover dark:brightness-[0.72]"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-[#123c3d]/10 dark:bg-[#031314]/45" />
      {/* Soft shade behind the white headline on the left, so it stays readable over a bright photo. */}
      <div aria-hidden="true" className="absolute inset-0 hidden bg-gradient-to-r from-[#0b2b2c]/60 via-[#0b2b2c]/20 via-45% to-transparent lg:block" />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1400px] items-center justify-center gap-4 px-4 py-5 sm:px-7 lg:justify-between lg:gap-6 lg:px-8">
        <AuthVisual />
        <section className="w-full max-w-[475px] shrink-0 rounded-[28px] border border-white/65 bg-[#eef5f3]/85 px-6 py-6 shadow-2xl shadow-[#0b2b2c]/25 backdrop-blur-xl dark:border-white/15 dark:bg-[#0e2526]/90 sm:px-9 sm:py-7 lg:max-h-[calc(100dvh-40px)] lg:overflow-y-auto">
          <div className="mb-5 flex justify-center lg:hidden">
            <Link href="/" aria-label="Explorer home" className="text-[#103a3c] dark:text-white">
              <Logo className="text-3xl" />
            </Link>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}

"use client";

import { SessionProvider, useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Toaster } from "sonner";

import { LanguageProvider } from "@/lib/language";

/**
 * Sends a staff member whose login isn't approved on Telegram yet to the
 * "Confirm it's you" screen, wherever they land after logging in. (The server
 * enforces this too; this only saves a click.)
 */
function StaffLoginGate() {
  const { data } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const staffLogin = data?.user?.staffLogin;

  useEffect(() => {
    if (!staffLogin || staffLogin === "APPROVED" || pathname.startsWith("/staff-verify")) return;
    router.replace(`/staff-verify?next=${encodeURIComponent(pathname.startsWith("/admin") ? pathname : "/admin")}`);
  }, [staffLogin, pathname, router]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <LanguageProvider>
        <StaffLoginGate />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </LanguageProvider>
    </SessionProvider>
  );
}

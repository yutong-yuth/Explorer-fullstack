"use client";

import { LogOut, Menu, X } from "lucide-react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { findAdminSection, visibleSections, type AdminViewer } from "@/components/admin/nav-config";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

export function AdminMobileNav({ viewer, roleLabel }: { viewer: AdminViewer; roleLabel: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const sections = visibleSections(viewer);
  const current = findAdminSection(pathname, sections);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="sticky top-0 z-30 bg-[hsl(180_62%_13%)] px-4 py-3 text-white shadow-md lg:hidden">
      <div className="flex items-center justify-between">
        <Link href="/admin" aria-label="Admin home" className="flex items-center gap-2 text-white">
          <Logo className="text-2xl" />
          <span className="rounded-full bg-sunset px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">{roleLabel}</span>
        </Link>
        <div className="flex items-center gap-1 [&_button]:text-white">
          <ThemeToggle />
          <button onClick={() => setOpen((v) => !v)} aria-label={open ? "Close admin menu" : "Open admin menu"} aria-expanded={open} className="rounded-lg p-2 hover:bg-white/10">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="mt-3 grid grid-cols-2 gap-1 border-t border-white/10 pt-3">
          {sections.map((section) => {
            const Icon = section.icon;
            const active = current?.section.label === section.label;
            return (
              <Link
                key={section.label}
                href={section.tabs[0]?.href ?? "/admin"}
                className={cn("flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm", active ? "bg-white/10 font-semibold" : "text-white/75 hover:bg-white/5")}
              >
                <Icon className={cn("h-4 w-4", active ? "text-sunset" : "text-white/55")} /> {section.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className="col-span-2 mt-1 flex items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-sm text-white/75"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </nav>
      )}
    </div>
  );
}

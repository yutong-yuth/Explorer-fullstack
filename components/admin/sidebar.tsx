"use client";

import { ExternalLink, LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { findAdminSection, visibleSections, type AdminViewer } from "@/components/admin/nav-config";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

export interface AdminUserSummary {
  name: string;
  email: string;
  image: string | null;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/** Brand-teal sidebar. Same colours in light and dark mode. */
export function AdminSidebar({ viewer, roleLabel, user }: { viewer: AdminViewer; roleLabel: string; user: AdminUserSummary }) {
  const pathname = usePathname();
  const sections = visibleSections(viewer);
  const current = findAdminSection(pathname, sections);

  return (
    <aside className="admin-sidebar fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden bg-[hsl(180_62%_13%)] text-white lg:flex">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[hsl(178_63%_28%)] opacity-50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-64 w-64 rounded-full bg-sunset/20 blur-3xl" />

      <div className="relative flex h-20 items-center justify-between px-6">
        <Link href="/admin" aria-label="Admin home" className="text-white">
          <Logo />
        </Link>
        <span className="rounded-full bg-sunset px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow">
          {roleLabel}
        </span>
      </div>

      <p className="relative px-6 pb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Menu</p>
      <nav className="relative flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 [scrollbar-width:none]">
        {sections.map((section) => {
          const active = current?.section.label === section.label;
          const Icon = section.icon;
          return (
            <div key={section.label}>
              <Link
                href={section.tabs[0]?.href ?? "/admin"}
                aria-current={active && section.tabs.length <= 1 ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
                )}
              >
                {active && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-sunset" />}
                <Icon className={cn("h-[18px] w-[18px]", active ? "text-sunset" : "text-white/55")} />
                {section.label}
              </Link>
              {active && section.tabs.length > 1 && (
                <div className="ml-[22px] mt-1 space-y-0.5 border-l border-white/15 pb-1 pl-4">
                  {section.tabs.map((tab) => {
                    const tabActive = current?.tab.href === tab.href;
                    return (
                      <Link
                        key={tab.href}
                        href={tab.href}
                        aria-current={tabActive ? "page" : undefined}
                        className={cn(
                          "block rounded-lg px-3 py-1.5 text-[13px] transition",
                          tabActive ? "font-semibold text-white" : "text-white/55 hover:text-white"
                        )}
                      >
                        {tab.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="relative space-y-2 border-t border-white/10 p-3">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            target="_blank"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" /> View website
          </Link>
          <div className="rounded-xl bg-white/5 text-white [&_button]:text-white">
            <ThemeToggle />
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
          {user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-white/20" />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sunset text-xs font-bold">
              {initials(user.name) || "?"}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-white/50">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-lg p-2 text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

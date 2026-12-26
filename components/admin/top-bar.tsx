"use client";

import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { findAdminSection, visibleSections, type AdminViewer } from "@/components/admin/nav-config";

/** Slim bar above every admin page: where you are, and today's date. */
export function AdminTopBar({ viewer, firstName }: { viewer: AdminViewer; firstName: string }) {
  const pathname = usePathname();
  const match = findAdminSection(pathname, visibleSections(viewer));
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="sticky top-0 z-20 hidden border-b border-border/70 bg-[hsl(40_26%_95%)]/85 backdrop-blur-md dark:bg-background/85 lg:block">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
          <Link href="/admin" className="text-muted-foreground hover:text-foreground">
            Admin
          </Link>
          {match && match.section.label !== "Dashboard" && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              <span className={match.section.tabs.length > 1 && match.tab.label !== match.section.label ? "text-muted-foreground" : "font-semibold text-foreground"}>{match.section.label}</span>
              {match.section.tabs.length > 1 && match.tab.label !== match.section.label && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-semibold text-foreground">{match.tab.label}</span>
                </>
              )}
            </>
          )}
          {match?.section.label === "Dashboard" && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="font-semibold text-foreground">Dashboard</span>
            </>
          )}
        </nav>
        <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground" suppressHydrationWarning>
          <CalendarDays className="h-3.5 w-3.5 text-primary" />
          {today}
        </p>
      </div>
    </div>
  );
}

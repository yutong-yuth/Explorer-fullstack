"use client";

import { Eye } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { findAdminSection, visibleSections, type AdminViewer } from "@/components/admin/nav-config";
import { cn } from "@/lib/utils";

/** Tabs for the pages grouped under the current sidebar section, plus a "view only" notice. */
export function AdminSectionTabs({ viewer }: { viewer: AdminViewer }) {
  const pathname = usePathname();
  const match = findAdminSection(pathname, visibleSections(viewer));
  if (!match) return null;

  const resource = match.tab.resource;
  const readOnly =
    resource !== "boss" && resource !== "dashboard" && resource !== "leave" && !viewer.permissions[resource].edit;

  return (
    <>
      {match.section.tabs.length > 1 && (
        <nav aria-label={`${match.section.label} pages`} className="-mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1 shadow-sm">
            {match.section.tabs.map((tab) => {
              const active = tab.href === match.tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground hover:bg-primary/5 hover:text-primary"
                  )}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
      {readOnly && (
        <p className="mb-6 flex items-center gap-2 rounded-xl border border-sand/40 bg-sand/10 px-4 py-3 text-sm text-foreground/80">
          <Eye className="h-4 w-4 shrink-0" />
          View only — your role can see this page but not change it.
        </p>
      )}
    </>
  );
}

"use client";

import { CalendarDays, ChevronRight, LayoutGrid, MessageSquareText, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { LocalizedText } from "@/lib/language";
import { cn } from "@/lib/utils";

/** Each section has its own soft colour, like a phone's settings app. */
const links = [
  { href: "/account", label: "Overview", icon: LayoutGrid, tint: "bg-primary/10 text-primary" },
  { href: "/account/profile", label: "Personal information", icon: UserRound, tint: "bg-sunset/10 text-sunset" },
  { href: "/account/bookings", label: "My bookings", icon: CalendarDays, tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  { href: "/account/feedback", label: "Feedback", icon: MessageSquareText, tint: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  { href: "/account/settings", label: "Settings", icon: Settings, tint: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
];

/** Account menu: a swipeable row on phones, a card with a vertical list on large screens. */
export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Account sections"
      className="scrollbar-hidden -mx-6 flex gap-2 overflow-x-auto px-6 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-2"
    >
      {links.map(({ href, label, icon: Icon, tint }) => {
        const active = pathname === href || (href !== "/account" && pathname.startsWith(`${href}/`));

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex shrink-0 items-center gap-3 rounded-full border py-1.5 pl-1.5 pr-4 text-sm font-medium transition-colors lg:rounded-xl lg:border-transparent lg:py-2 lg:pl-2 lg:pr-3",
              active
                ? "border-primary/30 bg-primary/[0.07] text-foreground"
                : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full lg:rounded-lg", tint)}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="flex-1">
              <LocalizedText text={label} />
            </span>
            <ChevronRight
              className={cn(
                "hidden h-4 w-4 transition-transform lg:block",
                active ? "text-primary" : "text-muted-foreground/40 group-hover:translate-x-0.5"
              )}
              aria-hidden="true"
            />
          </Link>
        );
      })}
    </nav>
  );
}

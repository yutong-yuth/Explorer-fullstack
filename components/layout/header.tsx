"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Languages, LayoutDashboard, LogOut, Menu, User, X } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/logo";
import { UserAvatar } from "@/components/account/user-avatar";
import { DestinationMegaMenu } from "@/components/layout/destination-mega-menu";
import { HeaderFavorites } from "@/components/layout/header-favorites";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/destinations", label: "Destinations" },
  { href: "/tours", label: "Tours" },
  { href: "/travel-guides", label: "Travel Guides" },
  { href: "/contact", label: "Contact" },
];

/** Pages whose top is a dark hero. Keep in sync with pages that use PageHero. */
const DARK_TOP_PATHS = [
  "/",
  "/destinations",
  "/tours",
  "/faq",
  "/privacy",
  "/terms",
  "/photo-credits",
  "/favorites",
  "/contact",
  "/travel-guides",
];

export function Header() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const { t } = useLanguage();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [destinationMenuOpen, setDestinationMenuOpen] = useState(false);
  // Pages that start with a dark full-bleed hero (video, photo or the teal PageHero band):
  // the header sits on top of it, transparent with white text, until you scroll.
  const hasVideoHero = DARK_TOP_PATHS.includes(pathname) || ["/tour-guides/", "/countries/", "/destinations/"].some((prefix) => pathname.startsWith(prefix));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setMobileOpen(false), [pathname]);

  if (pathname === "/login" || pathname === "/register" || pathname === "/forgot-password") {
    return null;
  }

  const transparent = hasVideoHero && !scrolled && !mobileOpen && !destinationMenuOpen;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b print:hidden",
        // Snap to solid at once when the destinations menu opens, so the panel is attached immediately.
        !destinationMenuOpen && "transition-[background-color,border-color] duration-300",
        transparent
          ? "border-transparent bg-gradient-to-b from-black/40 to-transparent"
          : destinationMenuOpen
            ? "border-border bg-destination-menu"
            : "border-border/70 bg-background/85 backdrop-blur-xl backdrop-saturate-150"
      )}
    >
      <div
        className={cn(
          "container flex h-16 items-center justify-between gap-6",
          !destinationMenuOpen && "transition-[height] duration-300",
          transparent && "md:h-20",
          transparent
            ? "text-white"
            : destinationMenuOpen
              ? "text-destination-menu-foreground"
              : "text-foreground"
        )}
      >
        <Link href="/" aria-label={t("Explore home")}>
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => {
            const active = pathname.startsWith(link.href);

            if (link.href === "/destinations") {
              return (
                <DestinationMegaMenu
                  key={link.href}
                  active={active}
                  transparent={transparent}
                  inverted={destinationMenuOpen}
                  onOpenChange={setDestinationMenuOpen}
                />
              );
            }

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                  transparent
                    ? active
                      ? "bg-white/15 text-white"
                      : "text-white/85 hover:bg-white/10 hover:text-white"
                    : active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {t(link.label)}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-1.5 lg:flex">
          <LanguageSwitcher transparent={transparent} inverted={destinationMenuOpen} />
          <ThemeToggle inverted={destinationMenuOpen} />
          <HeaderFavorites transparent={transparent} inverted={destinationMenuOpen} />
          {status === "authenticated" ? (
            <AccountMenu
              name={session.user.name}
              image={session.user.image}
              isAdmin={["BOSS", "MANAGER", "ADMIN", "STAFF"].includes(session.user.role)}
              transparent={transparent}
              inverted={destinationMenuOpen}
            />
          ) : (
            <>
              <Link
                href="/login"
                className={cn(
                  "ml-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                  transparent ? "text-white hover:bg-white/10" : "text-foreground hover:bg-secondary"
                )}
              >
                {t("Log in")}
              </Link>
              <Button
                asChild
                size="sm"
                variant={transparent ? "outline" : "dark"}
                className={transparent ? "border-transparent bg-white text-neutral-900 hover:bg-white/90" : undefined}
              >
                <Link href="/register">{t("Sign up")}</Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <LanguageSwitcher transparent={transparent} />
          <HeaderFavorites transparent={transparent} />
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={t(mobileOpen ? "Close menu" : "Open menu")}
            aria-expanded={mobileOpen}
            className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="container flex max-h-[calc(100dvh-4rem)] flex-col gap-1 overflow-y-auto overscroll-contain border-t border-border pb-6 pt-3 text-foreground lg:hidden">
          {navLinks.map((link) => {
            const active = pathname.startsWith(link.href);

            if (link.href === "/destinations") {
              return (
                <DestinationMegaMenu
                  key={link.href}
                  active={active}
                  mobile
                  onNavigate={() => setMobileOpen(false)}
                />
              );
            }

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-3 text-base font-medium",
                  active ? "bg-secondary font-semibold" : "hover:bg-secondary"
                )}
              >
                {t(link.label)}
              </Link>
            );
          })}
          <div className="my-2 h-px bg-border" />
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-sm font-medium">{t("Appearance")}</span>
            <ThemeToggle />
          </div>
          {status === "authenticated" ? (
            <>
              <Link href="/account" className="flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium hover:bg-secondary">
                <UserAvatar image={session.user.image} name={session.user.name} className="h-8 w-8 text-xs" />
                {t("My account")}
              </Link>
              {["BOSS", "MANAGER", "ADMIN", "STAFF"].includes(session.user.role) && (
                <Link href="/admin" className="rounded-lg px-3 py-3 text-base font-medium hover:bg-secondary">
                  {t("Admin dashboard")}
                </Link>
              )}
              <button onClick={() => signOut()} className="rounded-lg px-3 py-3 text-left text-base font-medium text-destructive hover:bg-secondary">
                {t("Sign out")}
              </button>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2 px-3 pt-2">
              <Button asChild variant="outline" className="w-full">
                <Link href="/login">{t("Log in")}</Link>
              </Button>
              <Button asChild variant="dark" className="w-full">
                <Link href="/register">{t("Sign up")}</Link>
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

function LanguageSwitcher({
  transparent,
  inverted = false,
}: {
  transparent: boolean;
  inverted?: boolean;
}) {
  const { locale, setLocale, t } = useLanguage();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={t("Language")}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-lg px-2 transition-colors hover:bg-secondary/80 focus-visible:outline-none",
            inverted
              ? "text-destination-menu-foreground hover:bg-destination-menu-foreground/10"
              : transparent
                ? "text-white hover:bg-white/10"
                : "text-foreground"
          )}
        >
          <Languages className="h-5 w-5" aria-hidden="true" />
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-36 rounded-xl border border-border bg-card p-1 text-foreground shadow-lg"
        >
          {(["en", "km"] as const).map((option) => (
            <DropdownMenu.Item
              key={option}
              onSelect={() => setLocale(option)}
              className="flex cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 text-sm outline-none hover:bg-secondary focus:bg-secondary"
            >
              <span>{option === "en" ? t("English") : t("Khmer")}</span>
              {locale === option && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function AccountMenu({
  name,
  image,
  isAdmin,
  transparent,
  inverted = false,
}: {
  name?: string | null;
  image?: string | null;
  isAdmin: boolean;
  transparent: boolean;
  inverted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "ml-1 flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-sm font-medium transition",
          inverted
            ? "border-destination-menu-foreground/35 text-destination-menu-foreground hover:bg-destination-menu-foreground/10"
            : transparent
              ? "border-white/40 text-white hover:bg-white/10"
              : "border-border hover:bg-secondary"
        )}
      >
        <UserAvatar image={image} name={name} className="h-6 w-6 text-[11px]" />
        {name?.split(" ")[0] ?? t("Account")}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-xl border border-border bg-card p-1 text-foreground shadow-xl shadow-black/5">
            <Link href="/account" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-secondary">
              <User className="h-4 w-4" /> {t("My account")}
            </Link>
            {isAdmin && (
              <Link href="/admin" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-secondary">
                <LayoutDashboard className="h-4 w-4" /> {t("Admin dashboard")}
              </Link>
            )}
            <button onClick={() => signOut()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-destructive hover:bg-secondary">
              <LogOut className="h-4 w-4" /> {t("Sign out")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

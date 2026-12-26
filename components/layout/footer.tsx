"use client";

import { Facebook, Instagram, Mail, MapPin, Phone, Twitter, Youtube } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/logo";
import { useLanguage } from "@/lib/language";
import { companyContact } from "@/lib/site-content";

const columns = [
  {
    title: "Explore",
    links: [
      { href: "/about", label: "About Explorer" },
      { href: "/destinations", label: "Destinations" },
      { href: "/tours", label: "Tours" },
      { href: "/travel-guides", label: "Travel Guides" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Support",
    links: [
      { href: "/faq", label: "FAQ" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
      { href: "/photo-credits", label: "Photo credits" },
    ],
  },
];

export function Footer() {
  const pathname = usePathname();
  const { t } = useLanguage();

  if (pathname === "/login" || pathname === "/register") {
    return null;
  }

  return (
    <footer className="border-t border-border bg-secondary/50 text-foreground print:hidden">
      <div className="container grid grid-cols-2 gap-x-6 gap-y-10 py-12 sm:gap-12 sm:py-16 lg:grid-cols-[1.6fr_1fr_1fr_1.3fr]">
        <div className="col-span-2 lg:col-span-1">
          <Link href="/" aria-label={t("Explore home")} className="text-foreground">
            <Logo />
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
            {t("Thoughtfully curated tours and local expertise in over 40 countries — booked in minutes, remembered for years.")}
          </p>
          <div className="mt-6 flex gap-2.5">
            {[Facebook, Instagram, Twitter, Youtube].map((Icon, i) => (
              <a
                key={i}
                href="#"
                aria-label={t("Explore on social media")}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:border-foreground/30 hover:text-foreground"
              >
                <Icon className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>

        {columns.map((col) => (
          <div key={col.title}>
            <h4 className="text-sm font-semibold">{t(col.title)}</h4>
            <ul className="mt-3 space-y-1 lg:mt-4 lg:space-y-2.5">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="inline-flex min-h-8 items-center text-sm text-muted-foreground transition hover:text-foreground lg:min-h-0">
                    {t(link.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="col-span-2 lg:col-span-1">
          <h4 className="text-sm font-semibold">{t("Get in touch")}</h4>
          <ul className="mt-3 space-y-1 text-sm text-muted-foreground lg:mt-4 lg:space-y-2.5">
            <li>
              <a href={`mailto:${companyContact.email}`} className="inline-flex min-h-8 items-center gap-2 transition hover:text-foreground lg:min-h-0">
                <Mail className="h-4 w-4 text-muted-foreground/70" /> {companyContact.email}
              </a>
            </li>
            <li>
              <a href={`tel:${companyContact.phone.replace(/[^+\d]/g, "")}`} className="inline-flex min-h-8 items-center gap-2 transition hover:text-foreground lg:min-h-0">
                <Phone className="h-4 w-4 text-muted-foreground/70" /> {companyContact.phone}
              </a>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/70" />
              <span>{companyContact.address}</span>
            </li>
          </ul>
          <p className="mt-6 text-sm font-semibold">{t("We accept")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["KHQR", "Visa", "Mastercard", "PayPal"].map((method) => (
              <span key={method} className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-semibold tracking-wide text-foreground/80">
                {method}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="container flex flex-col items-center justify-between gap-3 py-6 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} Explore Travel, Inc. {t("All rights reserved.")}</p>
          <p className="flex gap-5 [&>a]:py-1.5">
            <Link href="/privacy" className="hover:text-foreground">{t("Privacy policy")}</Link>
            <Link href="/terms" className="hover:text-foreground">{t("Terms of service")}</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

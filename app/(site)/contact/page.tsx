import { ArrowRight, CalendarCheck, ChevronDown, Clock3, HelpCircle, Mail, MapPin, MessageCircle, PhoneCall } from "lucide-react";
import Link from "next/link";

import { ContactForm } from "@/components/contact/contact-form";
import { getCurrentUser } from "@/lib/authz";
import { LocalizedText } from "@/lib/language";
import { companyContact, faqs } from "@/lib/site-content";
import { getTelegramBotUsername } from "@/lib/telegram";

export const metadata = {
  title: "Contact us",
  description: "Get help with a booking, payment or trip question from the Explorer team.",
};

export default async function ContactPage() {
  const user = await getCurrentUser();
  const telegram = getTelegramBotUsername();

  const quickLinks = [
    {
      icon: CalendarCheck,
      title: "Manage my booking",
      text: "See your trips, pay, and download invoices.",
      href: user ? "/account/bookings" : "/login?callbackUrl=/account/bookings",
      external: false,
    },
    ...(telegram
      ? [{
          icon: MessageCircle,
          title: "Chat on Telegram",
          text: "Message our team directly from your phone.",
          href: `https://t.me/${telegram}`,
          external: true,
        }]
      : []),
    {
      icon: HelpCircle,
      title: "Read the FAQ",
      text: "Quick answers about booking, payment and cancellations.",
      href: "/faq",
      external: false,
    },
  ];

  const details = [
    { icon: Mail, label: "Email", value: companyContact.email, href: `mailto:${companyContact.email}` },
    { icon: PhoneCall, label: "Phone", value: companyContact.phone, href: `tel:${companyContact.phone.replace(/[^\d+]/g, "")}` },
    { icon: MapPin, label: "Office", value: companyContact.address },
    { icon: Clock3, label: "Support hours", value: companyContact.hours },
  ];

  return (
    <div className="pb-24">
      {/* Header */}
      <section className="page-band relative isolate overflow-hidden pb-14 pt-32 sm:pt-36">
        <div className="container">
          <p className="text-sm font-medium text-white/70"><LocalizedText text="Contact us" /></p>
          <h1 className="mt-2 max-w-2xl text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
            <LocalizedText text="How can we" /> <span className="text-white/55"><LocalizedText text="help?" /></span>
          </h1>
          <p className="mt-4 max-w-xl text-white/70">
            <LocalizedText text="Questions about a trip, a payment or a booking you've made — our travel team is here for you." />
          </p>

          <div className={`mt-10 grid gap-4 ${quickLinks.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {quickLinks.map(({ icon: Icon, title, text, href, external }) => (
              <Link
                key={title}
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="group flex items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-5 text-white transition-colors hover:bg-white/[0.1]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <LocalizedText text={title} />
                    <ArrowRight className="h-4 w-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                  <span className="mt-1 block text-sm text-white/60"><LocalizedText text={text} /></span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Form + details */}
      <section className="container mt-14 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
        <ContactForm defaultName={user?.name ?? ""} defaultEmail={user?.email ?? ""} />

        <aside className="space-y-6 lg:sticky lg:top-28">
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-display text-xl"><LocalizedText text="Other ways to reach us" /></h2>
            <ul className="mt-5 space-y-5">
              {details.map(({ icon: Icon, label, value, href }) => (
                <li key={label} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      <LocalizedText text={label} />
                    </span>
                    {href ? (
                      <a href={href} className="mt-0.5 block break-words font-medium hover:text-primary">{value}</a>
                    ) : (
                      <span className="mt-0.5 block font-medium"><LocalizedText text={value} /></span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-primary p-6 text-primary-foreground">
            <p className="font-display text-lg"><LocalizedText text="Travelling right now?" /></p>
            <p className="mt-2 text-sm text-primary-foreground/80">
              <LocalizedText text="For anything urgent during your trip, call us or contact your tour guide directly — it's the fastest way to get help." />
            </p>
            <a
              href={`tel:${companyContact.phone.replace(/[^\d+]/g, "")}`}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary-foreground px-4 py-2 text-sm font-semibold text-primary hover:opacity-90"
            >
              <PhoneCall className="h-4 w-4" /> {companyContact.phone}
            </a>
          </div>
        </aside>
      </section>

      {/* FAQ */}
      <section className="container mt-20">
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-3xl"><LocalizedText text="Common questions" /></h2>
            <Link href="/faq" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <LocalizedText text="View all FAQs" /> <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card">
            {faqs.map((faq) => (
              <details key={faq.q} className="group px-6 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-medium">
                  <LocalizedText text={faq.q} />
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <p className="-mt-1 pb-5 text-sm leading-relaxed text-muted-foreground"><LocalizedText text={faq.a} /></p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

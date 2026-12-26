import { Mail, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { UserAvatar } from "@/components/account/user-avatar";
import { LocalizedText } from "@/lib/language";

/** Top of every account page: cover photo with the brand gradient, avatar, contact line and profile completion. */
export function AccountHeader({
  name,
  email,
  image,
  location,
  completion,
}: {
  name: string;
  email: string;
  image: string | null;
  location: string;
  completion: number;
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-card print:hidden">
      <div className="relative h-28 sm:h-40">
        <Image
          src="/images/about-angkor-wat.png"
          alt=""
          fill
          priority
          sizes="(min-width: 1320px) 1272px, 100vw"
          className="object-cover object-[60%_55%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-primary/90 via-primary/60 to-sunset/50" />
      </div>

      <div className="px-5 pb-5 sm:px-8 sm:pb-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <Link
              href="/account/profile"
              aria-label="Edit profile photo"
              className="-mt-10 shrink-0 rounded-full ring-4 ring-card transition hover:opacity-90 sm:-mt-12"
            >
              <UserAvatar
                image={image}
                name={name}
                sizes="112px"
                className="h-20 w-20 bg-primary text-2xl text-primary-foreground sm:h-24 sm:w-24 sm:text-3xl"
              />
            </Link>
            <div className="min-w-0 pt-3 sm:pt-4">
              <p className="truncate text-xl font-semibold leading-tight sm:text-2xl">{name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                <span className="inline-flex min-w-0 items-center gap-1">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{email}</span>
                </span>
                {location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {location}
                  </span>
                )}
              </p>
            </div>
          </div>

          <Link
            href="/account/profile"
            className="group block w-full shrink-0 rounded-2xl border border-border bg-secondary/50 px-4 py-3 transition hover:border-primary/30 sm:mt-4 sm:w-64"
          >
            <span className="flex items-center justify-between text-sm">
              <span className="font-medium">
                <LocalizedText text={completion === 100 ? "Profile complete" : "Profile completion"} />
              </span>
              <span className={completion === 100 ? "font-semibold text-emerald-600 dark:text-emerald-400" : "font-semibold text-primary"}>
                {completion}%
              </span>
            </span>
            <span
              className="mt-2 block h-2 overflow-hidden rounded-full bg-border"
              role="progressbar"
              aria-label="Profile completion"
              aria-valuenow={completion}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span
                className={`block h-full rounded-full ${completion === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-primary to-sunset"}`}
                style={{ width: `${completion}%` }}
              />
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

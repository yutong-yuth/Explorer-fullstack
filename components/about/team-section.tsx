import type { TeamMember } from "@prisma/client";
import { ArrowRight, Facebook, Globe, Instagram, Linkedin, MapPin, Send } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Reveal, StaggerCard, StaggerGrid } from "@/components/motion/reveal";
import { LocalizedText } from "@/lib/language";

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.17h1.7L7.4 4.74H5.58l11.09 14.43Z" />
    </svg>
  );
}

const socials = [
  { key: "facebookUrl", label: "Facebook", Icon: Facebook },
  { key: "instagramUrl", label: "Instagram", Icon: Instagram },
  { key: "linkedinUrl", label: "LinkedIn", Icon: Linkedin },
  { key: "telegramUrl", label: "Telegram", Icon: Send },
  { key: "xUrl", label: "X", Icon: XIcon },
  { key: "websiteUrl", label: "Website", Icon: Globe },
] as const;

function SocialLinks({ member }: { member: TeamMember }) {
  const links = socials.filter(({ key }) => member[key]);
  if (links.length === 0) return null;

  return (
    <ul className="mt-3 flex flex-wrap gap-1.5">
      {links.map(({ key, label, Icon }) => (
        <li key={key}>
          <a
            href={member[key]!}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${member.name} on ${label}`}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:border-foreground/30 hover:text-foreground"
          >
            <Icon className="h-3.5 w-3.5" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function MemberCard({ member, badge }: { member: TeamMember; badge: string }) {
  return (
    <article className="group flex h-full flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-secondary">
        <Image
          src={member.photo}
          alt={member.name}
          fill
          sizes="(min-width: 1024px) 25vw, 50vw"
          className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]"
        />
        <PhotoBadge text={badge} />
      </div>
      <h3 className="mt-3 font-semibold">{member.name}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">{member.role}</p>
      {member.bio && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{member.bio}</p>}
      <SocialLinks member={member} />
    </article>
  );
}

type AboutGuide = {
  slug: string;
  name: string;
  profileImage: string;
  guideType: string;
  city: string;
  yearsExperience: number;
  country: { name: string };
};

function PhotoBadge({ text }: { text: string }) {
  return (
    <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-neutral-900 shadow-sm">
      <LocalizedText text={text} />
    </span>
  );
}

function GuideCard({ guide }: { guide: AboutGuide }) {
  return (
    <Link href={`/tour-guides/${guide.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-secondary">
        <Image
          src={guide.profileImage}
          alt={guide.name}
          fill
          sizes="(min-width: 1024px) 25vw, 50vw"
          className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]"
        />
        <PhotoBadge text={guide.guideType === "LOCAL" ? "Local guide" : "International guide"} />
      </div>
      <h3 className="mt-3 font-semibold">{guide.name}</h3>
      <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {guide.city}, {guide.country.name}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {guide.yearsExperience}+ <LocalizedText text="years of experience" />
      </p>
    </Link>
  );
}

/**
 * "The people behind Explorer" on the About page: verified guides, then mentors and team
 * (managed in /admin/team), in one grid. Renders nothing when there is nobody to show.
 */
export function TeamSection({ guides, mentors, team }: { guides: AboutGuide[]; mentors: TeamMember[]; team: TeamMember[] }) {
  if (guides.length === 0 && mentors.length === 0 && team.length === 0) return null;

  return (
    <section id="team" className="container scroll-mt-24 pb-20 sm:pb-28">
      {/* Keeps the hero's "Meet our guides" link working. */}
      <span id="guides" className="block scroll-mt-24" aria-hidden="true" />
      <div className="border-t border-border pt-12">
        <Reveal className="flex items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold sm:text-4xl">
              <LocalizedText text="The people behind Explorer" />
            </h2>
            <p className="mt-2 text-muted-foreground">
              <LocalizedText text="Meet the people who guide our direction and build Explorer every day." />
            </p>
          </div>
          {guides.length > 0 && (
            <Link href="/travel-guides#guides" className="hidden shrink-0 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline sm:inline-flex">
              <LocalizedText text="All guides" /> <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </Reveal>

        <StaggerGrid className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {guides.map((guide) => (
            <StaggerCard key={guide.slug}>
              <GuideCard guide={guide} />
            </StaggerCard>
          ))}
          {mentors.map((member) => (
            <StaggerCard key={member.id}>
              <MemberCard member={member} badge="Mentor" />
            </StaggerCard>
          ))}
          {team.map((member) => (
            <StaggerCard key={member.id}>
              <MemberCard member={member} badge="Team" />
            </StaggerCard>
          ))}
        </StaggerGrid>
      </div>
    </section>
  );
}

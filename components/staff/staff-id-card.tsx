/* eslint-disable @next/next/no-img-element */
import { Logo } from "@/components/logo";
import { initials } from "@/lib/staff-card";
import { cn } from "@/lib/utils";

export interface StaffCardData {
  fullName: string;
  position: string;
  department: string;
  number: string;
  photo: string | null;
  qrImage: string;
  since: string;
  active: boolean;
}

/**
 * Portrait staff ID badge at the real CR80 card ratio (54 × 86 mm).
 * Kept free of client code so it renders on the server and prints cleanly.
 */
export function StaffIdCard({ card, className }: { card: StaffCardData; className?: string }) {
  return (
    <div
      id="staff-card"
      className={cn(
        "relative mx-auto flex aspect-[54/86] w-[300px] flex-col overflow-hidden rounded-[18px] bg-white text-neutral-900 shadow-2xl shadow-black/20 ring-1 ring-black/5 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]",
        className
      )}
    >
      {/* Header band */}
      <div className="relative h-[118px] shrink-0 bg-[hsl(var(--primary))] px-5 pt-4 text-white">
        <div className="flex items-center justify-between">
          <span className="text-[20px] text-white">
            <Logo />
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.18em]">Staff</span>
        </div>
        <svg className="absolute -bottom-px left-0 h-8 w-full" viewBox="0 0 300 32" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 32 C 90 0, 210 0, 300 32 Z" fill="white" />
        </svg>
      </div>

      {/* Photo */}
      <div className="-mt-12 flex justify-center">
        <div className="relative h-[104px] w-[104px] overflow-hidden rounded-full border-[5px] border-white bg-[hsl(var(--sunset))] shadow-md">
          {card.photo ? (
            <img src={card.photo} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-3xl font-semibold text-white">
              {initials(card.fullName)}
            </span>
          )}
        </div>
      </div>

      {/* Identity */}
      <div className="mt-3 px-5 text-center">
        <p className="font-display text-[21px] leading-tight">{card.fullName}</p>
        <p className="mt-1 text-[13px] font-semibold text-[hsl(var(--sunset))]">{card.position}</p>
        <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">{card.department}</p>
      </div>

      {/* QR + number */}
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-dashed border-neutral-200 px-5 pb-5 pt-4">
        <div className="min-w-0 text-left">
          <p className="text-[9px] uppercase tracking-[0.16em] text-neutral-500">Staff no.</p>
          <p className="font-mono text-[15px] font-semibold">{card.number}</p>
          <p className="mt-2 text-[9px] uppercase tracking-[0.16em] text-neutral-500">Since</p>
          <p className="text-[12px] font-medium">{card.since}</p>
          {!card.active && <p className="mt-2 text-[10px] font-semibold uppercase text-red-600">Not active</p>}
        </div>
        <div className="shrink-0 text-center">
          <img src={card.qrImage} alt="QR code to verify this staff card" className="h-[92px] w-[92px] rounded-md" />
          <p className="mt-1 text-[8px] uppercase tracking-[0.14em] text-neutral-500">Scan to verify</p>
        </div>
      </div>
      <div className="h-1.5 shrink-0 bg-[hsl(var(--sunset))]" />
    </div>
  );
}

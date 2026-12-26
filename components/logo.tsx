import { cn } from "@/lib/utils";

/**
 * "Explorer" wordmark. The "o" is a sunset-orange map pin whose tip dips below
 * the baseline. The pin's centre is a cut-out (not a white dot), so the logo
 * works on light pages, dark mode and over the hero video. Letters use
 * currentColor; only the pin carries the accent colour.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Explorer"
      className={cn(
        "group/logo inline-flex select-none items-baseline font-display text-[1.6rem] font-semibold leading-none tracking-[-0.035em] text-current",
        className
      )}
    >
      <span aria-hidden="true">Expl</span>
      <MapPinO />
      <span aria-hidden="true">rer</span>
    </span>
  );
}

function MapPinO() {
  return (
    <svg
      viewBox="0 0 24 32"
      aria-hidden="true"
      className="mx-[0.03em] inline-block h-[0.8em] w-[0.6em] overflow-visible transition-transform duration-300 ease-out group-hover/logo:-translate-y-[0.08em]"
      style={{ marginBottom: "-0.22em" }}
    >
      <path
        fill="hsl(var(--sunset))"
        fillRule="evenodd"
        d="M12 31C12 31 2 19 2 12a10 10 0 0 1 20 0c0 7-10 19-10 19Zm0-23.2a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 1 0 0-8.4Z"
      />
    </svg>
  );
}

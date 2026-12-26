"use client";

import { Heart, Loader2, Trash2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { toggleFavorite } from "@/lib/actions/account";
import { GUEST_FAVORITES_UPDATED_EVENT, getGuestFavoriteSlugs, setGuestFavoriteSlugs } from "@/lib/guest-favorites";
import { useLanguage } from "@/lib/language";

export function FavoriteButton({
  tourSlug,
  tourTitle,
  initialFavorited = false,
  disabled = false,
  className,
  mode = "heart",
  placement = "overlay",
}: {
  tourSlug: string;
  tourTitle: string;
  initialFavorited?: boolean;
  disabled?: boolean;
  className?: string;
  mode?: "heart" | "remove";
  placement?: "overlay" | "inline";
}) {
  const [favorited, setFavorited] = useState(initialFavorited);
  const [isPending, startTransition] = useTransition();
  const { status } = useSession();
  const router = useRouter();
  const { t } = useLanguage();

  useEffect(() => {
    if (status !== "unauthenticated") return;
    try {
      setFavorited(getGuestFavoriteSlugs().includes(tourSlug));
    } catch {
      toast.error(t("Could not read saved favorites."));
    }
  }, [status, tourSlug, t]);

  function handleClick() {
    if (disabled || isPending || status === "loading") return;

    startTransition(async () => {
      try {
        if (status === "unauthenticated") {
          const slugs = getGuestFavoriteSlugs();
          const nextSlugs = favorited ? slugs.filter((slug) => slug !== tourSlug) : [...slugs, tourSlug];
          setGuestFavoriteSlugs(nextSlugs);
          setFavorited(!favorited);
          toast.success(t(favorited ? "Removed from favorites." : "Added to favorites."));
          return;
        }

        const result = await toggleFavorite(tourSlug);
        if (result.requiresLogin) {
          return;
        }
        if (!result.success) {
          toast.error(result.error);
          return;
        }

        setFavorited(result.favorited);
        window.dispatchEvent(new Event(GUEST_FAVORITES_UPDATED_EVENT));
        toast.success(t(result.favorited ? "Added to favorites." : "Removed from favorites."));
        router.refresh();
      } catch {
        toast.error(t("Could not update favorites. Please try again."));
      }
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isPending || status === "loading"}
      aria-label={mode === "remove" || favorited ? `${t("Remove from favorites")}: ${tourTitle}` : `${t("Add to favorites")}: ${tourTitle}`}
      aria-pressed={favorited}
      title={t(favorited ? "Remove from favorites" : "Add to favorites")}
      tabIndex={disabled ? -1 : undefined}
      className={`${placement === "overlay"
        ? "absolute right-3 top-3 z-10 h-9 w-9 bg-white/90 text-neutral-900 shadow-sm backdrop-blur transition-transform hover:scale-105 hover:bg-white"
        : "h-9 w-9 shrink-0 border border-border bg-background text-muted-foreground hover:bg-secondary"
      } inline-flex items-center justify-center rounded-full transition-colors disabled:cursor-wait ${favorited && mode === "heart" ? "text-sunset" : ""} ${className ?? ""}`}
    >
      {isPending ? (
        <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
      ) : mode === "remove" ? (
        <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : (
        <Heart className={`h-[18px] w-[18px] transition-colors ${favorited ? "fill-sunset text-sunset" : ""}`} aria-hidden="true" />
      )}
    </button>
  );
}

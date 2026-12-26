"use client";

import { Heart } from "lucide-react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { getFavoriteCount } from "@/lib/actions/account";
import { GUEST_FAVORITES_UPDATED_EVENT, getGuestFavoriteSlugs } from "@/lib/guest-favorites";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export function HeaderFavorites({ transparent, inverted = false }: { transparent: boolean; inverted?: boolean }) {
  const { status } = useSession();
  const { t } = useLanguage();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function refreshCount() {
      try {
        if (status === "authenticated") {
          const favoriteCount = await getFavoriteCount();
          if (active) setCount(favoriteCount);
        } else if (status === "unauthenticated") {
          const favoriteSlugs = getGuestFavoriteSlugs();
          if (active) setCount(favoriteSlugs.length);
        }
      } catch {
        if (active) toast.error(t("Could not update the favorites count."));
      }
    }

    void refreshCount();
    window.addEventListener(GUEST_FAVORITES_UPDATED_EVENT, refreshCount);
    return () => {
      active = false;
      window.removeEventListener(GUEST_FAVORITES_UPDATED_EVENT, refreshCount);
    };
  }, [status, t]);

  return (
    <Link
      href="/favorites"
      aria-label={count > 0 ? `${t("Favorites")}, ${count} ${t("saved tours")}` : t("Favorites")}
      aria-current={undefined}
      title={t("Favorites")}
      className={cn(
        "relative inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-secondary/80",
        inverted
          ? "text-destination-menu-foreground hover:bg-destination-menu-foreground/10"
          : transparent
            ? "text-white hover:bg-white/10"
            : "text-foreground"
      )}
    >
      <Heart className="h-[18px] w-[18px]" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-sunset px-1 text-[10px] font-bold leading-none text-sunset-foreground">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

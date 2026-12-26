"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Grid2X2, ImageOff, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

type Photo = { url: string; alt: string };

/**
 * Desktop: a photo grid (one large + up to four small) with "Show all photos".
 * Phones: a swipeable carousel with a counter. Any photo opens a full-screen viewer.
 */
export function TourGallery({ images, title }: { images: Photo[]; title: string }) {
  const { t } = useLanguage();
  const photos = images.filter((image) => image.url);
  const [viewer, setViewer] = useState<number | null>(null);

  if (!photos.length) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-3xl bg-secondary text-muted-foreground">
        <ImageOff className="h-8 w-8" aria-hidden="true" />
      </div>
    );
  }

  return (
    <>
      <MobileCarousel photos={photos} title={title} onOpen={setViewer} />

      <div className="relative hidden md:block">
        <div
          className={cn(
            "grid h-[clamp(320px,42vw,500px)] gap-2 overflow-hidden rounded-3xl",
            photos.length === 1 && "grid-cols-1",
            photos.length === 2 && "grid-cols-2",
            photos.length === 3 && "grid-cols-3 grid-rows-2",
            photos.length >= 4 && "grid-cols-4 grid-rows-2"
          )}
        >
          {photos.slice(0, 5).map((photo, index) => (
            <button
              key={photo.url + index}
              type="button"
              onClick={() => setViewer(index)}
              className={cn(
                "group relative overflow-hidden bg-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-primary",
                index === 0 && photos.length >= 3 && "col-span-2 row-span-2",
                index === 1 && photos.length === 4 && "col-span-2"
              )}
              aria-label={`${t("Open photo")} ${index + 1} ${t("of")} ${photos.length}`}
            >
              <Image
                src={photo.url}
                alt={photo.alt || title}
                fill
                priority={index === 0}
                sizes={index === 0 ? "(min-width: 1024px) 50vw, 100vw" : "25vw"}
                className="object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/10" aria-hidden="true" />
            </button>
          ))}
        </div>
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => setViewer(0)}
            className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/95 px-4 py-2 text-sm font-medium text-ink shadow-md backdrop-blur transition hover:bg-white"
          >
            <Grid2X2 className="h-4 w-4" /> {t("Show all photos")} <span className="text-muted-foreground">({photos.length})</span>
          </button>
        )}
      </div>

      <PhotoViewer photos={photos} title={title} index={viewer} onIndex={setViewer} />
    </>
  );
}

function MobileCarousel({ photos, title, onOpen }: { photos: Photo[]; title: string; onOpen: (index: number) => void }) {
  const { t } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);

  function onScroll() {
    const track = trackRef.current;
    if (!track) return;
    setCurrent(Math.round(track.scrollLeft / track.clientWidth));
  }

  return (
    <div className="relative -mx-6 sm:mx-0 md:hidden">
      <div
        ref={trackRef}
        onScroll={onScroll}
        className="flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto overscroll-x-contain sm:rounded-3xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((photo, index) => (
          <button
            key={photo.url + index}
            type="button"
            onClick={() => onOpen(index)}
            className="relative h-full w-full shrink-0 snap-center bg-secondary"
            aria-label={`${t("Open photo")} ${index + 1} ${t("of")} ${photos.length}`}
          >
            <Image src={photo.url} alt={photo.alt || title} fill priority={index === 0} sizes="100vw" className="object-cover" />
          </button>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium tabular-nums text-white backdrop-blur">
            {current + 1} / {photos.length}
          </span>
          <span className="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center gap-1.5" aria-hidden="true">
            {photos.slice(0, 8).map((_, index) => (
              <span key={index} className={cn("h-1.5 rounded-full bg-white shadow transition-all", index === current ? "w-4" : "w-1.5 opacity-60")} />
            ))}
          </span>
        </>
      )}
    </div>
  );
}

function PhotoViewer({
  photos,
  title,
  index,
  onIndex,
}: {
  photos: Photo[];
  title: string;
  index: number | null;
  onIndex: (index: number | null) => void;
}) {
  const { t } = useLanguage();
  const touchX = useRef<number | null>(null);
  const go = useCallback(
    (step: number) => {
      if (index === null) return;
      onIndex((index + step + photos.length) % photos.length);
    },
    [index, onIndex, photos.length]
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go]);

  const photo = index !== null ? photos[index] : null;

  return (
    <DialogPrimitive.Root open={index !== null} onOpenChange={(open) => !open && onIndex(null)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/95 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col outline-none"
          aria-describedby={undefined}
          onTouchStart={(event) => (touchX.current = event.touches[0].clientX)}
          onTouchEnd={(event) => {
            if (touchX.current === null) return;
            const dx = event.changedTouches[0].clientX - touchX.current;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            touchX.current = null;
          }}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
            <DialogPrimitive.Title className="min-w-0 truncate text-sm font-medium">{title}</DialogPrimitive.Title>
            <div className="flex items-center gap-3">
              <span className="text-sm tabular-nums text-white/70">
                {(index ?? 0) + 1} / {photos.length}
              </span>
              <DialogPrimitive.Close className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20" aria-label={t("Close")}>
                <X className="h-5 w-5" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            {photo && (
              <Image
                key={photo.url}
                src={photo.url}
                alt={photo.alt || title}
                fill
                sizes="100vw"
                className="object-contain animate-in fade-in-0 duration-200"
              />
            )}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => go(-1)}
                  className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/25 sm:flex"
                  aria-label={t("Previous photo")}
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/25 sm:flex"
                  aria-label={t("Next photo")}
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}
          </div>

          {photos.length > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto px-4 py-4">
              {photos.map((item, i) => (
                <button
                  key={item.url + i}
                  type="button"
                  onClick={() => onIndex(i)}
                  className={cn(
                    "relative h-14 w-20 shrink-0 overflow-hidden rounded-lg ring-2 transition",
                    i === index ? "opacity-100 ring-white" : "opacity-50 ring-transparent hover:opacity-80"
                  )}
                  aria-label={`${t("Photo")} ${i + 1}`}
                  aria-current={i === index}
                >
                  <Image src={item.url} alt="" fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

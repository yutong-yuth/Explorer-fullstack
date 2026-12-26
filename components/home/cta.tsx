"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { useLanguage } from "@/lib/language";

export function Cta() {
  const { t } = useLanguage();

  return (
    <section className="container py-16 sm:py-24">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="relative isolate overflow-hidden rounded-3xl bg-ink px-6 py-14 text-white sm:px-14 sm:py-16"
      >
        <Image
          src="/images/auth-travel-background.jpg"
          alt=""
          fill
          sizes="(min-width: 1320px) 1272px, 100vw"
          className="-z-10 object-cover opacity-35"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />

        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-xl">
            <h2 className="text-3xl font-semibold sm:text-4xl">{t("Your next adventure starts here.")}</h2>
            <p className="mt-3 text-white/75">
              {t("Browse hundreds of tours across 40+ countries and find the one that's calling you.")}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/tours"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-neutral-900 transition hover:bg-white/90"
            >
              {t("Explore tours")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-12 items-center rounded-full border border-white/30 px-6 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              {t("Plan a trip with us")}
            </Link>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

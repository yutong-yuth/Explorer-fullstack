"use client";

import { motion } from "framer-motion";

import { HeroSearch } from "@/components/home/hero-search";
import { useLanguage } from "@/lib/language";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.15 } },
};

const item = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] as const } },
};

export function Hero() {
  const { t } = useLanguage();

  return (
    <section className="relative flex min-h-[88svh] items-end overflow-hidden bg-ink">
      <div className="absolute inset-0">
        <video
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src="/videos/homepage-hero.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20" />
      </div>

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="container relative z-10 pb-14 pt-36 text-white sm:pb-20"
      >
        <motion.h1 variants={item} className="max-w-3xl text-[2.75rem] font-semibold leading-[1.02] text-balance sm:text-6xl lg:text-7xl">
          {t("Your next journey")} {t("starts here.")}
        </motion.h1>

        <motion.p variants={item} className="mt-5 max-w-lg text-base text-white/80 sm:text-lg">
          {t("Discover amazing destinations and book experiences around the world with Explore.")}
        </motion.p>

        <motion.div variants={item}>
          <HeroSearch className="mt-8 max-w-4xl" />
        </motion.div>

        <motion.dl variants={item} className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-white/75">
          <div className="flex items-baseline gap-1.5">
            <dt>{t("countries")}</dt>
            <dd className="-order-1 font-semibold text-white">40+</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt>{t("travelers")}</dt>
            <dd className="-order-1 font-semibold text-white">120,000+</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt>{t("Average rating")}</dt>
            <dd className="-order-1 font-semibold text-white">4.9/5</dd>
          </div>
        </motion.dl>
      </motion.div>
    </section>
  );
}

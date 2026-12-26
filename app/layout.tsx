import type { Metadata } from "next";
import { Battambang, Inter } from "next/font/google";
import { headers } from "next/headers";

import { Suspense } from "react";

import { NavigationProgress } from "@/components/navigation-progress";
import { Providers } from "@/components/providers";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Khmer OS Battambang (Google Fonts "Battambang"), used when the site is in Khmer.
const battambang = Battambang({
  subsets: ["khmer", "latin"],
  weight: ["300", "400", "700"],
  variable: "--font-battambang",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Explore — Discover the world, one tour at a time",
    template: "%s | Explore",
  },
  description:
    "Explore amazing destinations and book unforgettable tours around the world. Trusted local guides, secure booking, and unbeatable prices.",
  openGraph: {
    title: "Explore — Discover the world, one tour at a time",
    description: "Discover amazing destinations and book unforgettable tours around the world.",
    siteName: "Explore",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Set by middleware.ts: the Content Security Policy only runs scripts carrying this nonce.
  const nonce = headers().get("x-nonce") ?? undefined;

  return (
    <html lang="en" className={`${inter.variable} ${battambang.variable}`} suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          // Browsers hide a nonce from the page once it is read, so the client sees "" here.
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `try { if (localStorage.getItem("explore-theme") === "dark") document.documentElement.classList.add("dark"); const locale = localStorage.getItem("explore-language"); if (locale === "en" || locale === "km") document.documentElement.lang = locale; } catch (error) { console.error("Could not load the saved appearance and language preferences:", error); }`,
          }}
        />
      </head>
      <body>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

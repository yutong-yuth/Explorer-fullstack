const isDev = process.env.NODE_ENV === "development";

/*
 * The pages' Content Security Policy is set per request in middleware.ts, because it carries
 * a fresh nonce each time. API routes return data, never scripts, so they get the strictest one.
 */
const apiContentSecurityPolicy = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera: staff login photo and attendance QR scanner. Location: staff login check.
  // Microphone: voice messages in the Telegram support inbox. Other sites (iframes) get none of these.
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(self), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // Other websites can't embed this site's files (images, audio, JSON) in their pages.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // Old Flash/PDF readers may not load cross-domain policy files from here.
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  // Browsers only honour HSTS over HTTPS, so it is harmless on localhost; skipped in dev anyway.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: isDev ? "next-dev" : ".next",
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "*.amazonaws.com" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "i.pinimg.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
    ],
  },
  experimental: {
    // Lets instrumentation.ts run at startup (in dev it starts the Telegram bot; see lib/telegram-dev-poller.ts).
    instrumentationHook: true,
    serverActions: {
      bodySizeLimit: "5mb",
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: apiContentSecurityPolicy },
          // Keep API answers out of search engines.
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;

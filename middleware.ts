import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const isDev = process.env.NODE_ENV === "development";

/**
 * Content Security Policy, built per request with a fresh random nonce.
 *
 * Only <script> tags carrying this request's nonce may run ('strict-dynamic' then lets them
 * load the rest of the app's code). Next.js adds the nonce to its own scripts automatically
 * when it sees it in the request's CSP header; app/layout.tsx adds it to the theme script.
 * An injected <script> or onclick="…" (XSS) has no nonce, so the browser refuses to run it.
 */
function contentSecurityPolicy(nonce: string) {
  return [
    "default-src 'self'",
    // Dev mode also needs eval for hot reload.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.payway.com.kh https://checkout-sandbox.payway.com.kh https://accounts.google.com https://appleid.apple.com",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

function withSecurityHeaders(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

function toLogin(req: NextRequest, callbackUrl: string) {
  const url = new URL("/login", req.url);
  url.searchParams.set("callbackUrl", callbackUrl);
  return NextResponse.redirect(url);
}

// Server-side enforcement is the real guard here — every admin page and admin
// server action also re-checks the session (see lib/authz.ts). Middleware
// exists to redirect early and keep unauthenticated/unauthorized users out of
// protected UI shells before any data fetching happens.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAdminRoute = pathname.startsWith("/admin");
  const isAccountRoute = pathname.startsWith("/account") || pathname.startsWith("/checkout");

  if (isAdminRoute || isAccountRoute) {
    const token = await getToken({ req, secret: process.env.AUTH_SECRET });

    if (isAdminRoute) {
      if (!token) return toLogin(req, pathname);
      if (!["BOSS", "MANAGER", "ADMIN", "STAFF"].includes(String(token.role))) {
        return NextResponse.redirect(new URL("/", req.url));
      }
    }

    if (isAccountRoute && !token) return toLogin(req, `${pathname}${req.nextUrl.search}`);
  }

  return withSecurityHeaders(req);
}

export const config = {
  // Every page. Not API routes (JSON, no scripts; their headers come from next.config.mjs),
  // Next's static files, or files in /public such as images.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};

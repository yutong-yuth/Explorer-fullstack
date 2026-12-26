import { PrismaAdapter } from "@next-auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import type { NextAuthOptions } from "next-auth";
import AppleProvider from "next-auth/providers/apple";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";

import { prisma } from "@/lib/db";
import { clearFailures, clientIp, recordFailure, tooManyFailures } from "@/lib/rate-limit";
import { getStaffLoginState, requiresStaffLoginCheck, startStaffLoginCheck } from "@/lib/staff-login";
import { loginSchema } from "@/lib/validations";

/** Customers stay signed in for up to 14 days; staff must sign in again after 12 hours. */
const CUSTOMER_SESSION_SECONDS = 14 * 24 * 60 * 60;
const STAFF_SESSION_MS = 12 * 60 * 60 * 1000;

/** Password guessing: 5 wrong passwords per account, or 30 per IP, locks for 15 minutes. */
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_EMAIL = 5;
const MAX_FAILURES_PER_IP = 30;

/**
 * Compared against when the email has no password, so a wrong email takes as long
 * as a wrong password and the login can't be used to find out who has an account.
 */
const DUMMY_HASH = "$2a$12$/OWduvcY/U9N9c.hH/3Et.TaPsAxGzQFzqkHZHudcTodxf.D6PuPK";

/**
 * A short fingerprint of the stored password hash, kept in the session. When the
 * password changes the fingerprint no longer matches, so every other session ends.
 */
function passwordFingerprint(hash: string | null | undefined) {
  return createHash("sha256").update(`${process.env.AUTH_SECRET}:${hash ?? "no-password"}`).digest("base64url").slice(0, 22);
}

export const authOptions: NextAuthOptions = {
  // The Prisma adapter persists Users/Accounts/Sessions in Postgres so both
  // OAuth and credentials users live in the same `User` table with a `role`.
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt", maxAge: CUSTOMER_SESSION_SECONDS },
  pages: {
    signIn: "/login",
    newUser: "/account",
  },
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
    ...(process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET
      ? [
          AppleProvider({
            clientId: process.env.APPLE_CLIENT_ID,
            clientSecret: process.env.APPLE_CLIENT_SECRET,
          }),
        ]
      : []),
    CredentialsProvider({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw, req) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const emailKey = `login:email:${email.toLowerCase()}`;
        const ipKey = `login:ip:${clientIp(req?.headers)}`;
        if (tooManyFailures(emailKey, MAX_FAILURES_PER_EMAIL) || tooManyFailures(ipKey, MAX_FAILURES_PER_IP)) {
          throw new Error("TooManyAttempts");
        }

        const user = await prisma.user.findUnique({ where: { email } });
        // Always run bcrypt (OAuth-only accounts and unknown emails too), so timing reveals nothing.
        const valid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
        if (!user?.password || !valid) {
          recordFailure(emailKey, LOGIN_WINDOW_MS);
          recordFailure(ipKey, LOGIN_WINDOW_MS);
          return null;
        }
        clearFailures(emailKey);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      const signingIn = Boolean(user);
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.loginAt = Date.now();
        // Staff logins must be approved on Telegram before the admin area opens.
        token.staffLoginId = requiresStaffLoginCheck(user.role) ? await startStaffLoginCheck(user.id) : undefined;
      }

      if (token.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id },
          select: { email: true, image: true, name: true, role: true, password: true },
        });
        const fingerprint = dbUser ? passwordFingerprint(dbUser.password) : "";
        if (dbUser && signingIn) token.pwd = fingerprint;
        // The session ends when the password was changed since sign-in, when a staff
        // session is older than 12 hours, or when it predates these checks.
        const ended =
          !dbUser ||
          !token.loginAt ||
          token.pwd !== fingerprint ||
          (requiresStaffLoginCheck(dbUser.role) && Date.now() - token.loginAt > STAFF_SESSION_MS);
        if (dbUser && !ended) {
          token.email = dbUser.email;
          token.name = dbUser.name;
          token.picture = dbUser.image;
          token.role = dbUser.role;
        } else {
          token.id = "";
          token.email = null;
          token.name = null;
          token.picture = null;
          token.role = "USER";
        }
      }

      // Re-read on every request, so a Reject or the 1.5-minute deadline takes effect at once.
      token.staffLogin = token.id && requiresStaffLoginCheck(token.role) ? await getStaffLoginState(token.staffLoginId) : undefined;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.name = token.name;
        session.user.email = token.email;
        session.user.image = token.picture;
        session.user.staffLogin = token.staffLogin;
        session.user.staffLoginId = token.staffLoginId;
      }
      return session;
    },
  },
  events: {
    /**
     * Google/Apple proved this person owns the email. If the account was created with a
     * password but its email was never verified, someone else may have registered it
     * first; drop that password so only the real owner can get in.
     */
    async linkAccount({ user }) {
      const existing = await prisma.user.findUnique({ where: { id: user.id }, select: { emailVerified: true, password: true } });
      if (!existing || existing.emailVerified) return;
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: new Date(), ...(existing.password ? { password: null } : {}) },
      });
    },
  },
  secret: process.env.AUTH_SECRET,
};

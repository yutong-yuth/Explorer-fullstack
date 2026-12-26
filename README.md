# Explore — Travel & Tour Booking Platform

A full-stack travel and tour booking platform: a customer-facing site for discovering
destinations and tours, reading database-managed travel guides, and finding verified
local guides, plus a role-protected admin dashboard for managing content and bookings.
Country detail pages remain at `/countries/[slug]`; the `/countries` index redirects to
the new Travel Guides experience.

Built with Next.js (App Router) + TypeScript, PostgreSQL + Prisma, NextAuth (Auth.js v4),
Tailwind CSS, and Zod.

---

## Stack

| Layer          | Choice                                                        |
| -------------- | -------------------------------------------------------------- |
| Framework      | Next.js 14 (App Router), TypeScript, React 18                  |
| Styling        | Tailwind CSS, custom design tokens (no default shadcn theme)   |
| Database       | PostgreSQL                                                     |
| ORM            | Prisma                                                          |
| Auth           | NextAuth v4 — Credentials (bcrypt) + Google OAuth, JWT sessions |
| Validation     | Zod, shared between client forms and server actions/API routes |
| Mutations      | Next.js Server Actions (`lib/actions/*.ts`)                    |
| Charts         | Recharts (admin dashboard)                                     |

## Languages

The customer-facing site supports English and Khmer. Use the language selector in the
navbar; your choice is saved in this browser. Interface labels and the bundled tour,
destination, and country descriptions are translated. For custom catalog descriptions,
add a matching translation in `lib/language.tsx` to display them in Khmer.

## Payments

Checkout supports ABA PayWay for card payments (Visa/Mastercard) and KHQR, Bakong
static KHQR with manual payment review, plus PayPal Checkout. ABA PayWay and PayPal
default to sandbox mode. Create sandbox credentials
with ABA PayWay and PayPal, then add them to `.env` using the variables in
`.env.example`. The server verifies payment status with the providers before marking
a booking paid. Do not expose or commit merchant secrets. Production payments require
production credentials and an HTTPS public app URL; configure `PAYWAY_ENV` and
`PAYPAL_ENV` as `production` only after onboarding and testing with each provider.

The Bakong account QR is static, so payments are not automatically verified. Users
submit the amount paid; an admin must verify the transfer in Bakong and confirm it
from **Admin → Bookings** before the booking is marked paid. After confirmation, the
customer can choose to send their invoice to Telegram from the booking page. Set
`BAKONG_TEST_MODE="true"` only in a test environment to accept a
smaller test payment (the default test amount shown is $0.10). Set it to false in
production, where the full booking amount is required. This mode does not make the QR
dynamic or verify transfers automatically. The checkout shows a three-minute scan
window, but the timer is a user-interface prompt only and does not invalidate the
static QR code.

After updating an existing database to this version, run `npm run db:push` to add the
Bakong manual-payment and Telegram integration fields before starting the app.

### Profiles and customer feedback

The account area includes editable personal details, profile-photo management, verified
email changes, booking filters, booking and payment summaries, and an owner-only
feedback list. Feedback is stored in the existing `Review` model. Customers can link a
review to one of their past, non-cancelled bookings; edits return it to moderation.
Administrators can search, filter, approve, reject, or delete submissions from
**Admin → Reviews**.

The homepage and tour pages show only feedback that is both approved and explicitly
consented to for public display. Existing reviews are retained during the schema
update, but their public-consent flag defaults to false; they are not exposed
automatically. There are no hard-coded sample testimonials.

### Profile image and email configuration

Uploaded photos (customer profile, tour guide, team) must be JPEG, PNG, or WebP; large
photos are shrunk in the browser first. By default they are stored **in PostgreSQL**
(`StoredImage` table) and served from `/api/images/<id>`, so uploads need no extra account
and work on hosts with a read-only disk such as Vercel. To use Cloudinary instead, set
`IMAGE_STORAGE_PROVIDER="cloudinary"` together with `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (keep these private).

Changing an account email requires a single-use link, stored as a hash and expiring
after 30 minutes. Configure `RESEND_API_KEY` and a verified `EMAIL_FROM` address;
`NEXT_PUBLIC_APP_URL` (or `NEXTAUTH_URL`) must point to the deployed app. Without this
email configuration, users can still edit other profile details, but email changes
are disabled.

### Telegram bot

The optional Telegram integration lets a signed-in customer link their account from
**Account → Settings** for support messaging. After payment is confirmed, the booking
page shows a consent checkbox and a Telegram button. The button stays disabled until
the customer checks the box; clicking it opens the bot, which sends the booking invoice
details and a link to the full account invoice. The one-time invoice link expires after
10 minutes. Customers can message the linked bot to create a support conversation;
admins can reply from **Admin → Telegram support**, and replies are delivered back to
the customer in Telegram.

1. Create a bot with Telegram's [@BotFather](https://t.me/BotFather). Set
   `TELEGRAM_BOT_TOKEN` to the bot token and `TELEGRAM_BOT_USERNAME` to its username
   without the leading `@`.
2. Set `TELEGRAM_WEBHOOK_SECRET` to a private random value (1–256 characters), and
   set `NEXT_PUBLIC_APP_URL` to the public HTTPS address of the deployed app. For
   example, generate a secret with `openssl rand -hex 32`.
3. Configure the Telegram webhook. For example, from a shell with the environment
   variables loaded:

   ```sh
   curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
     -d "url=${NEXT_PUBLIC_APP_URL}/api/telegram/webhook" \
     -d "secret_token=${TELEGRAM_WEBHOOK_SECRET}"
   ```

4. Apply the Prisma schema changes with `npm run db:push`, then restart the app.

The account-link URL is one-time-use and expires after 10 minutes. The invoice button
creates a separate one-time link only for a paid booking; opening it associates the
Telegram chat with that customer's account so they can also contact support. KHQR
invoices are available only after an admin confirms the transfer.
Telegram webhooks require a publicly reachable HTTPS app. On localhost, `npm run dev`
starts the bot by itself: it fetches the bot's messages from Telegram and passes them to
`/api/telegram/webhook` (see `instrumentation.ts` and `lib/telegram-dev-poller.ts`), so no
tunnel or second terminal is needed. Set `TELEGRAM_DEV_POLLING="off"` to disable this and
run `npm run telegram:dev` by hand instead. Production ignores it and uses the webhook.
Telegram delivery errors are logged; failed support replies remain visible in the
admin inbox and can be retried. The Telegram invoice message includes the paid booking
details and a link to the full account invoice (which may require sign-in); it is not
a PDF attachment.

---

## Getting started

### 1. Prerequisites

- Node.js 18.18+
- A PostgreSQL database (local via `postgres.app`/Docker, or a hosted instance —
  Neon, Supabase, Railway, RDS, etc. all work since this is plain Prisma + Postgres)

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Fill in at minimum:

- `DATABASE_URL` — your Postgres connection string
- `AUTH_SECRET` — generate with `openssl rand -base64 32`
- `NEXTAUTH_URL` — `http://localhost:3000` in development
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — from the
  [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
  Add `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI.
  Add both values to `.env`; Google sign-in appears on login and registration only
  when both credentials are configured. Credentials/email-password login works
  without Google.
- `PAYWAY_MERCHANT_ID` / `PAYWAY_API_KEY` and `PAYPAL_CLIENT_ID` /
  `PAYPAL_CLIENT_SECRET` — optional sandbox credentials for checkout testing. See
  [Payments](#payments) below.

### 4. Set up the database

```bash
npm run db:push
npx prisma generate

npm run db:seed      # populate countries, destinations, tours, dates, reviews, and guides
npm run db:seed:destinations # seed the 96-country, 10-region catalog only
npm run db:seed:travel-guides # seed starter travel-guide categories and articles only
```

`npm run db:push` applies the current Prisma schema without resetting the database;
do not add `--accept-data-loss`. Back up production data before applying schema
changes. This repository did not have a baseline migration history, so existing
deployments should continue using the reviewed schema push above unless a migration
baseline has first been established. The profile/feedback SQL update is checked in at
`prisma/migrations/20260721120000_profile_feedback_system/migration.sql` for use with
an established baseline.

The seed script creates two accounts:

| Role  | Email                | Password       |
| ----- | --------------------- | -------------- |
| Admin | `admin@explore.dev`   | `Admin123!`    |
| User  | `traveler@explore.dev`| `Traveler123!` |

**Change or remove these before deploying anywhere public.** They exist only for local
development — see `prisma/seed.ts`.

### 5. Run the app

```bash
npm run dev
```

Visit `http://localhost:3000`. Sign in at `/login` with the seeded admin account to
reach `/admin`.

### 6. Production build

```bash
npm run build
npm run start
```

### 7. Hosting (Vercel + Neon)

1. **Database:** create a free PostgreSQL project on [neon.tech](https://neon.tech)
   (region: Singapore). Copy its *pooled* and *direct* connection strings.
2. **Copy your data** (optional) from local PostgreSQL to Neon:
   ```bash
   pg_dump --no-owner --no-acl -Fc -f explore.dump "postgresql://USER:PASS@localhost:5432/DB"
   pg_restore --no-owner --no-acl -d "NEON_DIRECT_URL" explore.dump
   ```
   Or start empty: `DATABASE_URL="NEON_DIRECT_URL" npx prisma db push && npm run db:seed`.
3. **Website:** import the GitHub repo on [vercel.com](https://vercel.com). Add the
   environment variables from `.env` (Vercel can import a pasted `.env`), with:
   - `DATABASE_URL` = Neon pooled URL + `&pgbouncer=true&connection_limit=1`
   - `AUTH_SECRET` = a new random value (`openssl rand -base64 32`)
   - `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` = the site's `https://` address
   Add them **before** the first deploy (the build reads the database for the sitemap).
   `vercel.json` runs the server functions in Singapore, next to the database.
4. **Telegram:** point the bot at the live site:
   `NEXT_PUBLIC_APP_URL="https://your-site.vercel.app" npm run telegram:webhook`
5. **Schema changes later:** run `npx prisma db push` with the Neon *direct* URL.

---

## Project structure

```
app/
  (site)/            customer-facing pages (share app/(site)/layout.tsx: header + footer)
    page.tsx          home
    countries/        list + [slug] detail
    destinations/     list + [slug] detail
    tours/            list (filters/sort/pagination) + [slug] detail (booking widget)
    login/ register/  auth pages
    account/          customer dashboard (bookings, favorites, settings)
  admin/              admin dashboard (own layout: sidebar, no public header/footer)
    tours/ countries/ destinations/ tour-dates/ bookings/ customers/ reviews/ settings/
  api/
    auth/[...nextauth]/  NextAuth route handler
    auth/register/       credentials sign-up endpoint (rate-limited)
  sitemap.ts, robots.ts, icon.svg

components/
  ui/                 hand-rolled shadcn-style primitives (button, input, dialog, ...)
  layout/              header, footer
  home/ tours/ destinations/ countries/ travel-guides/ tour-guides/ booking/ admin/ auth/

lib/
  auth.ts              NextAuth config (Credentials + Google, Prisma adapter)
  authz.ts              requireUser()/requireAdmin() — server-side auth checks
  db.ts                Prisma client singleton
  queries.ts            public-site data access (filtering, sorting, pagination)
  queries-admin.ts       admin dashboard aggregates
  validations.ts         all Zod schemas
  actions/
    bookings.ts           createBooking() — transactional, checks slot availability
    admin.ts               all admin CRUD server actions
    account.ts              profile update, favorite toggling
  storage.ts             image storage provider abstraction (see below)
  rate-limit.ts           in-memory rate limiter for auth endpoints

prisma/
  schema.prisma           full data model
  seed.ts                 realistic seed data
```

---

## Architecture notes

### Security

- **Middleware** (`middleware.ts`) redirects unauthenticated/unauthorized traffic away
  from `/admin/*` and `/account/*` before any page code runs.
- **Every** admin page and server action additionally calls `requireAdmin()` /
  `requireUser()` from `lib/authz.ts` — middleware is a convenience redirect, not the
  actual authorization boundary. Route protection is never enforced client-side only.
- Passwords are hashed with bcrypt (cost factor 12), never stored or logged in plain
  text. OAuth-only accounts have `password: null`.
- All mutations run through Zod schemas (`lib/validations.ts`) shared between the
  client forms and the server actions, so validation can't be bypassed by calling the
  action directly.
- `/api/auth/register` is rate-limited per IP (see `lib/rate-limit.ts`; swap for a
  shared store like Upstash Redis before running multiple server instances).

### Booking flow & concurrency

`lib/actions/bookings.ts` creates a booking inside a Prisma transaction that:
1. Re-reads the `TourDate` and checks `bookedSlots + travelers <= availableSlots`
2. Snapshots the price (`specialPrice ?? tour.price`) so later price changes don't
   affect existing bookings
3. Generates a booking reference (`EXP-YYYYMMDD-####`), retrying on the rare collision
4. Creates the `Booking` + `BookingTraveler` rows and increments `bookedSlots`

Because this runs inside one transaction, two people booking the last slot at the same
moment can't both succeed.

### Image storage

Tour/country/destination images are stored as plain URL strings in Postgres. Photos
uploaded through the site (profile, guide, team) go through `lib/storage.ts`: Cloudinary
when it is configured, otherwise the `StoredImage` table, served with a one-year cache
from `/api/images/<id>` (each upload gets a new id, so a URL never changes content).
The admin tour form still accepts catalog image URLs directly.

### Why Server Actions instead of a REST API for admin CRUD

Keeps mutations co-located with their Zod schema and auth check, avoids hand-rolling
fetch wrappers, and gets you progressive enhancement for free. `/api/auth/*` remains a
real API route because NextAuth requires it.

---

## What's stubbed / left for you

This is a working full-stack app, not a static mockup — but a few things are
intentionally left as clearly-marked stubs rather than faked:

- **Payments**: ABA PayWay and PayPal sandbox checkout are implemented. Configure the
  credentials listed in `.env.example` and apply the Prisma schema before testing.
- **Image uploads**: see storage abstraction above — URLs work today, direct upload
  needs a provider.
- **Newsletter email delivery**: signups are validated and saved in PostgreSQL; add a
  transactional email provider if subscribers should receive confirmation messages.
- **Password reset / transactional email**: `/forgot-password` explains what's missing
  (a `PasswordResetToken` model + an email provider like Resend or Postmark).
- **Site settings** (`/admin/settings`): placeholder — wire to a `SiteSettings`
  singleton table once you know which homepage copy needs to be editable without a
  deploy.

## License

Provided as a starting point for your own project — no license restrictions implied.

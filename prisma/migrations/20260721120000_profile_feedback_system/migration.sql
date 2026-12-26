BEGIN;

CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "User"
  ADD COLUMN "city" TEXT,
  ADD COLUMN "dateOfBirth" TIMESTAMP(3),
  ADD COLUMN "gender" TEXT,
  ADD COLUMN "bio" VARCHAR(240),
  ADD COLUMN "preferredLanguage" TEXT;

CREATE TABLE "EmailChangeVerification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailChangeVerification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmailChangeVerification_tokenHash_key"
  ON "EmailChangeVerification"("tokenHash");
CREATE UNIQUE INDEX "EmailChangeVerification_userId_key"
  ON "EmailChangeVerification"("userId");
CREATE INDEX "EmailChangeVerification_expiresAt_idx"
  ON "EmailChangeVerification"("expiresAt");

ALTER TABLE "Review"
  ADD COLUMN "title" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "consentToPublish" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "displayName" TEXT,
  ADD COLUMN "showCountry" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "moderationNote" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "bookingId" TEXT,
  ADD COLUMN "reviewedById" TEXT;

UPDATE "Review"
SET "status" = CASE
  WHEN "isPublished" THEN 'APPROVED'::"ReviewStatus"
  ELSE 'PENDING'::"ReviewStatus"
END;

ALTER TABLE "Review"
  ALTER COLUMN "tourId" DROP NOT NULL,
  ALTER COLUMN "isPublished" SET DEFAULT false,
  DROP CONSTRAINT "Review_tourId_fkey",
  ADD CONSTRAINT "Review_tourId_fkey"
    FOREIGN KEY ("tourId") REFERENCES "Tour"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Review_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Review_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Review_bookingId_key" ON "Review"("bookingId");
CREATE INDEX "Review_userId_createdAt_idx" ON "Review"("userId", "createdAt");
CREATE INDEX "Review_status_consentToPublish_createdAt_idx"
  ON "Review"("status", "consentToPublish", "createdAt");

ALTER TABLE "EmailChangeVerification"
  ADD CONSTRAINT "EmailChangeVerification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;

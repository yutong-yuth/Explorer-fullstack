import bcrypt from "bcryptjs";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/db";

/**
 * Work-login passwords the Boss issues to staff.
 *
 * Login passwords are stored as bcrypt hashes and can never be read back. So the
 * Boss can look up a password they *issued*, a second copy is kept here,
 * encrypted with AES-256-GCM under a key derived from AUTH_SECRET. It is only
 * shown while it still opens the account: once the employee changes it, it is
 * their personal password and stays hidden.
 *
 * Raw SQL is used for the column so a running dev server works without
 * regenerating the Prisma client.
 */

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must be set to store issued passwords.");
  return createHash("sha256").update(`${secret}:issued-staff-password`).digest();
}

/**
 * v2 also stores the account's bcrypt hash at the moment of issue. bcrypt is slow on
 * purpose (about a second here), so instead of re-checking the password on every page
 * load we compare hashes: if the account's hash is unchanged, the issued password
 * still works. v1 records (password only) fall back to bcrypt, cached in memory.
 */
function encrypt(plain: string, hash: string | null) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const payload = JSON.stringify({ p: plain, h: hash });
  const body = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return ["v2", iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

function decrypt(stored: string): { plain: string; hash: string | null } | null {
  const [version, iv, tag, body] = stored.split(":");
  if ((version !== "v1" && version !== "v2") || !iv || !tag || !body) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    const text = Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
    if (version === "v1") return { plain: text, hash: null };
    const parsed = JSON.parse(text) as { p: string; h: string | null };
    return { plain: parsed.p, hash: parsed.h };
  } catch {
    return null; // AUTH_SECRET changed or data tampered with
  }
}

/** Results of slow bcrypt checks for v1 records, keyed by a fingerprint of (password, hash). */
const verifiedCache = new Map<string, boolean>();

async function stillOpensAccount(plain: string, currentHash: string, issuedHash: string | null) {
  if (issuedHash) return issuedHash === currentHash;
  const cacheKey = createHash("sha256").update(`${plain}\u0000${currentHash}`).digest("base64");
  const cached = verifiedCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const ok = await bcrypt.compare(plain, currentHash);
  verifiedCache.set(cacheKey, ok);
  return ok;
}

/** Call right after setting the account's password, so the stored hash matches it. */
export async function rememberIssuedPassword(employeeId: string, password: string) {
  const rows = await prisma.$queryRaw<{ hash: string | null }[]>`
    SELECT u."password" AS hash FROM "Employee" e LEFT JOIN "User" u ON u."id" = e."userId" WHERE e."id" = ${employeeId}`;
  await prisma.$executeRaw`UPDATE "Employee" SET "issuedPassword" = ${encrypt(password, rows[0]?.hash ?? null)} WHERE "id" = ${employeeId}`;
}

export async function forgetIssuedPassword(employeeId: string) {
  await prisma.$executeRaw`UPDATE "Employee" SET "issuedPassword" = NULL WHERE "id" = ${employeeId}`;
}

export type IssuedPasswordState =
  | { state: "issued"; password: string }
  | { state: "personal" } // the employee changed it
  | { state: "unknown" }; // created before this feature, or by the employee themselves

/** Boss only: the issued password for each linked employee, if it still works. */
export async function getIssuedPasswords(employeeIds: string[]) {
  const result = new Map<string, IssuedPasswordState>();
  if (employeeIds.length === 0) return result;

  const rows = await prisma.$queryRaw<{ id: string; issued: string | null; hash: string | null }[]>`
    SELECT e."id", e."issuedPassword" AS issued, u."password" AS hash
    FROM "Employee" e LEFT JOIN "User" u ON u."id" = e."userId"
    WHERE e."id" = ANY(${employeeIds})`;

  await Promise.all(
    rows.map(async (row) => {
      const issued = row.issued ? decrypt(row.issued) : null;
      if (!issued || !row.hash) {
        result.set(row.id, { state: "unknown" });
        return;
      }
      const stillValid = await stillOpensAccount(issued.plain, row.hash, issued.hash);
      if (stillValid && !issued.hash) {
        // Upgrade an old record so the next check is instant.
        await prisma.$executeRaw`UPDATE "Employee" SET "issuedPassword" = ${encrypt(issued.plain, row.hash)} WHERE "id" = ${row.id}`;
      }
      result.set(row.id, stillValid ? { state: "issued", password: issued.plain } : { state: "personal" });
    })
  );
  return result;
}

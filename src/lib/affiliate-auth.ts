import crypto from "crypto";
import { cookies } from "next/headers";

export const AFFILIATE_COOKIE_NAME = "ladynaco_affiliate_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 days

function getAffiliateSessionSecret(): string {
  return (
    process.env.AFFILIATE_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "ladynaco-affiliate-default-secret"
  );
}

export function hashAffiliatePassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("60")) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function verifyAffiliatePassword(
  candidate: string,
  storedHash: string,
  fallbackPhone?: string
): boolean {
  const trimmedCandidate = candidate.trim();
  if (!trimmedCandidate) return false;

  if (storedHash && storedHash.startsWith("scrypt:")) {
    const parts = storedHash.split(":");
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;

    const derived = crypto.scryptSync(trimmedCandidate, salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  // Fallback for legacy affiliates created before password support:
  // allow login using their registered phone number digits.
  if (fallbackPhone) {
    const candidateDigits = normalizePhoneDigits(trimmedCandidate);
    const phoneDigits = normalizePhoneDigits(fallbackPhone);
    if (candidateDigits.length >= 9 && candidateDigits === phoneDigits) {
      return true;
    }
  }

  return false;
}

export function createAffiliateSessionToken(affiliateId: string): string {
  const secret = getAffiliateSessionSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const normalizedId = affiliateId.trim().toUpperCase();
  const payload = `${normalizedId}|${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return `${payload}.${signature}`;
}

export function verifyAffiliateSessionToken(
  token: string | undefined
): { affiliateId: string } | null {
  if (!token) return null;

  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return null;

  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  if (!payload || !signature) return null;

  const [affiliateId, expiresAtRaw] = payload.split("|");
  if (!affiliateId || !expiresAtRaw) return null;

  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", getAffiliateSessionSecret())
    .update(payload)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;

  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  return { affiliateId };
}

export async function getAuthenticatedAffiliateId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AFFILIATE_COOKIE_NAME)?.value;
  const verified = verifyAffiliateSessionToken(token);
  return verified?.affiliateId ?? null;
}

export function getAffiliateCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

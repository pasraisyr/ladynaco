import crypto from "crypto";
import { cookies } from "next/headers";

export const REF_COOKIE_NAME = "ladynaco_ref";
export const INVITE_COOKIE_NAME = "ladynaco_invite";

const REF_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const INVITE_COOKIE_MAX_AGE = 60 * 60 * 2; // 2 hours

function getReferralSecret(): Buffer {
  const raw =
    process.env.AFFILIATE_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "ladynaco-referral-default-secret";
  return crypto
    .createHash("sha256")
    .update(`ladynaco-ref-v1:${raw}`)
    .digest();
}

function xorKeystream(key: Buffer, nonce: Buffer, length: number): Buffer {
  const out = Buffer.alloc(length);
  let offset = 0;
  let counter = 0;
  while (offset < length) {
    const block = crypto
      .createHmac("sha256", key)
      .update(nonce)
      .update(Buffer.from([counter]))
      .digest();
    const take = Math.min(block.length, length - offset);
    block.copy(out, offset, 0, take);
    offset += take;
    counter += 1;
  }
  return out;
}

/**
 * Generates a deterministic, opaque, tamper-proof URL token for an Affiliate ID.
 * Changing any character invalidates the HMAC tag, and the affiliate ID is not readable.
 */
export function encodeReferralToken(affiliateId: string): string {
  const cleanId = affiliateId.trim().toUpperCase();
  if (!cleanId) return "";

  const key = getReferralSecret();
  const plain = Buffer.from(cleanId, "utf8");

  // Deterministic 8-byte nonce derived from affiliateId + secret so the link stays stable
  const nonce = crypto
    .createHmac("sha256", key)
    .update(`nonce:${cleanId}`)
    .digest()
    .subarray(0, 8);

  const mask = xorKeystream(key, nonce, plain.length);
  const cipher = Buffer.alloc(plain.length);
  for (let i = 0; i < plain.length; i++) {
    cipher[i] = plain[i] ^ mask[i];
  }

  // 8-byte MAC tag authenticating nonce + ciphertext
  const tag = crypto
    .createHmac("sha256", key)
    .update("tag:")
    .update(nonce)
    .update(cipher)
    .digest()
    .subarray(0, 8);

  return Buffer.concat([nonce, tag, cipher]).toString("base64url");
}

/**
 * Verifies and decodes an opaque referral token back to the Affiliate ID.
 * Returns null if the token was tampered with or invalid.
 */
export function decodeReferralToken(token: string | undefined): string | null {
  if (!token) return null;

  let raw: Buffer;
  try {
    raw = Buffer.from(token.trim(), "base64url");
  } catch {
    return null;
  }

  // Minimum: 8 (nonce) + 8 (tag) + 1 (payload)
  if (raw.length < 17 || raw.length > 80) return null;

  const nonce = raw.subarray(0, 8);
  const tag = raw.subarray(8, 16);
  const cipher = raw.subarray(16);

  const key = getReferralSecret();
  const expectedTag = crypto
    .createHmac("sha256", key)
    .update("tag:")
    .update(nonce)
    .update(cipher)
    .digest()
    .subarray(0, 8);

  if (!crypto.timingSafeEqual(tag, expectedTag)) {
    return null;
  }

  const mask = xorKeystream(key, nonce, cipher.length);
  const plain = Buffer.alloc(cipher.length);
  for (let i = 0; i < cipher.length; i++) {
    plain[i] = cipher[i] ^ mask[i];
  }

  const decoded = plain.toString("utf8").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(decoded)) {
    return null;
  }

  return decoded;
}

export async function getActiveRefFromCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(REF_COOKIE_NAME)?.value;
  return decodeReferralToken(token);
}

export async function getPendingInviteCodeFromCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(INVITE_COOKIE_NAME)?.value?.trim().toUpperCase();
  if (!raw || !/^[A-Z0-9-]{4,32}$/.test(raw)) return null;
  return raw;
}

export function getRefCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REF_COOKIE_MAX_AGE,
  };
}

export function getInviteCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: INVITE_COOKIE_MAX_AGE,
  };
}

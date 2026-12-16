import crypto from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "ladynaco_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type AdminRole = "admin" | "finance";

export interface AdminSession {
  email: string;
  role: AdminRole;
  label: string;
}

interface ConfiguredAccount {
  email: string;
  password: string;
  role: AdminRole;
  label: string;
}

function getConfiguredAccounts(): ConfiguredAccount[] {
  const accounts: ConfiguredAccount[] = [];

  const adminEmail = (
    process.env.ADMIN_EMAIL?.trim() || "nacozy696@gmail.com"
  ).toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || "";
  if (adminPassword) {
    accounts.push({
      email: adminEmail,
      password: adminPassword,
      role: "admin",
      label: "Admin Utama",
    });
  }

  const financeEmail = (
    process.env.FINANCE_EMAIL?.trim() || "account@ladynaco.com"
  ).toLowerCase();
  const financePassword = process.env.FINANCE_PASSWORD?.trim() || "";
  if (financePassword) {
    accounts.push({
      email: financeEmail,
      password: financePassword,
      role: "finance",
      label: "Akaun / Semak Duit",
    });
  }

  return accounts;
}

function getSessionSecret(): string {
  const secret =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.FINANCE_PASSWORD?.trim();
  if (!secret) {
    throw new Error("ADMIN_PASSWORD is not configured.");
  }
  return secret;
}

export function isAdminPasswordConfigured(): boolean {
  return getConfiguredAccounts().length > 0;
}

function safePasswordMatch(candidate: string, expected: string): boolean {
  const candidateHash = crypto.createHash("sha256").update(candidate).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(candidateHash, expectedHash);
}

export function verifyAdminCredentials(
  email: string,
  password: string
): AdminSession | null {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) return null;

  const accounts = getConfiguredAccounts();
  for (const acc of accounts) {
    if (
      acc.email === normalizedEmail &&
      safePasswordMatch(password, acc.password)
    ) {
      return {
        email: acc.email,
        role: acc.role,
        label: acc.label,
      };
    }
  }
  return null;
}

export function createAdminSessionToken(session: AdminSession): string {
  const secret = getSessionSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = `${session.role}|${session.email}|${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return `${payload}.${signature}`;
}

export function verifyAdminSessionToken(
  token: string | undefined
): AdminSession | null {
  if (!token || !isAdminPasswordConfigured()) return null;

  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return null;

  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  if (!payload || !signature) return null;

  const parts = payload.split("|");
  if (parts.length !== 3) return null;

  const [roleRaw, email, expiresAtRaw] = parts;
  if ((roleRaw !== "admin" && roleRaw !== "finance") || !email) return null;

  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;

  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  const role: AdminRole = roleRaw;
  return {
    email,
    role,
    label: role === "finance" ? "Akaun / Semak Duit" : "Admin Utama",
  };
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return Boolean(await getAdminSession());
}

export function getAdminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

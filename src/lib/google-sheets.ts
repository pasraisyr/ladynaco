import crypto from "crypto";
import { hashAffiliatePassword, normalizePhoneDigits } from "./affiliate-auth";
import { encodeReferralToken } from "./referral-token";

export type RegistrationStatus = "Pending" | "Verified" | "Rejected";
export type AffiliateStatus = "Active" | "Inactive";
export type CommissionStatus = "Unpaid" | "Credited";
export type InviteStatus = "Unused" | "Used" | "Revoked";

export interface RegistrationRecord {
  rowNumber: number;
  timestamp: string;
  name: string;
  email: string;
  phone: string;
  status: RegistrationStatus;
  affiliateId: string;
  affiliateName: string;
  commissionStatus: CommissionStatus;
  packageName: string;
  inviteCode: string;
  ownAffiliateId: string;
}

export interface AffiliateRecord {
  rowNumber: number;
  timestamp: string;
  affiliateId: string;
  name: string;
  email: string;
  phone: string;
  status: AffiliateStatus;
  passwordHash: string;
  uplineId: string;
}

export interface PublicAffiliateSummary {
  rowNumber: number;
  timestamp: string;
  affiliateId: string;
  referralToken: string;
  name: string;
  email: string;
  phone: string;
  status: AffiliateStatus;
  hasPassword: boolean;
  uplineId: string;
}

export interface InviteRecord {
  rowNumber: number;
  timestamp: string;
  code: string;
  uplineId: string;
  uplineName: string;
  packageName: string;
  note: string;
  status: InviteStatus;
  usedAt: string;
  usedBy: string;
}

export interface NewRegistrationInput {
  name: string;
  email: string;
  phone: string;
  affiliateId?: string;
  affiliateName?: string;
  status?: RegistrationStatus;
  packageName?: string;
  inviteCode?: string;
  ownAffiliateId?: string;
}

export interface NewAffiliateInput {
  affiliateId?: string;
  name: string;
  email?: string;
  phone: string;
  password?: string;
  uplineId?: string;
}

export interface NewInviteInput {
  uplineId?: string;
  packageName: string;
  note?: string;
}

export type SheetsBackendMode = "apps-script" | "service-account" | "unconfigured";

export function toPublicAffiliate(record: AffiliateRecord): PublicAffiliateSummary {
  return {
    rowNumber: record.rowNumber,
    timestamp: record.timestamp,
    affiliateId: record.affiliateId,
    referralToken: encodeReferralToken(record.affiliateId),
    name: record.name,
    email: record.email,
    phone: record.phone,
    status: record.status,
    hasPassword: Boolean(record.passwordHash),
    uplineId: record.uplineId || "DIRECT",
  };
}

export function getSheetsConfigStatus(): {
  configured: boolean;
  mode: SheetsBackendMode;
  sheetId: string | null;
} {
  const appsScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL?.trim();
  const sheetId = process.env.GOOGLE_SHEET_ID?.trim() || null;
  const serviceEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.trim();

  if (appsScriptUrl) {
    return { configured: true, mode: "apps-script", sheetId };
  }

  if (sheetId && serviceEmail && privateKey) {
    return { configured: true, mode: "service-account", sheetId };
  }

  return { configured: false, mode: "unconfigured", sheetId };
}

export function normalizeStatus(raw: unknown): RegistrationStatus {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val === "verified" || val === "sah" || val === "approved") {
    return "Verified";
  }
  if (val === "rejected" || val === "tolak" || val === "ditolak") {
    return "Rejected";
  }
  return "Pending";
}

export function normalizeAffiliateStatus(raw: unknown): AffiliateStatus {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val === "inactive" || val === "disabled" || val === "tidak aktif") {
    return "Inactive";
  }
  return "Active";
}

export function normalizeCommissionStatus(raw: unknown): CommissionStatus {
  const val = String(raw ?? "").trim().toLowerCase();
  if (
    val === "credited" ||
    val === "paid" ||
    val === "sudah kredit" ||
    val === "dah kredit"
  ) {
    return "Credited";
  }
  return "Unpaid";
}

export function normalizeInviteStatus(raw: unknown): InviteStatus {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val === "used" || val === "digunakan") {
    return "Used";
  }
  if (val === "revoked" || val === "batal" || val === "dibatalkan") {
    return "Revoked";
  }
  return "Unused";
}

export function sanitizeAffiliateCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
}

export function sanitizeInviteCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
}

function generateInviteCode(existing: InviteRecord[]): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const used = new Set(existing.map((i) => i.code.toUpperCase()));
  for (let attempt = 0; attempt < 50; attempt++) {
    const bytes = crypto.randomBytes(6);
    let suffix = "";
    for (let i = 0; i < 6; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    const candidate = `LN-${suffix}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `LN-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function formatMalaysiaTimestamp(date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(",", "");
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleAccessToken(): Promise<string> {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawKey = process.env.GOOGLE_PRIVATE_KEY?.trim();

  if (!clientEmail || !rawKey) {
    throw new Error("Google Service Account credentials are missing.");
  }

  const privateKey = rawKey.replace(/\\n/g, "\n");
  const now = Math.floor(Date.now() / 1000);

  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(privateKey));
  const jwt = `${signingInput}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Google OAuth error (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error("Google OAuth did not return an access token.");
  }

  return tokenData.access_token;
}

function getSheetTabs() {
  const clientsTab = process.env.GOOGLE_SHEET_TAB?.trim() || "Sheet1";
  const affiliatesTab = process.env.GOOGLE_AFFILIATES_TAB?.trim() || "Affiliates";
  const invitesTab = process.env.GOOGLE_INVITES_TAB?.trim() || "Invites";
  return {
    clientsTab,
    clientsRange: `${clientsTab}!A:K`,
    affiliatesTab,
    affiliatesRange: `${affiliatesTab}!A:H`,
    invitesTab,
    invitesRange: `${invitesTab}!A:I`,
  };
}

async function parseAppsScriptResponse<T>(
  res: Response,
  method: "GET" | "POST"
): Promise<T> {
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `Google Apps Script menolak akses (${res.status}). Pastikan tetapan Deploy → Manage deployments → Edit: "Execute as" = Me dan "Who has access" = Anyone (Sesiapa sahaja), kemudian klik Deploy.`
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    throw new Error(`Apps Script ${method} error (${res.status}).`);
  }

  if (!contentType.includes("application/json")) {
    throw new Error(
      `Google Apps Script memulangkan respons bukan JSON (${contentType || "HTML"}). Semak semula kod doGet/doPost dan pastikan akses deployment ialah "Anyone".`
    );
  }

  return (await res.json()) as T;
}

function parseClientRows(values: string[][]): RegistrationRecord[] {
  if (!Array.isArray(values) || values.length === 0) {
    return [];
  }

  const firstRow = values[0].map((cell) => String(cell ?? "").trim().toLowerCase());
  const hasHeader =
    firstRow[0]?.includes("tarikh") ||
    firstRow[0]?.includes("timestamp") ||
    firstRow[0]?.includes("date") ||
    firstRow[1] === "nama" ||
    firstRow[1] === "name";

  const startIndex = hasHeader ? 1 : 0;
  const records: RegistrationRecord[] = [];

  for (let i = startIndex; i < values.length; i++) {
    const row = values[i] ?? [];
    const timestamp = String(row[0] ?? "").trim();
    const name = String(row[1] ?? "").trim();
    const email = String(row[2] ?? "").trim();
    const phone = String(row[3] ?? "").trim();
    const status = normalizeStatus(row[4]);
    const affiliateId = String(row[5] ?? "").trim() || "DIRECT";
    const affiliateName = String(row[6] ?? "").trim() || "-";
    const commissionStatus = normalizeCommissionStatus(row[7]);
    const packageName = String(row[8] ?? "").trim() || "-";
    const inviteCode = String(row[9] ?? "").trim() || "-";
    const ownAffiliateId = String(row[10] ?? "").trim() || "-";

    if (!name && !email && !phone) continue;

    records.push({
      rowNumber: i + 1,
      timestamp,
      name,
      email,
      phone,
      status,
      affiliateId,
      affiliateName,
      commissionStatus,
      packageName,
      inviteCode,
      ownAffiliateId,
    });
  }

  return records.reverse();
}

function parseAffiliateRows(values: string[][]): AffiliateRecord[] {
  if (!Array.isArray(values) || values.length === 0) {
    return [];
  }

  const firstRow = values[0].map((cell) => String(cell ?? "").trim().toLowerCase());
  const hasHeader =
    firstRow[0]?.includes("tarikh") ||
    firstRow[0]?.includes("timestamp") ||
    firstRow[1]?.includes("affiliate") ||
    firstRow[2] === "nama" ||
    firstRow[2] === "name";

  const startIndex = hasHeader ? 1 : 0;
  const records: AffiliateRecord[] = [];

  for (let i = startIndex; i < values.length; i++) {
    const row = values[i] ?? [];
    const timestamp = String(row[0] ?? "").trim();
    const affiliateId = String(row[1] ?? "").trim();
    const name = String(row[2] ?? "").trim();
    const email = String(row[3] ?? "").trim();
    const phone = String(row[4] ?? "").trim();
    const status = normalizeAffiliateStatus(row[5]);
    const passwordHash = String(row[6] ?? "").trim();
    const uplineId = String(row[7] ?? "").trim() || "DIRECT";

    if (!affiliateId && !name) continue;

    records.push({
      rowNumber: i + 1,
      timestamp,
      affiliateId,
      name,
      email,
      phone,
      status,
      passwordHash,
      uplineId,
    });
  }

  return records.reverse();
}

function parseInviteRows(values: string[][]): InviteRecord[] {
  if (!Array.isArray(values) || values.length === 0) {
    return [];
  }

  const firstRow = values[0].map((cell) => String(cell ?? "").trim().toLowerCase());
  const hasHeader =
    firstRow[0]?.includes("tarikh") ||
    firstRow[0]?.includes("timestamp") ||
    firstRow[1]?.includes("kod") ||
    firstRow[1]?.includes("code");

  const startIndex = hasHeader ? 1 : 0;
  const records: InviteRecord[] = [];

  for (let i = startIndex; i < values.length; i++) {
    const row = values[i] ?? [];
    const timestamp = String(row[0] ?? "").trim();
    const code = String(row[1] ?? "").trim().toUpperCase();
    const uplineId = String(row[2] ?? "").trim() || "DIRECT";
    const uplineName = String(row[3] ?? "").trim() || "Direct HQ";
    const packageName = String(row[4] ?? "").trim() || "-";
    const note = String(row[5] ?? "").trim();
    const status = normalizeInviteStatus(row[6]);
    const usedAt = String(row[7] ?? "").trim();
    const usedBy = String(row[8] ?? "").trim();

    if (!code) continue;

    records.push({
      rowNumber: i + 1,
      timestamp,
      code,
      uplineId,
      uplineName,
      packageName,
      note,
      status,
      usedAt,
      usedBy,
    });
  }

  return records.reverse();
}

interface AppsScriptGetPayload {
  version?: number;
  supportsStatusUpdate?: boolean;
  supportsAffiliates?: boolean;
  supportsCommission?: boolean;
  supportsInvites?: boolean;
  rows?: string[][];
  affiliateRows?: string[][];
  inviteRows?: string[][];
  registrations?: RegistrationRecord[];
  error?: string;
}

async function fetchAppsScriptGet(): Promise<AppsScriptGetPayload> {
  const url = new URL(process.env.GOOGLE_APPS_SCRIPT_URL!.trim());
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim();
  if (secret) {
    url.searchParams.set("secret", secret);
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });

  const data = await parseAppsScriptResponse<AppsScriptGetPayload>(res, "GET");
  if (data.error) {
    throw new Error(data.error);
  }
  return data;
}

async function ensureServiceAccountSheetTab(
  accessToken: string,
  sheetId: string,
  tabName: string,
  headers: string[],
  headerRange: string
): Promise<void> {
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    sheetId
  )}?fields=sheets.properties.title`;
  const metaRes = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  if (!metaRes.ok) return;

  const meta = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const exists = meta.sheets?.some((s) => s.properties?.title === tabName);

  if (exists) return;

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: tabName } } }],
      }),
      cache: "no-store",
    }
  );

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(`${tabName}!${headerRange}`)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [headers] }),
      cache: "no-store",
    }
  );
}

export async function listAllSheetData(): Promise<{
  registrations: RegistrationRecord[];
  affiliates: AffiliateRecord[];
  invites: InviteRecord[];
  supportsStatusUpdate: boolean;
  supportsAffiliates: boolean;
  supportsCommission: boolean;
  supportsInvites: boolean;
}> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  if (config.mode === "apps-script") {
    const data = await fetchAppsScriptGet();
    const supportsStatusUpdate = Boolean(
      data.supportsStatusUpdate || (typeof data.version === "number" && data.version >= 2)
    );
    const supportsAffiliates = Boolean(
      data.supportsAffiliates || (typeof data.version === "number" && data.version >= 3)
    );
    const supportsCommission = Boolean(
      data.supportsCommission || (typeof data.version === "number" && data.version >= 4)
    );
    const supportsInvites = Boolean(
      data.supportsInvites || (typeof data.version === "number" && data.version >= 5)
    );

    const registrations = Array.isArray(data.registrations)
      ? data.registrations
          .map((item) => ({
            ...item,
            status: normalizeStatus(item.status),
            affiliateId: item.affiliateId || "DIRECT",
            affiliateName: item.affiliateName || "-",
            commissionStatus: normalizeCommissionStatus(item.commissionStatus),
            packageName: item.packageName || "-",
            inviteCode: item.inviteCode || "-",
            ownAffiliateId: item.ownAffiliateId || "-",
          }))
          .reverse()
      : parseClientRows(data.rows ?? []);

    const affiliates = parseAffiliateRows(data.affiliateRows ?? []);
    const invites = parseInviteRows(data.inviteRows ?? []);

    return {
      registrations,
      affiliates,
      invites,
      supportsStatusUpdate,
      supportsAffiliates,
      supportsCommission,
      supportsInvites,
    };
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const {
    clientsRange,
    affiliatesTab,
    affiliatesRange,
    invitesTab,
    invitesRange,
  } = getSheetTabs();

  const clientsRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(clientsRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!clientsRes.ok) {
    const errText = await clientsRes.text();
    throw new Error(`Google Sheets read error (${clientsRes.status}): ${errText}`);
  }

  const clientsData = (await clientsRes.json()) as { values?: string[][] };

  let affiliateValues: string[][] = [];
  const affRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(affiliatesRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (affRes.ok) {
    const affData = (await affRes.json()) as { values?: string[][] };
    affiliateValues = affData.values ?? [];
  } else if (affRes.status === 400) {
    await ensureServiceAccountSheetTab(
      accessToken,
      sheetId,
      affiliatesTab,
      [
        "Tarikh & Masa",
        "Affiliate ID",
        "Nama",
        "Email",
        "No Telefon",
        "Status",
        "Password Hash",
        "Upline ID",
      ],
      "A1:H1"
    );
  }

  let inviteValues: string[][] = [];
  const invRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(invitesRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (invRes.ok) {
    const invData = (await invRes.json()) as { values?: string[][] };
    inviteValues = invData.values ?? [];
  } else if (invRes.status === 400) {
    await ensureServiceAccountSheetTab(
      accessToken,
      sheetId,
      invitesTab,
      [
        "Tarikh & Masa",
        "Kod Jemputan",
        "Upline ID",
        "Nama Upline",
        "Pakej",
        "Nota",
        "Status",
        "Digunakan Pada",
        "Digunakan Oleh",
      ],
      "A1:I1"
    );
  }

  return {
    registrations: parseClientRows(clientsData.values ?? []),
    affiliates: parseAffiliateRows(affiliateValues),
    invites: parseInviteRows(inviteValues),
    supportsStatusUpdate: true,
    supportsAffiliates: true,
    supportsCommission: true,
    supportsInvites: true,
  };
}

export async function findActiveAffiliateById(
  rawAffiliateId: string
): Promise<AffiliateRecord | null> {
  const code = sanitizeAffiliateCode(rawAffiliateId);
  if (!code) return null;

  const config = getSheetsConfigStatus();
  if (!config.configured) return null;

  const { affiliates } = await listAllSheetData();
  const match = affiliates.find(
    (item) => item.affiliateId.toUpperCase() === code && item.status === "Active"
  );
  return match ?? null;
}

export async function findAffiliateByIdentifier(
  identifier: string
): Promise<AffiliateRecord | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;

  const config = getSheetsConfigStatus();
  if (!config.configured) return null;

  const { affiliates } = await listAllSheetData();
  const code = sanitizeAffiliateCode(trimmed);
  const lowerEmail = trimmed.toLowerCase();
  const phoneDigits = normalizePhoneDigits(trimmed);

  const byId = affiliates.find(
    (item) => item.affiliateId.toUpperCase() === code
  );
  if (byId) return byId;

  if (lowerEmail.includes("@")) {
    const byEmail = affiliates.find(
      (item) => item.email.trim().toLowerCase() === lowerEmail
    );
    if (byEmail) return byEmail;
  }

  if (phoneDigits.length >= 9) {
    const byPhone = affiliates.find(
      (item) => normalizePhoneDigits(item.phone) === phoneDigits
    );
    if (byPhone) return byPhone;
  }

  return null;
}

export async function findInviteByCode(
  rawCode: string
): Promise<InviteRecord | null> {
  const code = sanitizeInviteCode(rawCode);
  if (!code) return null;

  const config = getSheetsConfigStatus();
  if (!config.configured) return null;

  const { invites } = await listAllSheetData();
  return invites.find((item) => item.code.toUpperCase() === code) ?? null;
}

function generateNextAffiliateId(existing: AffiliateRecord[]): string {
  const used = new Set(existing.map((a) => a.affiliateId.toUpperCase()));
  let counter = existing.length + 1;
  while (true) {
    const candidate = `LN${String(counter).padStart(3, "0")}`;
    if (!used.has(candidate)) {
      return candidate;
    }
    counter++;
  }
}

export async function createAffiliate(
  input: NewAffiliateInput
): Promise<{ affiliate: AffiliateRecord; initialPassword: string }> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  const { affiliates, supportsAffiliates } = await listAllSheetData();
  if (config.mode === "apps-script" && !supportsAffiliates) {
    throw new Error("APPS_SCRIPT_V3_REQUIRED");
  }

  const customCode = input.affiliateId
    ? sanitizeAffiliateCode(input.affiliateId)
    : "";
  const affiliateId = customCode || generateNextAffiliateId(affiliates);

  if (
    affiliates.some(
      (existing) => existing.affiliateId.toUpperCase() === affiliateId.toUpperCase()
    )
  ) {
    throw new Error(`Kod Affiliate "${affiliateId}" sudah wujud. Sila guna kod lain.`);
  }

  const timestamp = formatMalaysiaTimestamp();
  const name = input.name.trim();
  const email = (input.email ?? "").trim();
  const phone = input.phone.trim();
  const status: AffiliateStatus = "Active";
  const initialPassword =
    input.password?.trim() || normalizePhoneDigits(phone) || affiliateId;
  const passwordHash = hashAffiliatePassword(initialPassword);
  const uplineId = input.uplineId?.trim().toUpperCase() || "DIRECT";

  if (config.mode === "apps-script") {
    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "addAffiliate",
        timestamp,
        affiliateId,
        name,
        email,
        phone,
        status,
        passwordHash,
        uplineId,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      addedAffiliate?: boolean;
      rowNumber?: number;
      error?: string;
    }>(res, "POST");

    if (data.error) throw new Error(data.error);
    if (!data.addedAffiliate) throw new Error("APPS_SCRIPT_V3_REQUIRED");

    return {
      affiliate: {
        rowNumber: data.rowNumber ?? affiliates.length + 2,
        timestamp,
        affiliateId,
        name,
        email,
        phone,
        status,
        passwordHash,
        uplineId,
      },
      initialPassword,
    };
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { affiliatesTab, affiliatesRange } = getSheetTabs();
  await ensureServiceAccountSheetTab(
    accessToken,
    sheetId,
    affiliatesTab,
    [
      "Tarikh & Masa",
      "Affiliate ID",
      "Nama",
      "Email",
      "No Telefon",
      "Status",
      "Password Hash",
      "Upline ID",
    ],
    "A1:H1"
  );

  const apiUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    sheetId
  )}/values/${encodeURIComponent(affiliatesRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      values: [[timestamp, affiliateId, name, email, phone, status, passwordHash, uplineId]],
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets add affiliate error (${res.status}): ${errText}`);
  }

  return {
    affiliate: {
      rowNumber: affiliates.length + 2,
      timestamp,
      affiliateId,
      name,
      email,
      phone,
      status,
      passwordHash,
      uplineId,
    },
    initialPassword,
  };
}

export async function updateAffiliateStatus(
  rowNumber: number,
  nextStatus: AffiliateStatus
): Promise<void> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error("Nombor baris affiliate tidak sah.");
  }

  if (config.mode === "apps-script") {
    const current = await fetchAppsScriptGet();
    const supportsAffiliates = Boolean(
      current.supportsAffiliates ||
        (typeof current.version === "number" && current.version >= 3)
    );
    if (!supportsAffiliates) {
      throw new Error("APPS_SCRIPT_V3_REQUIRED");
    }

    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "updateAffiliateStatus",
        rowNumber,
        status: nextStatus,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      updatedAffiliate?: boolean;
      error?: string;
    }>(res, "POST");
    if (data.error) throw new Error(data.error);
    if (!data.updatedAffiliate) throw new Error("APPS_SCRIPT_V3_REQUIRED");
    return;
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { affiliatesTab } = getSheetTabs();
  const targetRange = `${affiliatesTab}!F${rowNumber}`;

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(targetRange)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [[nextStatus]] }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets affiliate update error (${res.status}): ${errText}`);
  }
}

export async function updateAffiliatePassword(
  rowNumber: number,
  newPassword: string
): Promise<void> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error("Nombor baris affiliate tidak sah.");
  }

  const passwordHash = hashAffiliatePassword(newPassword.trim());

  if (config.mode === "apps-script") {
    const current = await fetchAppsScriptGet();
    const supportsInvites = Boolean(
      current.supportsInvites || (typeof current.version === "number" && current.version >= 5)
    );
    if (!supportsInvites) {
      throw new Error("APPS_SCRIPT_V5_REQUIRED");
    }

    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "updateAffiliatePassword",
        rowNumber,
        passwordHash,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      updatedAffiliatePassword?: boolean;
      error?: string;
    }>(res, "POST");
    if (data.error) throw new Error(data.error);
    if (!data.updatedAffiliatePassword) throw new Error("APPS_SCRIPT_V5_REQUIRED");
    return;
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { affiliatesTab } = getSheetTabs();
  const targetRange = `${affiliatesTab}!G${rowNumber}`;

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(targetRange)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [[passwordHash]] }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets password update error (${res.status}): ${errText}`);
  }
}

export async function createInvite(input: NewInviteInput): Promise<InviteRecord> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  const { affiliates, invites, supportsInvites } = await listAllSheetData();
  if (config.mode === "apps-script" && !supportsInvites) {
    throw new Error("APPS_SCRIPT_V5_REQUIRED");
  }

  let uplineId = "DIRECT";
  let uplineName = "Direct HQ";

  const requestedUpline = input.uplineId?.trim().toUpperCase();
  if (requestedUpline && requestedUpline !== "DIRECT") {
    const matched = affiliates.find(
      (a) => a.affiliateId.toUpperCase() === requestedUpline
    );
    if (!matched) {
      throw new Error(`Affiliate Upline "${requestedUpline}" tidak dijumpai.`);
    }
    if (matched.status !== "Active") {
      throw new Error(`Affiliate "${matched.name}" tidak aktif.`);
    }
    uplineId = matched.affiliateId;
    uplineName = matched.name;
  }

  const timestamp = formatMalaysiaTimestamp();
  const code = generateInviteCode(invites);
  const packageName = input.packageName.trim();
  const note = (input.note ?? "").trim();
  const status: InviteStatus = "Unused";

  if (config.mode === "apps-script") {
    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "createInvite",
        timestamp,
        code,
        uplineId,
        uplineName,
        packageName,
        note,
        status,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      createdInvite?: boolean;
      rowNumber?: number;
      error?: string;
    }>(res, "POST");

    if (data.error) throw new Error(data.error);
    if (!data.createdInvite) throw new Error("APPS_SCRIPT_V5_REQUIRED");

    return {
      rowNumber: data.rowNumber ?? invites.length + 2,
      timestamp,
      code,
      uplineId,
      uplineName,
      packageName,
      note,
      status,
      usedAt: "",
      usedBy: "",
    };
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { invitesTab, invitesRange } = getSheetTabs();
  await ensureServiceAccountSheetTab(
    accessToken,
    sheetId,
    invitesTab,
    [
      "Tarikh & Masa",
      "Kod Jemputan",
      "Upline ID",
      "Nama Upline",
      "Pakej",
      "Nota",
      "Status",
      "Digunakan Pada",
      "Digunakan Oleh",
    ],
    "A1:I1"
  );

  const apiUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    sheetId
  )}/values/${encodeURIComponent(invitesRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      values: [[timestamp, code, uplineId, uplineName, packageName, note, status, "", ""]],
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets create invite error (${res.status}): ${errText}`);
  }

  return {
    rowNumber: invites.length + 2,
    timestamp,
    code,
    uplineId,
    uplineName,
    packageName,
    note,
    status,
    usedAt: "",
    usedBy: "",
  };
}

export async function updateInviteRecord(
  rowNumber: number,
  updates: { status: InviteStatus; usedAt?: string; usedBy?: string }
): Promise<void> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error("Nombor baris jemputan tidak sah.");
  }

  if (config.mode === "apps-script") {
    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "updateInvite",
        rowNumber,
        status: updates.status,
        usedAt: updates.usedAt,
        usedBy: updates.usedBy,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      updatedInvite?: boolean;
      error?: string;
    }>(res, "POST");
    if (data.error) throw new Error(data.error);
    if (!data.updatedInvite) throw new Error("APPS_SCRIPT_V5_REQUIRED");
    return;
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { invitesTab } = getSheetTabs();
  const targetRange = `${invitesTab}!G${rowNumber}:I${rowNumber}`;

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(targetRange)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        values: [[updates.status, updates.usedAt ?? "", updates.usedBy ?? ""]],
      }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets invite update error (${res.status}): ${errText}`);
  }
}

export async function appendRegistration(
  input: NewRegistrationInput
): Promise<{
  timestamp: string;
  affiliateId: string;
  affiliateName: string;
}> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  let resolvedAffiliateId = input.affiliateId?.trim() || "DIRECT";
  let resolvedAffiliateName = input.affiliateName?.trim() || "-";

  if (input.affiliateId && !input.affiliateName && input.affiliateId !== "DIRECT") {
    const matched = await findActiveAffiliateById(input.affiliateId).catch(() => null);
    if (matched) {
      resolvedAffiliateId = matched.affiliateId;
      resolvedAffiliateName = matched.name;
    } else {
      const sanitized = sanitizeAffiliateCode(input.affiliateId);
      if (sanitized) {
        resolvedAffiliateId = sanitized;
      }
    }
  }

  const timestamp = formatMalaysiaTimestamp();
  const status: RegistrationStatus = input.status ?? "Verified";
  const packageName = input.packageName?.trim() || "-";
  const inviteCode = input.inviteCode?.trim() || "-";
  const ownAffiliateId = input.ownAffiliateId?.trim() || "-";

  const row = [
    timestamp,
    input.name.trim(),
    input.email.trim(),
    input.phone.trim(),
    status,
    resolvedAffiliateId,
    resolvedAffiliateName,
    "Unpaid",
    packageName,
    inviteCode,
    ownAffiliateId,
  ];

  if (config.mode === "apps-script") {
    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        timestamp,
        name: input.name.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        status,
        affiliateId: resolvedAffiliateId,
        affiliateName: resolvedAffiliateName,
        commissionStatus: "Unpaid",
        packageName,
        inviteCode,
        ownAffiliateId,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{ error?: string }>(res, "POST");
    if (data.error) {
      throw new Error(data.error);
    }

    return {
      timestamp,
      affiliateId: resolvedAffiliateId,
      affiliateName: resolvedAffiliateName,
    };
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { clientsRange } = getSheetTabs();
  const apiUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    sheetId
  )}/values/${encodeURIComponent(clientsRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [row] }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets append error (${res.status}): ${errText}`);
  }

  return {
    timestamp,
    affiliateId: resolvedAffiliateId,
    affiliateName: resolvedAffiliateName,
  };
}

/**
 * Redeem a one-time invite code, auto-create the registrant's own Affiliate ID + login,
 * and record their verified client registration under the upline.
 */
export async function redeemInviteAndRegister(input: {
  code: string;
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{
  timestamp: string;
  ownAffiliateId: string;
  uplineId: string;
  uplineName: string;
  packageName: string;
  inviteCode: string;
}> {
  const cleanCode = sanitizeInviteCode(input.code);
  if (!cleanCode) {
    throw new Error("Kod pendaftaran tidak sah.");
  }

  const { invites, supportsInvites } = await listAllSheetData();
  const config = getSheetsConfigStatus();
  if (config.mode === "apps-script" && !supportsInvites) {
    throw new Error("APPS_SCRIPT_V5_REQUIRED");
  }

  const invite = invites.find((item) => item.code.toUpperCase() === cleanCode);
  if (!invite) {
    throw new Error("Kod pendaftaran tidak dijumpai. Sila semak semula link daripada Admin/Affiliate.");
  }
  if (invite.status === "Used") {
    throw new Error("Kod pendaftaran ini telah digunakan sebelum ini (sekali guna sahaja).");
  }
  if (invite.status === "Revoked") {
    throw new Error("Kod pendaftaran ini telah dibatalkan oleh Admin.");
  }

  // 1. Create the new member's own Affiliate account (so they immediately get their referral link & portal login)
  const { affiliate: newAffiliate } = await createAffiliate({
    name: input.name,
    email: input.email,
    phone: input.phone,
    password: input.password,
    uplineId: invite.uplineId,
  });

  const usedAt = formatMalaysiaTimestamp();

  // 2. Mark the one-time invite code as Used
  await updateInviteRecord(invite.rowNumber, {
    status: "Used",
    usedAt,
    usedBy: `${input.name.trim()} (${newAffiliate.affiliateId})`,
  });

  // 3. Record the verified client registration under the upline
  const regResult = await appendRegistration({
    name: input.name,
    email: input.email,
    phone: input.phone,
    affiliateId: invite.uplineId,
    affiliateName: invite.uplineName,
    status: "Verified",
    packageName: invite.packageName,
    inviteCode: invite.code,
    ownAffiliateId: newAffiliate.affiliateId,
  });

  return {
    timestamp: regResult.timestamp,
    ownAffiliateId: newAffiliate.affiliateId,
    uplineId: invite.uplineId,
    uplineName: invite.uplineName,
    packageName: invite.packageName,
    inviteCode: invite.code,
  };
}

export async function updateRegistrationStatus(
  rowNumber: number,
  nextStatus: RegistrationStatus
): Promise<void> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error("Nombor baris tidak sah.");
  }

  if (config.mode === "apps-script") {
    const current = await fetchAppsScriptGet();
    const supportsStatusUpdate = Boolean(
      current.supportsStatusUpdate ||
        (typeof current.version === "number" && current.version >= 2)
    );

    if (!supportsStatusUpdate) {
      throw new Error("APPS_SCRIPT_UPDATE_REQUIRED");
    }

    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "updateStatus",
        rowNumber,
        status: nextStatus,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      updated?: boolean;
      error?: string;
    }>(res, "POST");

    if (data.error) {
      throw new Error(data.error);
    }

    if (!data.updated) {
      throw new Error("APPS_SCRIPT_UPDATE_REQUIRED");
    }
    return;
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { clientsTab } = getSheetTabs();
  const targetRange = `${clientsTab}!E${rowNumber}`;
  const apiUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    sheetId
  )}/values/${encodeURIComponent(targetRange)}?valueInputOption=USER_ENTERED`;

  const res = await fetch(apiUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [[nextStatus]] }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets status update error (${res.status}): ${errText}`);
  }
}

export async function updateRegistrationCommission(
  rowNumber: number,
  nextCommission: CommissionStatus
): Promise<void> {
  const config = getSheetsConfigStatus();
  if (!config.configured) {
    throw new Error("GOOGLE_SHEETS_NOT_CONFIGURED");
  }

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error("Nombor baris tidak sah.");
  }

  const { registrations, supportsCommission } = await listAllSheetData();
  const target = registrations.find((item) => item.rowNumber === rowNumber);
  if (!target) {
    throw new Error("Rekod client tidak dijumpai.");
  }

  if (nextCommission === "Credited" && target.status !== "Verified") {
    throw new Error(
      "Komisen RM50 hanya boleh dikreditkan untuk client yang berstatus Verified sahaja."
    );
  }

  if (config.mode === "apps-script") {
    if (!supportsCommission) {
      throw new Error("APPS_SCRIPT_V4_REQUIRED");
    }

    const res = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || undefined,
        action: "updateCommission",
        rowNumber,
        commissionStatus: nextCommission,
      }),
      cache: "no-store",
    });

    const data = await parseAppsScriptResponse<{
      ok?: boolean;
      updatedCommission?: boolean;
      error?: string;
    }>(res, "POST");

    if (data.error) throw new Error(data.error);
    if (!data.updatedCommission) throw new Error("APPS_SCRIPT_V4_REQUIRED");
    return;
  }

  const accessToken = await getGoogleAccessToken();
  const sheetId = process.env.GOOGLE_SHEET_ID!.trim();
  const { clientsTab } = getSheetTabs();
  const targetRange = `${clientsTab}!H${rowNumber}`;

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      sheetId
    )}/values/${encodeURIComponent(targetRange)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [[nextCommission]] }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets commission update error (${res.status}): ${errText}`);
  }
}

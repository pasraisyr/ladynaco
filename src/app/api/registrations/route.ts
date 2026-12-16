import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  AFFILIATE_COOKIE_NAME,
  createAffiliateSessionToken,
  getAffiliateCookieOptions,
} from "@/lib/affiliate-auth";
import {
  INVITE_COOKIE_NAME,
  encodeReferralToken,
} from "@/lib/referral-token";
import {
  getSheetsConfigStatus,
  listAllSheetData,
  redeemInviteAndRegister,
  toPublicAffiliate,
  updateRegistrationCommission,
  updateRegistrationStatus,
  type CommissionStatus,
  type RegistrationStatus,
} from "@/lib/google-sheets";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: ReadonlySet<RegistrationStatus> = new Set([
  "Pending",
  "Verified",
  "Rejected",
]);

const ALLOWED_COMMISSION_STATUSES: ReadonlySet<CommissionStatus> = new Set([
  "Unpaid",
  "Credited",
]);

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  const config = getSheetsConfigStatus();
  if (!config.configured) {
    return NextResponse.json({
      configured: false,
      mode: config.mode,
      sheetId: config.sheetId,
      supportsStatusUpdate: false,
      supportsAffiliates: false,
      supportsCommission: false,
      supportsInvites: false,
      registrations: [],
      affiliates: [],
      invites: [],
    });
  }

  try {
    const data = await listAllSheetData();
    return NextResponse.json({
      configured: true,
      mode: config.mode,
      sheetId: config.sheetId,
      supportsStatusUpdate: data.supportsStatusUpdate,
      supportsAffiliates: data.supportsAffiliates,
      supportsCommission: data.supportsCommission,
      supportsInvites: data.supportsInvites,
      registrations: data.registrations,
      affiliates: data.affiliates.map(toPublicAffiliate),
      invites: data.invites,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membaca data Google Sheets.";
    return NextResponse.json(
      {
        configured: true,
        mode: config.mode,
        sheetId: config.sheetId,
        supportsStatusUpdate: false,
        supportsAffiliates: false,
        supportsCommission: false,
        supportsInvites: false,
        error: message,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: {
    code?: unknown;
    name?: unknown;
    email?: unknown;
    phone?: unknown;
    password?: unknown;
  };
  try {
    body = (await request.json()) as {
      code?: unknown;
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      password?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const password = typeof body.password === "string" ? body.password.trim() : "";

  if (!code) {
    return NextResponse.json(
      {
        error:
          "Pendaftaran hanya dibenarkan menggunakan Link/Kod Khas daripada Admin selepas resit pembayaran disahkan.",
      },
      { status: 403 }
    );
  }

  if (!name || !email || !phone || !password) {
    return NextResponse.json(
      { error: "Sila lengkapkan Nama, Email, No Telefon, dan Kata Laluan." },
      { status: 400 }
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Alamat Email tidak sah." },
      { status: 400 }
    );
  }

  if (phone.replace(/\D/g, "").length < 9) {
    return NextResponse.json(
      { error: "No Telefon tidak sah." },
      { status: 400 }
    );
  }

  if (password.length < 6) {
    return NextResponse.json(
      { error: "Kata laluan mestilah sekurang-kurangnya 6 aksara." },
      { status: 400 }
    );
  }

  const config = getSheetsConfigStatus();
  if (!config.configured) {
    return NextResponse.json(
      {
        saved: false,
        configured: false,
        error: "Google Sheets belum dikonfigurasi.",
      },
      { status: 503 }
    );
  }

  try {
    const result = await redeemInviteAndRegister({
      code,
      name,
      email,
      phone,
      password,
    });

    const referralToken = encodeReferralToken(result.ownAffiliateId);

    const response = NextResponse.json(
      {
        saved: true,
        configured: true,
        timestamp: result.timestamp,
        ownAffiliateId: result.ownAffiliateId,
        referralToken,
        uplineId: result.uplineId,
        uplineName: result.uplineName,
        packageName: result.packageName,
        inviteCode: result.inviteCode,
      },
      { status: 201 }
    );

    // Automatically log the newly registered member into their Affiliate Portal
    const token = createAffiliateSessionToken(result.ownAffiliateId);
    response.cookies.set(AFFILIATE_COOKIE_NAME, token, getAffiliateCookieOptions());
    // Clear one-time invite cookie after use
    response.cookies.set(INVITE_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });

    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mendaftar ke Google Sheets.";

    if (message === "APPS_SCRIPT_V5_REQUIRED") {
      return NextResponse.json(
        {
          saved: false,
          code: "APPS_SCRIPT_V5_REQUIRED",
          error:
            "Sistem Google Apps Script perlu dikemas kini ke versi 5 oleh Admin.",
        },
        { status: 409 }
      );
    }

    const isClientError =
      message.includes("Kod pendaftaran") || message.includes("tidak sah");
    return NextResponse.json(
      { saved: false, configured: true, error: message },
      { status: isClientError ? 400 : 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  let body: {
    rowNumber?: unknown;
    status?: unknown;
    commissionStatus?: unknown;
  };
  try {
    body = (await request.json()) as {
      rowNumber?: unknown;
      status?: unknown;
      commissionStatus?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const rowNumber =
    typeof body.rowNumber === "number" ? body.rowNumber : Number(body.rowNumber);

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return NextResponse.json(
      { error: "Nombor baris Google Sheet tidak sah." },
      { status: 400 }
    );
  }

  if (body.commissionStatus !== undefined) {
    const commissionStatus =
      typeof body.commissionStatus === "string" ? body.commissionStatus.trim() : "";

    if (!ALLOWED_COMMISSION_STATUSES.has(commissionStatus as CommissionStatus)) {
      return NextResponse.json(
        { error: "Status komisen tidak sah. Pilih Unpaid atau Credited." },
        { status: 400 }
      );
    }

    try {
      await updateRegistrationCommission(
        rowNumber,
        commissionStatus as CommissionStatus
      );
      return NextResponse.json({ ok: true, rowNumber, commissionStatus });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengemas kini komisen.";

      if (message === "APPS_SCRIPT_V4_REQUIRED") {
        return NextResponse.json(
          {
            code: "APPS_SCRIPT_V4_REQUIRED",
            error:
              "Kod Google Apps Script anda perlu dikemas kini daripada google-apps-script.gs & deploy New version untuk menyokong status komisen (Lajur H).",
          },
          { status: 409 }
        );
      }

      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  const status = typeof body.status === "string" ? body.status.trim() : "";
  if (!ALLOWED_STATUSES.has(status as RegistrationStatus)) {
    return NextResponse.json(
      { error: "Status tidak sah. Pilih Pending, Verified, atau Rejected." },
      { status: 400 }
    );
  }

  try {
    await updateRegistrationStatus(rowNumber, status as RegistrationStatus);
    return NextResponse.json({ ok: true, rowNumber, status });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengemas kini status.";

    if (message === "APPS_SCRIPT_UPDATE_REQUIRED") {
      return NextResponse.json(
        {
          code: "APPS_SCRIPT_UPDATE_REQUIRED",
          error:
            "Kod Google Apps Script anda masih versi lama. Sila kemas kini kod daripada fail google-apps-script.gs dan buat deployment New version.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

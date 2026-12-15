import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  appendRegistration,
  getSheetsConfigStatus,
  listAllSheetData,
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
      registrations: [],
      affiliates: [],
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
      registrations: data.registrations,
      affiliates: data.affiliates,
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
        error: message,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: {
    name?: unknown;
    email?: unknown;
    phone?: unknown;
    affiliateId?: unknown;
  };
  try {
    body = (await request.json()) as {
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      affiliateId?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const affiliateId =
    typeof body.affiliateId === "string" ? body.affiliateId.trim() : "";

  if (!name || !email || !phone) {
    return NextResponse.json(
      { error: "Sila lengkapkan Nama, Email, dan No Telefon." },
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
    const result = await appendRegistration({
      name,
      email,
      phone,
      affiliateId: affiliateId || undefined,
    });
    return NextResponse.json(
      {
        saved: true,
        configured: true,
        timestamp: result.timestamp,
        affiliateId: result.affiliateId,
        affiliateName: result.affiliateName,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan ke Google Sheets.";
    return NextResponse.json(
      { saved: false, configured: true, error: message },
      { status: 500 }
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

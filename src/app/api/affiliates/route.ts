import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, isAdminAuthenticated } from "@/lib/admin-auth";
import {
  createAffiliate,
  listAllSheetData,
  toPublicAffiliate,
  updateAffiliatePassword,
  updateAffiliateStatus,
  type AffiliateStatus,
} from "@/lib/google-sheets";

export const dynamic = "force-dynamic";

const ALLOWED_AFFILIATE_STATUSES: ReadonlySet<AffiliateStatus> = new Set([
  "Active",
  "Inactive",
]);

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  try {
    const data = await listAllSheetData();
    return NextResponse.json({
      affiliates: data.affiliates.map(toPublicAffiliate),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membaca senarai affiliate.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya Admin Utama dibenarkan mendaftar affiliate secara manual." },
      { status: 403 }
    );
  }

  let body: {
    affiliateId?: unknown;
    name?: unknown;
    email?: unknown;
    phone?: unknown;
    password?: unknown;
  };
  try {
    body = (await request.json()) as {
      affiliateId?: unknown;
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

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const affiliateId =
    typeof body.affiliateId === "string" ? body.affiliateId.trim() : "";
  const password = typeof body.password === "string" ? body.password.trim() : "";

  if (!name || !phone) {
    return NextResponse.json(
      { error: "Sila lengkapkan Nama Affiliate dan No Telefon." },
      { status: 400 }
    );
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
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

  if (password && password.length < 4) {
    return NextResponse.json(
      { error: "Kata laluan mestilah sekurang-kurangnya 4 aksara." },
      { status: 400 }
    );
  }

  try {
    const { affiliate, initialPassword } = await createAffiliate({
      affiliateId: affiliateId || undefined,
      name,
      email: email || undefined,
      phone,
      password: password || undefined,
    });
    return NextResponse.json(
      { ok: true, affiliate: toPublicAffiliate(affiliate), initialPassword },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mendaftar affiliate.";

    if (message === "APPS_SCRIPT_V3_REQUIRED") {
      return NextResponse.json(
        {
          code: "APPS_SCRIPT_V3_REQUIRED",
          error:
            "Kod Google Apps Script anda perlu dikemas kini ke versi terkini (google-apps-script.gs) & deploy New version untuk menyokong tab Affiliates.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya Admin Utama dibenarkan mengubah status atau kata laluan affiliate." },
      { status: 403 }
    );
  }

  let body: { rowNumber?: unknown; status?: unknown; newPassword?: unknown };
  try {
    body = (await request.json()) as {
      rowNumber?: unknown;
      status?: unknown;
      newPassword?: unknown;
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
      { error: "Nombor baris affiliate tidak sah." },
      { status: 400 }
    );
  }

  if (typeof body.newPassword === "string" && body.newPassword.trim()) {
    const pwd = body.newPassword.trim();
    if (pwd.length < 4) {
      return NextResponse.json(
        { error: "Kata laluan baharu mestilah sekurang-kurangnya 4 aksara." },
        { status: 400 }
      );
    }

    try {
      await updateAffiliatePassword(rowNumber, pwd);
      return NextResponse.json({ ok: true, rowNumber, passwordUpdated: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal menukar kata laluan affiliate.";
      if (message === "APPS_SCRIPT_V5_REQUIRED") {
        return NextResponse.json(
          {
            code: "APPS_SCRIPT_V5_REQUIRED",
            error:
              "Kod Google Apps Script anda perlu dikemas kini ke versi 5 (google-apps-script.gs) & deploy New version.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  const status = typeof body.status === "string" ? body.status.trim() : "";
  if (!ALLOWED_AFFILIATE_STATUSES.has(status as AffiliateStatus)) {
    return NextResponse.json(
      { error: "Status tidak sah. Pilih Active atau Inactive." },
      { status: 400 }
    );
  }

  try {
    await updateAffiliateStatus(rowNumber, status as AffiliateStatus);
    return NextResponse.json({ ok: true, rowNumber, status });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengemas kini status affiliate.";

    if (message === "APPS_SCRIPT_V3_REQUIRED") {
      return NextResponse.json(
        {
          code: "APPS_SCRIPT_V3_REQUIRED",
          error:
            "Kod Google Apps Script anda perlu dikemas kini ke versi terkini (google-apps-script.gs) & deploy New version.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

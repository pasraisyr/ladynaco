import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  createAffiliate,
  findActiveAffiliateById,
  listAllSheetData,
  updateAffiliateStatus,
  type AffiliateStatus,
} from "@/lib/google-sheets";

export const dynamic = "force-dynamic";

const ALLOWED_AFFILIATE_STATUSES: ReadonlySet<AffiliateStatus> = new Set([
  "Active",
  "Inactive",
]);

export async function GET(request: NextRequest) {
  const ref = request.nextUrl.searchParams.get("ref")?.trim();

  if (ref) {
    try {
      const affiliate = await findActiveAffiliateById(ref);
      if (!affiliate) {
        return NextResponse.json({ found: false });
      }
      return NextResponse.json({
        found: true,
        affiliateId: affiliate.affiliateId,
        name: affiliate.name,
      });
    } catch {
      return NextResponse.json({ found: false });
    }
  }

  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  try {
    const data = await listAllSheetData();
    return NextResponse.json({ affiliates: data.affiliates });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membaca senarai affiliate.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  let body: {
    affiliateId?: unknown;
    name?: unknown;
    email?: unknown;
    phone?: unknown;
  };
  try {
    body = (await request.json()) as {
      affiliateId?: unknown;
      name?: unknown;
      email?: unknown;
      phone?: unknown;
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

  try {
    const affiliate = await createAffiliate({
      affiliateId: affiliateId || undefined,
      name,
      email: email || undefined,
      phone,
    });
    return NextResponse.json({ ok: true, affiliate }, { status: 201 });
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
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  let body: { rowNumber?: unknown; status?: unknown };
  try {
    body = (await request.json()) as { rowNumber?: unknown; status?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const rowNumber =
    typeof body.rowNumber === "number" ? body.rowNumber : Number(body.rowNumber);
  const status = typeof body.status === "string" ? body.status.trim() : "";

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return NextResponse.json(
      { error: "Nombor baris affiliate tidak sah." },
      { status: 400 }
    );
  }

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

import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  createInvite,
  findInviteByCode,
  listAllSheetData,
  updateInviteRecord,
  type InviteStatus,
} from "@/lib/google-sheets";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")?.trim();

  if (code) {
    try {
      const invite = await findInviteByCode(code);
      if (!invite) {
        return NextResponse.json({
          valid: false,
          reason: "not_found",
          error:
            "Kod pendaftaran tidak dijumpai. Pastikan anda menggunakan link penuh daripada Admin atau Affiliate anda.",
        });
      }
      if (invite.status === "Used") {
        return NextResponse.json({
          valid: false,
          reason: "used",
          error: "Kod pendaftaran ini telah digunakan (link sekali guna sahaja).",
        });
      }
      if (invite.status === "Revoked") {
        return NextResponse.json({
          valid: false,
          reason: "revoked",
          error: "Kod pendaftaran ini telah dibatalkan oleh Admin.",
        });
      }

      return NextResponse.json({
        valid: true,
        code: invite.code,
        uplineId: invite.uplineId,
        uplineName: invite.uplineName,
        packageName: invite.packageName,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal menyemak kod pendaftaran.";
      return NextResponse.json({ valid: false, error: message }, { status: 500 });
    }
  }

  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  try {
    const data = await listAllSheetData();
    return NextResponse.json({
      invites: data.invites,
      supportsInvites: data.supportsInvites,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membaca senarai jemputan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Akses tidak dibenarkan." }, { status: 401 });
  }

  let body: { uplineId?: unknown; packageName?: unknown; note?: unknown };
  try {
    body = (await request.json()) as {
      uplineId?: unknown;
      packageName?: unknown;
      note?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const uplineId =
    typeof body.uplineId === "string" ? body.uplineId.trim() : "DIRECT";
  const packageName =
    typeof body.packageName === "string" ? body.packageName.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (!packageName) {
    return NextResponse.json(
      { error: "Sila pilih Pakej untuk jemputan pendaftaran ini." },
      { status: 400 }
    );
  }

  try {
    const invite = await createInvite({
      uplineId: uplineId || "DIRECT",
      packageName,
      note: note || undefined,
    });
    return NextResponse.json({ ok: true, invite }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menjana kod jemputan.";
    if (message === "APPS_SCRIPT_V5_REQUIRED") {
      return NextResponse.json(
        {
          code: "APPS_SCRIPT_V5_REQUIRED",
          error:
            "Kod Google Apps Script anda perlu dikemas kini daripada google-apps-script.gs (versi 5) & deploy New version untuk menyokong tab Invites.",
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
      { error: "Nombor baris jemputan tidak sah." },
      { status: 400 }
    );
  }

  if (status !== "Revoked" && status !== "Unused") {
    return NextResponse.json(
      { error: "Status jemputan tidak sah." },
      { status: 400 }
    );
  }

  try {
    await updateInviteRecord(rowNumber, { status: status as InviteStatus });
    return NextResponse.json({ ok: true, rowNumber, status });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengemas kini status jemputan.";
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

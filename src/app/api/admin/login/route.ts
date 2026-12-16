import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminCookieOptions,
  isAdminPasswordConfigured,
  verifyAdminCredentials,
} from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  if (!isAdminPasswordConfigured()) {
    return NextResponse.json(
      {
        error:
          "ADMIN_PASSWORD belum ditetapkan. Sila tambah ADMIN_PASSWORD (dan FINANCE_PASSWORD jika perlu) dalam .env atau Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Sila masukkan Email dan Kata Laluan." },
      { status: 400 }
    );
  }

  const session = verifyAdminCredentials(email, password);
  if (!session) {
    return NextResponse.json(
      { error: "Email atau kata laluan tidak tepat." },
      { status: 401 }
    );
  }

  const token = createAdminSessionToken(session);
  const response = NextResponse.json({
    authenticated: true,
    session,
  });
  response.cookies.set(ADMIN_COOKIE_NAME, token, getAdminCookieOptions());
  return response;
}

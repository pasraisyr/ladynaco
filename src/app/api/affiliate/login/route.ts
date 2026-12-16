import { NextRequest, NextResponse } from "next/server";
import {
  AFFILIATE_COOKIE_NAME,
  createAffiliateSessionToken,
  getAffiliateCookieOptions,
  verifyAffiliatePassword,
} from "@/lib/affiliate-auth";
import { findAffiliateByIdentifier, toPublicAffiliate } from "@/lib/google-sheets";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: { identifier?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { identifier?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak sah." },
      { status: 400 }
    );
  }

  const identifier =
    typeof body.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!identifier || !password.trim()) {
    return NextResponse.json(
      { error: "Sila masukkan Affiliate ID (atau No Telefon) dan Kata Laluan." },
      { status: 400 }
    );
  }

  try {
    const affiliate = await findAffiliateByIdentifier(identifier);
    if (!affiliate) {
      return NextResponse.json(
        { error: "Akaun Affiliate tidak dijumpai. Semak ID atau No Telefon anda." },
        { status: 401 }
      );
    }

    if (affiliate.status !== "Active") {
      return NextResponse.json(
        { error: "Akaun Affiliate anda tidak aktif. Sila hubungi Admin." },
        { status: 403 }
      );
    }

    const valid = verifyAffiliatePassword(
      password,
      affiliate.passwordHash,
      affiliate.phone
    );
    if (!valid) {
      return NextResponse.json(
        { error: "Kata laluan salah. Sila cuba lagi atau hubungi Admin untuk reset." },
        { status: 401 }
      );
    }

    const token = createAffiliateSessionToken(affiliate.affiliateId);
    const response = NextResponse.json({
      authenticated: true,
      affiliate: toPublicAffiliate(affiliate),
    });
    response.cookies.set(AFFILIATE_COOKIE_NAME, token, getAffiliateCookieOptions());
    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menyemak log masuk affiliate.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

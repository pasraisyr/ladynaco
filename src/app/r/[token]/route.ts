import { NextRequest, NextResponse } from "next/server";
import { findActiveAffiliateById } from "@/lib/google-sheets";
import {
  REF_COOKIE_NAME,
  decodeReferralToken,
  encodeReferralToken,
  getRefCookieOptions,
} from "@/lib/referral-token";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const decodedId = decodeReferralToken(token);
  const redirectUrl = new URL("/", request.url);

  if (!decodedId) {
    return NextResponse.redirect(redirectUrl);
  }

  try {
    const affiliate = await findActiveAffiliateById(decodedId);
    if (!affiliate) {
      return NextResponse.redirect(redirectUrl);
    }

    const response = NextResponse.redirect(redirectUrl);
    response.cookies.set(
      REF_COOKIE_NAME,
      encodeReferralToken(affiliate.affiliateId),
      getRefCookieOptions()
    );
    return response;
  } catch {
    return NextResponse.redirect(redirectUrl);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { sanitizeInviteCode } from "@/lib/google-sheets";
import {
  INVITE_COOKIE_NAME,
  getInviteCookieOptions,
} from "@/lib/referral-token";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = sanitizeInviteCode(code);
  const redirectUrl = new URL("/register", request.url);

  const response = NextResponse.redirect(redirectUrl);
  if (cleanCode) {
    response.cookies.set(
      INVITE_COOKIE_NAME,
      cleanCode,
      getInviteCookieOptions()
    );
  }
  return response;
}

import type { Metadata } from "next";
import RegisterClient from "@/components/RegisterClient";
import { getPendingInviteCodeFromCookie } from "@/lib/referral-token";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pendaftaran Khas | Lady Naco",
  description: "Halaman pendaftaran khas menggunakan kod sekali guna Lady Naco",
  robots: { index: false, follow: false },
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const params = await searchParams;
  const cookieCode = await getPendingInviteCodeFromCookie();
  const initialCode = (cookieCode || params.code || "").trim().toUpperCase();

  return <RegisterClient initialCode={initialCode} />;
}

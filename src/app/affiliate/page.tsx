import type { Metadata } from "next";
import AffiliatePortal from "@/components/AffiliatePortal";
import { getAuthenticatedAffiliateId } from "@/lib/affiliate-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portal Affiliate | Lady Naco",
  description: "Log masuk Affiliate Lady Naco untuk semak link referral & komisen RM50",
  robots: { index: false, follow: false },
};

export default async function AffiliatePage() {
  const initialAffiliateId = await getAuthenticatedAffiliateId();

  return <AffiliatePortal initialAuthenticated={Boolean(initialAffiliateId)} />;
}

import Image from "next/image";
import PaymentFlowSection, {
  type VerifiedAffiliateRef,
} from "@/components/PaymentFlowSection";
import RegistrationNav from "@/components/RegistrationNav";
import { findActiveAffiliateById } from "@/lib/google-sheets";
import { formatWhatsAppTarget } from "@/lib/packages";
import { getActiveRefFromCookie } from "@/lib/referral-token";

export const dynamic = "force-dynamic";

const LANDING_IMAGES = [
  { src: "/1.png", width: 1366, height: 1013 },
  { src: "/2.png", width: 1366, height: 1867 },
  { src: "/3.png", width: 1366, height: 1972 },
  { src: "/4.png", width: 1366, height: 1935 },
  { src: "/5.png", width: 1366, height: 1699 },
  { src: "/6.png", width: 1366, height: 1666 },
  { src: "/7.png", width: 1366, height: 1983 },
  { src: "/8.png", width: 1366, height: 2201 },
  { src: "/9.png", width: 1366, height: 2090 },
  { src: "/10.png", width: 1366, height: 1874 },
] as const;

export default async function Home() {
  let initialAffiliate: VerifiedAffiliateRef | null = null;

  try {
    const refId = await getActiveRefFromCookie();
    if (refId) {
      const affiliate = await findActiveAffiliateById(refId);
      if (affiliate) {
        initialAffiliate = {
          affiliateId: affiliate.affiliateId,
          name: affiliate.name,
          whatsappNumber: formatWhatsAppTarget(affiliate.phone),
        };
      }
    }
  } catch {
    initialAffiliate = null;
  }

  return (
    <>
      <RegistrationNav />
      <main className="landing-stack">
        {LANDING_IMAGES.map((img, index) => (
          <Image
            key={img.src}
            src={img.src}
            alt={`Lady Naco ${index + 1}`}
            width={img.width}
            height={img.height}
            sizes="(max-width: 1366px) 100vw, 1366px"
            priority={index < 2}
            className="landing-image"
          />
        ))}
        <PaymentFlowSection initialAffiliate={initialAffiliate} />
      </main>
    </>
  );
}

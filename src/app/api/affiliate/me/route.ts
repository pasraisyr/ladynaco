import { NextResponse } from "next/server";
import { getAuthenticatedAffiliateId } from "@/lib/affiliate-auth";
import { listAllSheetData, toPublicAffiliate } from "@/lib/google-sheets";
import { COMMISSION_PER_VERIFIED_CLIENT } from "@/lib/packages";

export const dynamic = "force-dynamic";

export async function GET() {
  const affiliateId = await getAuthenticatedAffiliateId();
  if (!affiliateId) {
    return NextResponse.json({ error: "Sila log masuk dahulu." }, { status: 401 });
  }

  try {
    const { affiliates, registrations } = await listAllSheetData();
    const me = affiliates.find(
      (a) => a.affiliateId.toUpperCase() === affiliateId.toUpperCase()
    );

    if (!me) {
      return NextResponse.json(
        { error: "Akaun affiliate tidak dijumpai." },
        { status: 401 }
      );
    }

    if (me.status !== "Active") {
      return NextResponse.json(
        { error: "Akaun affiliate anda tidak aktif." },
        { status: 403 }
      );
    }

    // Level 1 downlines only
    const clients = registrations.filter(
      (reg) => reg.affiliateId.toUpperCase() === me.affiliateId.toUpperCase()
    );

    let verifiedCount = 0;
    let creditedCount = 0;
    for (const c of clients) {
      if (c.status === "Verified") {
        verifiedCount += 1;
        if (c.commissionStatus === "Credited") {
          creditedCount += 1;
        }
      }
    }

    const totalCommission = verifiedCount * COMMISSION_PER_VERIFIED_CLIENT;
    const creditedCommission = creditedCount * COMMISSION_PER_VERIFIED_CLIENT;
    const balanceCommission = totalCommission - creditedCommission;

    return NextResponse.json({
      affiliate: toPublicAffiliate(me),
      summary: {
        totalClients: clients.length,
        verifiedClients: verifiedCount,
        creditedClients: creditedCount,
        commissionPerClient: COMMISSION_PER_VERIFIED_CLIENT,
        totalCommission,
        creditedCommission,
        balanceCommission,
      },
      clients: clients.map((c) => ({
        timestamp: c.timestamp,
        name: c.name,
        phone: c.phone,
        packageName: c.packageName,
        status: c.status,
        commissionStatus: c.commissionStatus,
        ownAffiliateId: c.ownAffiliateId,
      })),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuatkan data affiliate.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

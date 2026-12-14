import { NextRequest, NextResponse } from "next/server";
import { reconcileDeveloperTicketBalance } from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const tenant = await getTenantContext("DEVELOPER");
    const ticketId = req.nextUrl.searchParams.get("ticketId") ?? "";

    const result = await reconcileDeveloperTicketBalance(tenant, ticketId);
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("GET /api/dev/reconcile-balance Error:", error);
    return NextResponse.json(
      { error: "Unable to complete live Horizon balance reconciliation." },
      { status: 503 }
    );
  }
}

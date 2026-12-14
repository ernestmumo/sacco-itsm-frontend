import { NextRequest, NextResponse } from "next/server";
import { getDevEscalatedTransactions } from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const tenant = await getTenantContext("DEVELOPER");
    const { ticketId } = await params;

    const transactions = await getDevEscalatedTransactions({
      tenant,
      ticketId,
    });

    return NextResponse.json({ transactions });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("GET Dev Escalated Transactions Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

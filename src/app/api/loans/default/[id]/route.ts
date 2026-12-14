import { NextRequest, NextResponse } from "next/server";
import {
  simulateLoanDefault,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const { id: loanId } = await params;

    await simulateLoanDefault({ tenant, loanId });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Loan Default Simulation API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import {
  processGuarantorAction,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const { id: requestId } = await params;
    const body = (await req.json()) as { action?: unknown };

    const result = await processGuarantorAction({
      tenant,
      requestId,
      action: body.action,
    });

    if (result.status === "APPROVED") {
      return NextResponse.json({
        success: true,
        status: "APPROVED",
        loan: result.loan,
        transaction: result.transaction,
        stellarTxHash: result.settlement.txHash,
        explorerUrl: result.settlement.explorerUrl,
      });
    }

    return NextResponse.json({
      success: true,
      status: "REJECTED",
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Guarantor Action API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

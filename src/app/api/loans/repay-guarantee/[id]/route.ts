import { NextRequest, NextResponse } from "next/server";
import {
  parsePositiveAmount,
  settleGuarantorRepayment,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const { id: loanId } = await params;
    const body = (await req.json()) as { amount?: unknown };
    const amount = parsePositiveAmount(body.amount);

    const result = await settleGuarantorRepayment({
      tenant,
      loanId,
      amount,
    });

    return NextResponse.json({
      success: true,
      message: "Guarantor payment successful",
      transaction: result.transaction,
      loan: result.loan,
      stellarTxHash: result.settlement.txHash,
      explorerUrl: result.settlement.explorerUrl,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Guarantor Repayment API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

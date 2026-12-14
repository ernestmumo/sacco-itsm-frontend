import { NextResponse } from "next/server";
import {
  parsePositiveAmount,
  settleBosaToFosaTransfer,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(req: Request) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as { amount?: unknown };
    const amount = parsePositiveAmount(body.amount);

    const result = await settleBosaToFosaTransfer({ tenant, amount });

    return NextResponse.json({
      success: true,
      transaction: result.transaction,
      stellarTxHash: result.settlement.txHash,
      explorerUrl: result.settlement.explorerUrl,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("BOSA to FOSA Transfer Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

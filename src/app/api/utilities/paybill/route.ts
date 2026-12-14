import { NextResponse } from "next/server";
import {
  parsePositiveAmount,
  settlePaybillPayment,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(req: Request) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as {
      accountIdentifier?: unknown;
      amount?: unknown;
      billerCode?: unknown;
    };
    const amount = parsePositiveAmount(body.amount);

    const result = await settlePaybillPayment({
      tenant,
      accountIdentifier: body.accountIdentifier,
      amount,
      billerCode: body.billerCode,
    });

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

    console.error("Utility Paybill Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import {
  parsePositiveAmount,
  settleAirtimePurchase,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(req: Request) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as {
      phoneNumber?: unknown;
      amount?: unknown;
      provider?: unknown;
    };
    const amount = parsePositiveAmount(body.amount);

    const result = await settleAirtimePurchase({
      tenant,
      phoneNumber: body.phoneNumber,
      amount,
      provider: body.provider,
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

    console.error("Airtime Purchase Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

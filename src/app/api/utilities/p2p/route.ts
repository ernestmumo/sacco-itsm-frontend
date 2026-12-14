import { NextResponse } from "next/server";
import {
  parsePositiveAmount,
  settleP2pTransfer,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(req: Request) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as {
      recipientId?: unknown;
      amount?: unknown;
      notes?: unknown;
    };
    const amount = parsePositiveAmount(body.amount);

    const result = await settleP2pTransfer({
      tenant,
      recipientId: body.recipientId,
      amount,
      notes: body.notes,
    });

    return NextResponse.json({
      success: true,
      transaction: result.transaction,
      recipientTransaction: result.recipientTransaction,
      stellarTxHash: result.settlement.txHash,
      explorerUrl: result.settlement.explorerUrl,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("P2P Transfer Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

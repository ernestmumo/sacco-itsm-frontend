import { NextRequest, NextResponse } from "next/server";
import {
  settleAdminMemberRefund,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const { id: memberId } = await params;
    const body = (await req.json()) as {
      transactionId?: unknown;
      reason?: unknown;
      ticketId?: unknown;
    };

    const result = await settleAdminMemberRefund({
      tenant,
      memberId,
      transactionId: body.transactionId,
      reason: body.reason,
      ticketId: body.ticketId,
    });

    return NextResponse.json({
      success: true,
      refundTx: result.refundTx,
      stellarTxHash: result.settlement.txHash,
      explorerUrl: result.settlement.explorerUrl,
      linkedTicketId: result.linkedTicketId,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("POST Admin Refund Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { processFintechCbsWebhookPayload } from "@/lib/itsm-telemetry";
import { toSettlementErrorResponse } from "@/lib/settlement";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Record<string, unknown>;
    const result = await processFintechCbsWebhookPayload(payload);

    if (result.healthy) {
      return NextResponse.json(
        { success: true, message: "Transaction successful" },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        ticketId: result.ticketIds[0] ?? null,
        ticketIds: result.ticketIds,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("❌ Fintech CBS Webhook Error:", error);
    return NextResponse.json(
      { error: "Failed to process webhook" },
      { status: 500 }
    );
  }
}

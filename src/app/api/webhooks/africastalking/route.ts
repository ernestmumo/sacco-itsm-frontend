import { NextResponse } from "next/server";
import { processAfricasTalkingWebhookPayload } from "@/lib/itsm-telemetry";
import { toSettlementErrorResponse } from "@/lib/settlement";

export async function POST(request: Request) {
  try {
    const bodyText = await request.text();
    const formData = new URLSearchParams(bodyText);
    const payload = Object.fromEntries(formData.entries());

    const result = await processAfricasTalkingWebhookPayload(payload);

    if (result.healthy) {
      return NextResponse.json(
        { success: true, message: "Session active" },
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

    console.error("❌ Africa's Talking Webhook Error:", error);
    return NextResponse.json(
      { error: "Failed to process webhook" },
      { status: 500 }
    );
  }
}

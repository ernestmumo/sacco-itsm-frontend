import { NextResponse } from "next/server";
import { simulateUnderfundedHorizonFailure } from "@/lib/itsm-telemetry";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Forbidden in production" },
      { status: 403 }
    );
  }

  try {
    const tenant = await getTenantContext("MEMBER");
    const result = await simulateUnderfundedHorizonFailure(tenant);

    return NextResponse.json({
      success: true,
      transactions: [result.transaction.id],
      transaction: result.transaction,
      diagnostics: result.diagnostics,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Stellar Chaos Simulation Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

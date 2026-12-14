import { NextResponse } from "next/server";
import {
  getTenantDividendProjection,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");
    const projection = await getTenantDividendProjection(tenant);

    return NextResponse.json(projection);
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Dividend Projector GET Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

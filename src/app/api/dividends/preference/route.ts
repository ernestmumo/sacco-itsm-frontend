import { NextResponse } from "next/server";
import {
  toSettlementErrorResponse,
  updateDividendPreference,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function PATCH(req: Request) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as { preference?: unknown };

    const result = await updateDividendPreference({
      tenant,
      preference: body.preference,
    });

    return NextResponse.json({
      success: true,
      preference: result.preference,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Dividend Preference PATCH Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getTenantDividendHistory } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");
    const history = await getTenantDividendHistory(tenant);

    return NextResponse.json({ history });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("Dividend History GET Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

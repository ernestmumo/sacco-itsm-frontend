import { NextResponse } from "next/server";
import {
  getSystemConfiguration,
  updateSystemConfiguration,
} from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getTenantContext("ADMIN");
    const config = await getSystemConfiguration();
    return NextResponse.json(config);
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("GET System Config Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const body = (await req.json()) as Record<string, unknown>;
    const config = await updateSystemConfiguration({ tenant, body });

    return NextResponse.json({ success: true, config });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("PATCH System Config Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

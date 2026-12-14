import { NextRequest, NextResponse } from "next/server";
import { getTenantMemberDetail } from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const { id } = await params;
    const member = await getTenantMemberDetail(tenant, id);
    return NextResponse.json(member);
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("GET Admin Member 360 Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

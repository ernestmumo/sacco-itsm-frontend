import { NextResponse } from "next/server";
import { listTenantMembers } from "@/lib/itsm-admin";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tenant = await getTenantContext("ADMIN");
    const members = await listTenantMembers(tenant);
    return NextResponse.json(members);
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("GET Admin Members Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

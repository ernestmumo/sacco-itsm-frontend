import { NextResponse } from "next/server";
import { listTenantIncidents } from "@/lib/itsm-admin";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tenant = await getTenantContext("ADMIN");
    const tickets = await listTenantIncidents(tenant);
    return NextResponse.json(tickets, { status: 200 });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("❌ Failed to fetch incidents:", error);
    return NextResponse.json(
      { error: "Failed to fetch incidents" },
      { status: 500 }
    );
  }
}

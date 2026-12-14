import { NextResponse } from "next/server";
import { createTenantManualTicket } from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(request: Request) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const body = (await request.json()) as {
      vendorId?: unknown;
      severity?: unknown;
      summary?: unknown;
      description?: unknown;
    };

    const ticket = await createTenantManualTicket({
      tenant,
      vendorId: body.vendorId,
      severity: body.severity,
      summary: body.summary,
      description: body.description,
    });

    return NextResponse.json(ticket, { status: 201 });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Failed to create ticket:", error);
    return NextResponse.json(
      { error: "Failed to create ticket" },
      { status: 500 }
    );
  }
}

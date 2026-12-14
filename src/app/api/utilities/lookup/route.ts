import { NextResponse } from "next/server";
import {
  lookupSaccoMember,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(req: Request) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as { identifier?: unknown };
    const recipient = await lookupSaccoMember({
      tenant,
      identifier: body.identifier,
    });

    return NextResponse.json({
      id: recipient.id,
      name: recipient.name,
      email: recipient.email,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Utility Lookup Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

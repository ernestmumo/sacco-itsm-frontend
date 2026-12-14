import { NextRequest, NextResponse } from "next/server";
import {
  createMemberSupportRequest,
  listMemberRequests,
} from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");
    const tickets = await listMemberRequests(tenant);
    return NextResponse.json(tickets);
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("GET Member Tickets Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as {
      category?: unknown;
      summary?: unknown;
      description?: unknown;
      escalatedTransactionIds?: unknown;
    };

    const ticket = await createMemberSupportRequest({
      tenant,
      category: body.category,
      summary: body.summary,
      description: body.description,
      escalatedTransactionIds: body.escalatedTransactionIds,
    });

    return NextResponse.json({ success: true, ticket });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("POST Member Ticket Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

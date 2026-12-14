import { NextRequest, NextResponse } from "next/server";
import { escalateTenantMemberTransactions } from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const { id } = await params;
    const body = (await req.json()) as {
      transactionIds?: unknown;
      assigneeId?: unknown;
      notes?: unknown;
    };

    const ticket = await escalateTenantMemberTransactions({
      tenant,
      memberId: id,
      transactionIds: body.transactionIds,
      assigneeId: body.assigneeId,
      notes: body.notes,
    });

    return NextResponse.json({ success: true, ticket });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("POST Admin Escalate Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import {
  applyForLoan,
  parsePositiveAmount,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(req: NextRequest) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const body = (await req.json()) as {
      amount?: unknown;
      purpose?: unknown;
      durationMonths?: unknown;
      guarantorEmail?: unknown;
    };

    const amount = parsePositiveAmount(body.amount);
    const result = await applyForLoan({
      tenant,
      amount,
      purpose: body.purpose,
      durationMonths: body.durationMonths,
      guarantorEmail: body.guarantorEmail,
    });

    return NextResponse.json({
      success: true,
      applicationId: result.application.id,
      guarantorRequestId: result.guarantorRequest.id,
      message: "Loan application submitted. Waiting for guarantor approval.",
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Loan Application API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

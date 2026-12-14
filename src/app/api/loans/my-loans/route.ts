import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");

    const myLoans = await prisma.loanAccount.findMany({
      where: {
        userId: tenant.userId,
        user: { saccoId: tenant.saccoId },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ loans: myLoans });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("My Loans GET API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

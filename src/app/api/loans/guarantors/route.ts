import { NextResponse } from "next/server";
import { GuarantorStatus, LoanApplicationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");

    const requests = await prisma.guarantorRequest.findMany({
      where: {
        guarantorId: tenant.userId,
        status: GuarantorStatus.PENDING,
        loanApplication: {
          status: LoanApplicationStatus.PENDING,
          user: { saccoId: tenant.saccoId },
        },
      },
      include: {
        loanApplication: {
          include: {
            user: {
              select: { name: true, email: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ requests });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("Guarantor GET API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

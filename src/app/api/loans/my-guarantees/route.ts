import { NextResponse } from "next/server";
import { GuarantorStatus, LoanStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");

    const guarantees = await prisma.guarantorRequest.findMany({
      where: {
        guarantorId: tenant.userId,
        status: GuarantorStatus.APPROVED,
        loanApplication: {
          user: { saccoId: tenant.saccoId },
        },
      },
      include: {
        loanApplication: {
          select: {
            id: true,
            userId: true,
            requestedAmount: true,
            user: {
              select: {
                name: true,
                email: true,
                saccoId: true,
              },
            },
          },
        },
      },
    });

    const guaranteesByBorrower = new Map<string, typeof guarantees>();
    for (const g of guarantees) {
      const borrowerId = g.loanApplication.userId;
      const list = guaranteesByBorrower.get(borrowerId);
      if (list) {
        list.push(g);
      } else {
        guaranteesByBorrower.set(borrowerId, [g]);
      }
    }

    const activeGuarantees: Array<{
      guaranteeId: string;
      borrowerName: string;
      borrowerEmail: string;
      loanAccountId: string;
      principalAmount: number;
      outstandingBalance: number;
      status: LoanStatus;
      guaranteedAmount: number;
    }> = [];

    for (const [borrowerId, borrowerGuarantees] of guaranteesByBorrower.entries()) {
      const borrowerLoans = await prisma.loanAccount.findMany({
        where: {
          userId: borrowerId,
          user: { saccoId: tenant.saccoId },
          status: { in: [LoanStatus.ACTIVE, LoanStatus.DEFAULTED] },
        },
        orderBy: { createdAt: "asc" },
      });

      for (
        let i = 0;
        i < borrowerLoans.length && i < borrowerGuarantees.length;
        i++
      ) {
        const loanAccount = borrowerLoans[i];
        const g = borrowerGuarantees[i];

        activeGuarantees.push({
          guaranteeId: g.id,
          borrowerName: g.loanApplication.user.name,
          borrowerEmail: g.loanApplication.user.email,
          loanAccountId: loanAccount.id,
          principalAmount: loanAccount.principalAmount,
          outstandingBalance: loanAccount.outstandingBalance,
          status: loanAccount.status,
          guaranteedAmount: g.guaranteedAmount,
        });
      }
    }

    return NextResponse.json({ activeGuarantees });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("My Guarantees GET API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

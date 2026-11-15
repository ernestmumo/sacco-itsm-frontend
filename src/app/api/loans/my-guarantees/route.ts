import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Find all APPROVED GuarantorRequests where I am the guarantor
    const guarantees = await (prisma as any).guarantorRequest.findMany({
      where: { 
        guarantorId: session.user.id,
        status: "APPROVED" 
      },
      include: {
        loanApplication: {
          include: { user: true }
        }
      }
    });

    // Now find the matching LoanAccounts for those applications
    // Since we don't have loanApplicationId in LoanAccount, we match by userId 
    // and take their most recent loan. (A bit hacky but works for demo)
    const activeGuarantees = [];

    // Group guarantees by borrower to prevent duplicating the same loan
    const guaranteesByBorrower = new Map();
    for (const g of guarantees) {
      const borrowerId = g.loanApplication.userId;
      if (!guaranteesByBorrower.has(borrowerId)) {
        guaranteesByBorrower.set(borrowerId, []);
      }
      guaranteesByBorrower.get(borrowerId).push(g);
    }

    for (const [borrowerId, borrowerGuarantees] of guaranteesByBorrower.entries()) {
      // Fetch all active/defaulted loans for this borrower, oldest first
      const borrowerLoans = await (prisma as any).loanAccount.findMany({
        where: { 
          userId: borrowerId,
          status: { in: ["ACTIVE", "DEFAULTED"] }
        },
        orderBy: { createdAt: "asc" }
      });

      // Match them up sequentially so we don't show the same loan 3 times!
      for (let i = 0; i < borrowerLoans.length && i < borrowerGuarantees.length; i++) {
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
          guaranteedAmount: g.guaranteedAmount
        });
      }
    }

    return NextResponse.json({ activeGuarantees });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

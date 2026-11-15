import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { action } = await req.json(); // "APPROVE" or "REJECT"

    if (!["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    // NEXT.JS 15 FIX: Unwrap the params promise
    const unwrappedParams = await params;
    const reqId = unwrappedParams.id;

    // 1. Fetch the request to ensure it exists and belongs to this user
    const guarantorReq = await (prisma as any).guarantorRequest.findUnique({
      where: { id: reqId }
    });

    if (!guarantorReq || guarantorReq.guarantorId !== session.user.id) {
      return NextResponse.json({ error: "Request not found or unauthorized" }, { status: 404 });
    }

    // 2. Business Logic Gate: Guarantor Integrity Check
    // If the member approving the loan is currently in DEFAULT on their own loan, block approval.
    if (action === "APPROVE") {
      const myLoans = await (prisma as any).loanAccount.findMany({
        where: { userId: session.user.id, status: "DEFAULTED" }
      });

      if (myLoans.length > 0) {
        return NextResponse.json({ 
          error: "Approval Blocked: You have a defaulted loan account. Per SACCO policy, you cannot act as a guarantor until your own debt is cleared." 
        }, { status: 403 });
      }
    }

    // 3. Update Request Status
    const updatedReq = await (prisma as any).guarantorRequest.update({
      where: { id: reqId },
      data: { status: action === "APPROVE" ? "APPROVED" : "REJECTED" },
      include: { loanApplication: true }
    });

    // 4. In a full system, if APPROVED, we would check if ALL required guarantors have approved.
    // For this prototype, a single approval fully activates the loan.
    if (action === "APPROVE") {
      // Update LoanApplication
      await (prisma as any).loanApplication.update({
        where: { id: updatedReq.loanApplicationId },
        data: { status: "APPROVED" }
      });
      
      // Calculate Flat Rate Interest for the demo
      const principal = updatedReq.loanApplication.requestedAmount;
      const months = updatedReq.loanApplication.durationMonths;
      const totalInterest = principal * 0.12 * (months / 12);
      const totalPayable = principal + totalInterest;

      // Create ACTIVE Loan Account
      await (prisma as any).loanAccount.create({
        data: {
          userId: updatedReq.loanApplication.userId,
          principalAmount: principal,
          outstandingBalance: totalPayable,
          status: "ACTIVE"
        }
      });

      // Disburse funds to borrower's FOSA
      await (prisma as any).memberWallet.update({
        where: { userId: updatedReq.loanApplication.userId },
        data: { withdrawableBalance: { increment: principal } }
      });
    }

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error(`Guarantor Action API Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { amount, purpose, durationMonths, guarantorEmail } = await req.json();

    if (!amount || amount <= 0 || !purpose || !guarantorEmail) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // 1. Verify guarantor exists
    const guarantor = await prisma.user.findUnique({
      where: { email: guarantorEmail }
    });

    if (!guarantor) {
      return NextResponse.json({ error: "Guarantor not found in the SACCO registry." }, { status: 404 });
    }

    if (guarantor.id === session.user.id) {
      return NextResponse.json({ error: "You cannot guarantee your own loan." }, { status: 400 });
    }

    // 2. Business Logic Gate: Borrowing Limit Re-check (Server Side Validation)
    const wallet = await (prisma as any).memberWallet.findUnique({
      where: { userId: session.user.id }
    });

    const loans = await (prisma as any).loanAccount.findMany({
      where: { userId: session.user.id, status: "ACTIVE" }
    });

    const totalLoanBalance = loans.reduce((sum: number, loan: any) => sum + loan.outstandingBalance, 0);
    const maxBorrowingPower = (wallet?.depositsBalance || 0) * 3 - totalLoanBalance;

    if (amount > maxBorrowingPower) {
      return NextResponse.json({ 
        error: "Server Error: Requested amount exceeds your SACCO-defined borrowing power." 
      }, { status: 403 });
    }

    // 3. Create Loan Application
    const application = await (prisma as any).loanApplication.create({
      data: {
        userId: session.user.id,
        requestedAmount: Number(amount),
        purpose,
        durationMonths: Number(durationMonths),
        status: "PENDING"
      }
    });

    // 4. Create Guarantor Request
    await (prisma as any).guarantorRequest.create({
      data: {
        loanApplicationId: application.id,
        guarantorId: guarantor.id,
        guaranteedAmount: Number(amount), // Assuming full guarantee for simplicity
        status: "PENDING"
      }
    });

    return NextResponse.json({ 
      success: true, 
      message: "Loan application submitted. Waiting for guarantor approval."
    });

  } catch (error: any) {
    console.error(`Loan Application API Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

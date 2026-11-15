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

    const { amount } = await req.json();
    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }

    const unwrappedParams = await params;
    const loanId = unwrappedParams.id;

    // ACID-compliant transaction to deduct from Guarantor's FOSA and pay off the loan
    await (prisma as any).$transaction(async (tx: any) => {
      // 1. Get guarantor's wallet
      const wallet = await tx.memberWallet.findUnique({ where: { userId: session.user.id } });
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient FOSA Liquidity. Please deposit via M-Pesa to FOSA first.");
      }

      // 2. Get the defaulted loan
      const loan = await tx.loanAccount.findUnique({ where: { id: loanId } });
      if (!loan || loan.status !== "DEFAULTED") {
        throw new Error("Loan is not in a DEFAULTED state or does not exist.");
      }

      // 3. Deduct from Guarantor FOSA
      await tx.memberWallet.update({
        where: { userId: session.user.id },
        data: { withdrawableBalance: { decrement: amount } }
      });

      // 4. Reduce loan outstanding balance
      const newOutstanding = Math.max(0, loan.outstandingBalance - amount);
      await tx.loanAccount.update({
        where: { id: loanId },
        data: {
          outstandingBalance: newOutstanding,
          status: newOutstanding === 0 ? "CLEARED" : loan.status
        }
      });

      // 5. Create Ledger Entry for Guarantor
      await tx.transaction.create({
        data: {
          userId: session.user.id,
          amount,
          type: "INTERNAL_TRANSFER",
          status: "COMPLETED",
          metadata: { note: `Guarantor Repayment for Defaulted Loan ${loanId}` }
        }
      });
    });

    return NextResponse.json({ success: true, message: "Guarantor payment successful" });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}

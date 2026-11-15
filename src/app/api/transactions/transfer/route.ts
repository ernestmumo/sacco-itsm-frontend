import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    const { amount } = await req.json();

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid transfer amount" }, { status: 400 });
    }

    // ACID-compliant transaction to move money from BOSA to FOSA
    const transferResult = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      
      if (!wallet || wallet.depositsBalance < amount) {
        throw new Error("Insufficient BOSA Savings for this transfer");
      }

      // Deduct from BOSA (depositsBalance), Add to FOSA (withdrawableBalance)
      const updatedWallet = await tx.memberWallet.update({
        where: { userId },
        data: { 
          depositsBalance: { decrement: amount },
          withdrawableBalance: { increment: amount }
        }
      });

      // Create Ledger Entry
      const transaction = await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "INTERNAL_TRANSFER",
          status: "COMPLETED",
          metadata: { note: "BOSA to FOSA Transfer" }
        }
      });

      return transaction;
    });

    return NextResponse.json({ success: true, transaction: transferResult });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}

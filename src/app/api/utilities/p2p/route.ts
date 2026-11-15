import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const senderId = session.user.id;

    const { recipientId, amount, notes } = await req.json();

    if (!recipientId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid transfer parameters" }, { status: 400 });
    }

    if (senderId === recipientId) {
       return NextResponse.json({ error: "Cannot transfer to self" }, { status: 400 });
    }

    // Execute an ACID-compliant Interactive Transaction
    // If any step in this block fails or throws an error, Prisma rolls back everything.
    const transferResult = await (prisma as any).$transaction(async (tx: any) => {
      
      // 1. Fetch sender's wallet
      const senderWallet = await tx.memberWallet.findUnique({
        where: { userId: senderId }
      });

      if (!senderWallet || senderWallet.withdrawableBalance < amount) {
        throw new Error("Insufficient withdrawable funds");
      }

      // 2. Fetch recipient's wallet
      const recipientWallet = await tx.memberWallet.findUnique({
        where: { userId: recipientId }
      });

      if (!recipientWallet) {
        throw new Error("Recipient wallet not found");
      }

      // 3. Deduct from Sender
      await tx.memberWallet.update({
        where: { userId: senderId },
        data: { withdrawableBalance: senderWallet.withdrawableBalance - amount }
      });

      // 4. Add to Recipient
      await tx.memberWallet.update({
        where: { userId: recipientId },
        data: { withdrawableBalance: recipientWallet.withdrawableBalance + amount }
      });

      // 5. Create Sender Ledger Entry (Debit/OUT)
      const senderTx = await tx.transaction.create({
        data: {
          userId: senderId,
          amount: amount,
          type: "P2P_TRANSFER_OUT",
          status: "COMPLETED",
          metadata: { recipientId, notes }
        }
      });

      // 6. Create Recipient Ledger Entry (Credit/IN)
      await tx.transaction.create({
        data: {
          userId: recipientId,
          amount: amount,
          type: "P2P_TRANSFER_IN",
          status: "COMPLETED",
          // We link the recipient's transaction back to the sender's transaction ID for auditing
          metadata: { senderId, notes, linkedTxId: senderTx.id } 
        }
      });

      return senderTx;
    });

    // 7. Trigger Dual SMS Notifications
    try {
        const { sendSMS } = await import("@/lib/vendors/africastalking");
        
        const sender = await (prisma as any).user.findUnique({ where: { id: senderId }, include: { memberWallet: true } });
        const recipient = await (prisma as any).user.findUnique({ where: { id: recipientId }, include: { memberWallet: true } });

        if (sender && sender.phoneNumber) {
            const senderPhone = sender.phoneNumber.startsWith("+") ? sender.phoneNumber : `+${sender.phoneNumber}`;
            const msg = `Confirmed. You sent Ksh ${amount} to ${recipient.name}. New Balance: Ksh ${sender.memberWallet.withdrawableBalance}.`;
            await sendSMS(senderPhone, msg);
        }

        if (recipient && recipient.phoneNumber) {
            const recipientPhone = recipient.phoneNumber.startsWith("+") ? recipient.phoneNumber : `+${recipient.phoneNumber}`;
            const msg = `You have received Ksh ${amount} from ${sender.name} via SACCO Connect. New Balance: Ksh ${recipient.memberWallet.withdrawableBalance}.`;
            await sendSMS(recipientPhone, msg);
        }
    } catch (smsError) {
        console.error("P2P SMS Error:", smsError);
    }

    return NextResponse.json({ success: true, transaction: transferResult });

  } catch (error: any) {
    // Return a 400 with the exact error thrown inside the transaction (e.g., "Insufficient withdrawable funds")
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}

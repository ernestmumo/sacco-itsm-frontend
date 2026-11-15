import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    // billerCode: "KPLC_PREPAID", accountIdentifier: meterNumber
    const { accountIdentifier, amount, billerCode } = await req.json(); 

    if (!accountIdentifier || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid paybill parameters" }, { status: 400 });
    }

    // 1. Database-Level Locking & Deduction (ACID)
    const transactionRecord = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient withdrawable funds for bill payment");
      }

      // Lock and deduct funds
      await tx.memberWallet.update({
        where: { userId },
        data: { withdrawableBalance: wallet.withdrawableBalance - amount }
      });

      // Write pending ledger entry
      return await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "UTILITY_PAYMENT",
          status: "PENDING", // Crucial for long-running utility operations
          metadata: { accountIdentifier, billerCode }
        }
      });
    });

    // 2. External Vendor Integration (Simulated PayBill API)
    // KPLC token generation can take several seconds via external banking aggregators.
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Simulate generation of KPLC token
    const mockGeneratedToken = billerCode === "KPLC_PREPAID" ? 
      `${Math.floor(Math.random() * 9999)}-${Math.floor(Math.random() * 9999)}-${Math.floor(Math.random() * 9999)}-${Math.floor(Math.random() * 9999)}` 
      : null;

    // 3. Update transaction upon Vendor Success
    // We update the metadata column with the freshly generated token
    const finalTx = await (prisma as any).transaction.update({
        where: { id: transactionRecord.id },
        data: {
            status: "COMPLETED",
            metadata: {
                accountIdentifier,
                billerCode,
                generatedToken: mockGeneratedToken,
                clearedAt: new Date().toISOString()
            }
        }
    });

    // 4. Trigger SMS Notification
    const userPhone = (session.user as any).phoneNumber;
    if (userPhone) {
        try {
            const { sendSMS } = await import("@/lib/vendors/africastalking");
            const wallet = await (prisma as any).memberWallet.findUnique({ where: { userId } });
            const formattedPhone = userPhone.startsWith("+") ? userPhone : `+${userPhone}`;
            let smsMessage = `SACCO Connect: Your ${billerCode.replace("_", " ")} bill of Ksh ${amount} has been paid.`;
            if (mockGeneratedToken) {
              smsMessage += ` Token: ${mockGeneratedToken}.`;
            }
            smsMessage += ` Balance: Ksh ${wallet.withdrawableBalance}.`;
            await sendSMS(formattedPhone, smsMessage);
        } catch (smsError) {
            console.error("SMS Error:", smsError);
        }
    }

    return NextResponse.json({ success: true, transaction: finalTx });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}

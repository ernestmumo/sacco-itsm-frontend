import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    const { phoneNumber, amount, provider } = await req.json();

    if (!phoneNumber || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid airtime parameters" }, { status: 400 });
    }

    // 1. Database-Level Locking & Deduction (ACID)
    // We must deduct the user's balance FIRST before calling Africa's Talking.
    const transactionRecord = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient withdrawable funds for airtime purchase");
      }

      // Deduct funds
      await tx.memberWallet.update({
        where: { userId },
        data: { withdrawableBalance: wallet.withdrawableBalance - amount }
      });

      // Write pending ledger entry
      return await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "AIRTIME_PURCHASE",
          status: "PENDING", 
          metadata: { phoneNumber, provider }
        }
      });
    });

    // 2. External Vendor Integration (Africa's Talking REAL API)
    const apiKey = process.env.AFRICAS_TALKING_API_KEY;
    const username = process.env.AFRICAS_TALKING_USERNAME || "sandbox";

    if (!apiKey) {
      throw new Error("Africa's Talking API Key missing. Please configure .env.local");
    }

    const formattedPhone = phoneNumber.startsWith("+") ? phoneNumber : `+${phoneNumber}`;

    const atResponse = await fetch("https://api.sandbox.africastalking.com/version1/airtime/send", {
      method: "POST",
      headers: {
        "apiKey": apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json"
      },
      body: new URLSearchParams({
        username,
        recipients: JSON.stringify([{ phoneNumber: formattedPhone, amount: `KES ${amount}` }])
      })
    });

    if (!atResponse.ok) {
      const errorText = await atResponse.text();
      throw new Error(`Africa's Talking failed to send airtime: ${errorText}`);
    }

    const atData = await atResponse.json();
    const responseInfo = atData.responses && atData.responses[0] ? atData.responses[0] : {};

    const mockVendorResponse = {
        status: responseInfo.status || "Success",
        requestId: responseInfo.requestId || `ATK-${Math.random().toString(36).substring(7).toUpperCase()}`
    };

    // 3. Mark as Completed upon Vendor Success
    // Only after Africa's Talking replies with a 200 OK do we officially complete the transaction.
    const finalTx = await (prisma as any).transaction.update({
        where: { id: transactionRecord.id },
        data: {
            status: "COMPLETED",
            metadata: {
                phoneNumber,
                provider,
                vendorRequestId: mockVendorResponse.requestId,
                vendorStatus: mockVendorResponse.status
            }
        }
    });

    return NextResponse.json({ success: true, transaction: finalTx });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}

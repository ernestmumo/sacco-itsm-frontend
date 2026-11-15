import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();

    // Safaricom B2C callbacks are wrapped in a "Result" object
    const result = data.Result;
    if (!result) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const resultCode = result.ResultCode;
    const resultDesc = result.ResultDesc;

    // In a production environment, you would match this using a stored OriginatorConversationID,
    // ConversationID, or a custom URL parameter you attached to the ResultURL (e.g., ?txId=123).
    // For this prototype, we will look for the most recent PENDING withdrawal.
    const pendingTx = await (prisma as any).transaction.findFirst({
      where: { type: "WITHDRAWAL", status: "PENDING" },
      orderBy: { createdAt: "desc" }
    });

    if (!pendingTx) {
      console.warn("B2C Webhook received, but no PENDING withdrawal found.");
      return NextResponse.json({ success: true }); // Always return 200 to Safaricom
    }

    if (resultCode === 0) {
      // SUCCESS: The money was successfully sent to the user's M-Pesa
      
      // Extract Receipt and Working Account Funds from ResultParameters
      let receiptNumber = "UNKNOWN";
      let workingFunds = 0;
      
      if (result.ResultParameters && result.ResultParameters.ResultParameter) {
        for (const param of result.ResultParameters.ResultParameter) {
          if (param.Key === "TransactionReceipt") receiptNumber = param.Value;
          if (param.Key === "B2CWorkingAccountAvailableFunds") workingFunds = param.Value;
        }
      }

      await (prisma as any).transaction.update({
        where: { id: pendingTx.id },
        data: {
          status: "COMPLETED",
          mpesaReceiptNumber: receiptNumber,
          metadata: {
            ...pendingTx.metadata,
            darajaResultDesc: resultDesc,
            b2cWorkingFundsRemaining: workingFunds
          }
        }
      });

    } else {
      // FAILURE: The transaction failed (e.g., user is blocked, invalid number, no funds in Paybill)
      // We MUST reverse the transaction and refund the member's SACCO FOSA balance!
      
      console.error(`B2C Failed [${resultCode}]: ${resultDesc}`);

      await (prisma as any).$transaction([
        // 1. Mark transaction as FAILED
        (prisma as any).transaction.update({
          where: { id: pendingTx.id },
          data: {
            status: "FAILED",
            metadata: {
              ...pendingTx.metadata,
              darajaResultDesc: resultDesc,
              errorCode: resultCode
            }
          }
        }),
        
        // 2. Refund the FOSA withdrawableBalance
        (prisma as any).memberWallet.update({
          where: { userId: pendingTx.userId },
          data: { withdrawableBalance: { increment: pendingTx.amount } }
        })
      ]);
    }

    // Always acknowledge Safaricom immediately
    return NextResponse.json({ success: true });
    
  } catch (error) {
    console.error("B2C Webhook Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

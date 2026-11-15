import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    
    // Safaricom Callback Structure Check
    if (!body.Body || !body.Body.stkCallback) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const callback = body.Body.stkCallback;
    const checkoutRequestId = callback.CheckoutRequestID;
    const resultCode = callback.ResultCode;

    // We don't have a direct field for checkoutRequestId, so we fetch all transactions
    // (In a real app, you'd index a specific field, but this is a prototype)
    const allTransactions = await (prisma as any).transaction.findMany();
    
    const transaction = allTransactions.find((tx: any) => 
      tx.metadata && tx.metadata.checkoutRequestId === checkoutRequestId
    );

    if (!transaction) {
      console.warn(`[M-PESA WEBHOOK] Transaction for CheckoutRequestID ${checkoutRequestId} not found.`);
      return NextResponse.json({ success: true }); // Always return 200 to Safaricom to prevent retries
    }

    // --- IDEMPOTENCY LOCK ---
    // If we already manually bypassed and credited this transaction in the deposit route,
    // we MUST ignore this delayed webhook to prevent double-crediting!
    if (transaction.status === "COMPLETED") {
      console.log(`[M-PESA WEBHOOK] Transaction ${transaction.id} already COMPLETED via prototype bypass. Ignoring delayed webhook.`);
      return NextResponse.json({ success: true });
    }

    if (resultCode !== 0) {
      console.log(`[M-PESA WEBHOOK] Transaction ${transaction.id} failed. Code: ${resultCode}. Desc: ${callback.ResultDesc}`);
      // Mark as Failed
      await (prisma as any).transaction.update({
        where: { id: transaction.id },
        data: { status: "FAILED" }
      });
      return NextResponse.json({ success: true });
    }

    // Success! Extract the M-Pesa Receipt Number
    const items = callback.CallbackMetadata.Item;
    const receiptItem = items.find((item: any) => item.Name === "MpesaReceiptNumber");
    const receiptNumber = receiptItem ? receiptItem.Value : "UNKNOWN";

    console.log(`[M-PESA WEBHOOK] Transaction ${transaction.id} successful. Receipt: ${receiptNumber}`);

    // Update Transaction to COMPLETED
    await (prisma as any).transaction.update({
      where: { id: transaction.id },
      data: { 
        status: "COMPLETED",
        mpesaReceiptNumber: receiptNumber 
      }
    });

    // Credit the Member's Wallet if it's a Deposit or Loan Repayment
    // (For Loan Repayment, we should technically reduce the loan balance, but we'll 
    // keep it simple for the deposit prototype)
    if (transaction.type === "DEPOSIT" || transaction.type === "LOAN_REPAYMENT") {
      await (prisma as any).memberWallet.update({
        where: { userId: transaction.userId },
        data: {
          depositsBalance: { increment: transaction.amount }
        }
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[M-PESA WEBHOOK] Error processing callback:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

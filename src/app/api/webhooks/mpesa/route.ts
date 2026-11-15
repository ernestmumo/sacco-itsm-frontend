import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Mocking Safaricom Daraja API Webhook Callback
// Safaricom sends POST requests to this endpoint when a B2C or STK Push completes.
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();

    // The Daraja payload structure (Mocked)
    const { 
      transactionId, 
      resultCode, // 0 = Success, others = Failure
      resultDesc, 
      mpesaReceiptNumber 
    } = payload;

    if (!transactionId || resultCode === undefined) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // 1. Fetch the pending transaction
    const transaction = await (prisma as any).transaction.findUnique({
      where: { id: transactionId },
    });

    if (!transaction) {
      // If we get a callback for an unknown transaction, log it as an anomaly webhook log
      await (prisma as any).webhookLog.create({
        data: {
          vendorId: "vendor_safaricom_mock_id", // Assuming Safaricom has a specific vendor ID in our DB
          eventType: "ORPHANED_CALLBACK",
          targetEndpoint: "/api/webhooks/mpesa",
          payload,
          errorMessage: `Received callback for unknown transaction ID: ${transactionId}`,
        }
      });
      return NextResponse.json({ success: true, message: "Acknowledged, but transaction not found." });
    }

    if (transaction.status !== "PENDING") {
      return NextResponse.json({ success: true, message: "Transaction already processed." });
    }

    // 2. Process based on Result Code
    if (resultCode === 0) {
      // SUCCESS Path
      await (prisma as any).$transaction(async (tx: any) => {
        // Mark transaction as COMPLETED
        await tx.transaction.update({
          where: { id: transactionId },
          data: { status: "COMPLETED", mpesaReceiptNumber: mpesaReceiptNumber || `MSG${Date.now()}` }
        });

        // Update the member's wallet balance
        const wallet = await tx.memberWallet.findUnique({ where: { userId: transaction.userId } });
        
        if (transaction.type === "DEPOSIT") {
          await tx.memberWallet.update({
            where: { id: wallet.id },
            data: { depositsBalance: wallet.depositsBalance + transaction.amount }
          });
        } else if (transaction.type === "WITHDRAW") {
          await tx.memberWallet.update({
            where: { id: wallet.id },
            data: { depositsBalance: wallet.depositsBalance - transaction.amount }
          });
        } else if (transaction.type === "REPAY" && transaction.loanAccountId) {
          // Reduce loan balance
          const loan = await tx.loanAccount.findUnique({ where: { id: transaction.loanAccountId } });
          const newBalance = Math.max(0, loan.outstandingBalance - transaction.amount);
          
          await tx.loanAccount.update({
            where: { id: loan.id },
            data: { 
              outstandingBalance: newBalance,
              status: newBalance === 0 ? "CLOSED" : loan.status 
            }
          });
        }
      });

    } else {
      // FAILURE Path (Exception Feed Trigger)
      await (prisma as any).transaction.update({
        where: { id: transactionId },
        data: { status: "FAILED" }
      });

      // --- THE ITSM INCIDENT GENERATOR (CHUNK 4 & SLA EXCEPTION) ---
      // If the failure is a systemic issue (e.g. 503 Service Unavailable or M-Pesa Timeout)
      // we do NOT just silently fail. We automatically open an IT Support Ticket.
      if (resultCode === 503 || resultCode === 1032) {
        
        // Find the Vendor record for Safaricom to link the ticket
        const safaricomVendor = await (prisma as any).vendor.findFirst({
          where: { name: "Safaricom" }
        });

        if (safaricomVendor) {
          // 1. Create a raw webhook log
          await (prisma as any).webhookLog.create({
            data: {
              vendorId: safaricomVendor.id,
              eventType: "TRANSACTION_FAILED",
              targetEndpoint: "/api/webhooks/mpesa",
              payload,
              errorMessage: resultDesc,
              statusCode: String(resultCode)
            }
          });

          // 2. Open a CRITICAL IT Support Ticket automatically!
          await (prisma as any).ticket.create({
            data: {
              vendorId: safaricomVendor.id,
              severity: "CRITICAL",
              summary: `Automated Incident: M-Pesa API Failure (${resultDesc})`,
              description: `A member transaction (ID: ${transactionId}) just failed due to vendor downtime or timeout. Result Code: ${resultCode}. Immediate investigation required as SLAs may be breached.`,
              status: "OPEN",
              isSecurityIncident: false,
            }
          });
        }
      }
    }

    return NextResponse.json({ success: true, message: "Callback processed successfully." });

  } catch (error: any) {
    console.error(`M-Pesa Webhook Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

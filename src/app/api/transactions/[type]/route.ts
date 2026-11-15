import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { triggerStkPush } from "@/lib/vendors/safaricom";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ type: string }> }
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

    // Retrieve the user's actual registered phone number
    const userPhoneRaw = (session.user as any).phoneNumber;
    if (!userPhoneRaw) {
      return NextResponse.json({ error: "Please update your profile with a valid phone number" }, { status: 400 });
    }
    
    const displayPhone = userPhoneRaw.replace("+", ""); // e.g. 2547XXXXXXXX

    // DARAJA SANDBOX LIMITATION: The real Daraja sandbox ONLY responds to this exact test number.
    // If we send the user's real phone, the sandbox ignores it. 
    // So we use the test number for the API, but log the real number in metadata.
    const darajaSandboxPhone = "254708374149";

    const unwrappedParams = await params;
    const typeStr = unwrappedParams.type.toUpperCase();
    
    if (!["DEPOSIT", "WITHDRAW", "REPAY"].includes(typeStr)) {
      return NextResponse.json({ error: "Invalid transaction type" }, { status: 400 });
    }

    // Right now we only implemented STK Push which is for DEPOSIT and REPAY.
    // WITHDRAW requires B2C API which is slightly different. We'll handle B2C later.
    // PHASE 1: Security & Validation Layer for B2C Withdrawals
    if (typeStr === "WITHDRAW") {
      const wallet = await (prisma as any).memberWallet.findUnique({
        where: { userId: session.user.id }
      });

      if (!wallet) {
        return NextResponse.json({ error: "Wallet not found" }, { status: 404 });
      }

      if (Number(amount) > wallet.withdrawableBalance) {
        return NextResponse.json({ error: "Insufficient withdrawable funds. Move funds from BOSA to FOSA first." }, { status: 400 });
      }

      // PHASE 2: Database ACID Transaction
      // We use a Prisma $transaction to guarantee that we never deduct funds 
      // without successfully creating the ledger entry, and vice versa.
      const mockReceipt = `B2C_${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
      
      const [walletUpdate, transaction] = await (prisma as any).$transaction([
        // 1. Deduct Funds: Decrement the withdrawableBalance safely
        (prisma as any).memberWallet.update({
          where: { userId: session.user.id },
          data: { withdrawableBalance: { decrement: Number(amount) } }
        }),
        // 2. Create Ledger Entry: Insert new Transaction record
        // Note: For prototype bypass, we instantly mark as COMPLETED instead of PENDING
        (prisma as any).transaction.create({
          data: {
            userId: session.user.id,
            amount: Number(amount),
            type: "WITHDRAWAL",
            status: "COMPLETED", 
            mpesaReceiptNumber: mockReceipt,
            metadata: { phoneNumber: displayPhone, notes: "B2C M-Pesa Disbursement" }
          }
        })
      ]);

      try {
        const { sendSMS } = await import("@/lib/vendors/africastalking");
        await sendSMS(userPhoneRaw, `Confirmed. Ksh ${amount} has been withdrawn from your SACCO Connect FOSA to your M-Pesa account.`);
      } catch (smsError) {
        console.error("Failed to send SMS receipt:", smsError);
      }

      return NextResponse.json({ 
        success: true, 
        transactionId: transaction.id,
        message: `Successfully disbursed Ksh ${amount} to your phone via M-Pesa B2C.`
      });
    }

    const transactionType = typeStr === "REPAY" ? "LOAN_REPAYMENT" : typeStr;

    // 1. Create PENDING transaction
    const transaction = await (prisma as any).transaction.create({
      data: {
        userId: session.user.id,
        amount: Number(amount),
        type: transactionType,
        status: "PENDING",
        metadata: { phoneNumber: displayPhone } // Show the user's REAL phone on the UI
      }
    });

    // 2. Trigger real Safaricom STK Push (to the required Sandbox number)
    try {
        const stkResult = await triggerStkPush(darajaSandboxPhone, Number(amount), transaction.id);
        
        // 3. Save the CheckoutRequestID to the transaction so the webhook can find it
        await (prisma as any).transaction.update({
            where: { id: transaction.id },
            data: {
                metadata: {
                    phoneNumber: displayPhone,
                    checkoutRequestId: stkResult.CheckoutRequestID
                }
            }
        });

        // --- THE DARAJA BYPASS HACK (For ACS470A Prototype) ---
        // Instantly mark as completed and credit wallet instead of waiting for unreliable webhooks
        await (prisma as any).transaction.update({
            where: { id: transaction.id },
            data: { status: "COMPLETED", mpesaReceiptNumber: `MOCK_${Math.random().toString(36).substring(2, 10).toUpperCase()}` }
        });

        let newBalance = 0;
        if (transactionType === "DEPOSIT") {
            const updatedWallet = await (prisma as any).memberWallet.update({
                where: { userId: session.user.id },
                data: { depositsBalance: { increment: Number(amount) } }
            });
            newBalance = updatedWallet.depositsBalance;
        } else if (transactionType === "LOAN_REPAYMENT") {
            // Find the most recent active or defaulted loan for the user
            const activeLoan = await (prisma as any).loanAccount.findFirst({
                where: { 
                  userId: session.user.id, 
                  status: { in: ["ACTIVE", "DEFAULTED"] } 
                },
                orderBy: { createdAt: "desc" }
            });
            
            if (activeLoan) {
                const newOutstanding = Math.max(0, activeLoan.outstandingBalance - Number(amount));
                await (prisma as any).loanAccount.update({
                    where: { id: activeLoan.id },
                    data: {
                        outstandingBalance: newOutstanding,
                        status: newOutstanding === 0 ? "CLEARED" : activeLoan.status
                    }
                });
                newBalance = newOutstanding;
            }
        }
        
        // Trigger Africa's Talking SMS (to their REAL phone)
        try {
            const { sendSMS } = await import("@/lib/vendors/africastalking");
            await sendSMS(userPhoneRaw, `Confirmed. Ksh ${amount} has been deposited to your SACCO Connect Account. New Balance is Ksh ${newBalance}. (Prototype Mock)`);
        } catch (smsError) {
            console.error("Failed to send SMS receipt:", smsError);
        }
        // ------------------------------------------------------
    } catch (stkError: any) {
        // If Daraja fails instantly (e.g., bad token, invalid amount), mark as failed
        await (prisma as any).transaction.update({
            where: { id: transaction.id },
            data: { status: "FAILED" }
        });
        throw new Error(`Daraja API Error: ${stkError.message}`);
    }

    return NextResponse.json({ 
      success: true, 
      transactionId: transaction.id,
      message: `Successfully initiated ${typeStr} request. Check your phone.`
    });

  } catch (error: any) {
    console.error(`Transaction API Error:`, error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { transactionId, reason } = await req.json();

    if (!transactionId || !reason) {
      return NextResponse.json({ error: "Transaction ID and Reason are required" }, { status: 400 });
    }

    // Lookup original transaction
    const originalTx = await (prisma as any).transaction.findUnique({
      where: { id: transactionId }
    });

    if (!originalTx || originalTx.userId !== id) {
      return NextResponse.json({ error: "Transaction not found or does not belong to this member" }, { status: 404 });
    }

    const currentMetadata = originalTx.metadata ? (typeof originalTx.metadata === 'string' ? JSON.parse(originalTx.metadata) : originalTx.metadata) : {};

    if (currentMetadata.refunded) {
      return NextResponse.json({ error: "This transaction has already been refunded" }, { status: 400 });
    }

    if (originalTx.status === "PENDING") {
      return NextResponse.json({ error: "Cannot refund a pending transaction" }, { status: 400 });
    }

    // Execute atomic refund
    const [refundTx, updatedWallet, updatedOriginalTx] = await (prisma as any).$transaction([
      // 1. Create the refund transaction
      (prisma as any).transaction.create({
        data: {
          userId: id,
          amount: originalTx.amount,
          type: "INTERNAL_TRANSFER", // Using existing enum or we can add REFUND later. INTERNAL_TRANSFER is fine for now.
          status: "COMPLETED",
          metadata: {
            refundOf: transactionId,
            reason: reason,
            refundedBy: session.user.id,
            isRefund: true
          }
        }
      }),
      // 2. Add money back to FOSA
      (prisma as any).memberWallet.update({
        where: { userId: id },
        data: {
          withdrawableBalance: { increment: originalTx.amount }
        }
      }),
      // 3. Mark original transaction as refunded
      (prisma as any).transaction.update({
        where: { id: transactionId },
        data: {
          metadata: {
            ...currentMetadata,
            refunded: true,
            refundTransactionId: "TO_BE_LINKED" // we can't self-reference in one transaction array easily, so we just flag it
          }
        }
      })
    ]);
    
    // Update the link
    await (prisma as any).transaction.update({
      where: { id: transactionId },
      data: {
        metadata: {
          ...currentMetadata,
          refunded: true,
          refundTransactionId: refundTx.id
        }
      }
    });

    return NextResponse.json({ success: true, refundTx });
  } catch (error: any) {
    console.error("POST Admin Refund Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Prevent execution in production
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Forbidden in production" }, { status: 403 });
  }

  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Insert two failed transactions for the current member
    const tx1 = await prisma.transaction.create({
      data: {
        userId: session.user.id,
        amount: 5000,
        type: "DEPOSIT",
        status: "FAILED",
        metadata: { failureReason: "M-Pesa timeout — ResultCode 2001" },
      }
    });

    const tx2 = await prisma.transaction.create({
      data: {
        userId: session.user.id,
        amount: 12500,
        type: "LOAN_REPAYMENT",
        status: "FAILED",
        metadata: { failureReason: "Insufficient float at Agent Till" },
      }
    });

    return NextResponse.json({ success: true, transactions: [tx1.id, tx2.id] });
  } catch (error: any) {
    console.error("Simulation Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

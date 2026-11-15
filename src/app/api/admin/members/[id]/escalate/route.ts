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

    const { transactionIds, assigneeId, notes } = await req.json();

    if (!transactionIds || !Array.isArray(transactionIds) || transactionIds.length === 0) {
      return NextResponse.json({ error: "No transactions selected" }, { status: 400 });
    }
    if (!assigneeId) {
      return NextResponse.json({ error: "Assignee is required" }, { status: 400 });
    }
    if (!notes) {
      return NextResponse.json({ error: "Notes are required" }, { status: 400 });
    }

    // Verify transactions belong to this member
    const txns = await prisma.transaction.findMany({
      where: {
        id: { in: transactionIds },
        userId: id
      }
    });

    if (txns.length !== transactionIds.length) {
      return NextResponse.json({ error: "Invalid transaction selection" }, { status: 400 });
    }

    // Determine member details
    const member = await prisma.user.findUnique({
      where: { id: id },
      select: { name: true }
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const ticket = await prisma.ticket.create({
      data: {
        source: "SYSTEM",
        category: "TRANSACTION_DISPUTE",
        severity: "CRITICAL", // Derived from transaction dispute category
        memberId: id,
        assigneeId: assigneeId,
        summary: `Transaction Investigation: ${transactionIds.length} flagged transactions for ${member.name}`,
        description: notes,
        metadata: {
          escalatedTransactionIds: transactionIds,
          escalatedBy: session.user.id
        }
      }
    });

    return NextResponse.json({ success: true, ticket });
  } catch (error: any) {
    console.error("POST Admin Escalate Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

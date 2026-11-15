import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params;
  try {
    const session = await getServerSession(devAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "DEVELOPER") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    // Verify the ticket exists and belongs to this developer
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId }
    });

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    if (ticket.assigneeId !== session.user.id) {
      return NextResponse.json({ error: "Unauthorized: Ticket assigned to another developer" }, { status: 403 });
    }

    // Extract escalated transaction IDs from metadata
    const metadata = ticket.metadata ? (typeof ticket.metadata === 'string' ? JSON.parse(ticket.metadata) : ticket.metadata) : null;
    const escalatedTransactionIds = (metadata as any)?.escalatedTransactionIds;

    if (!escalatedTransactionIds || !Array.isArray(escalatedTransactionIds) || escalatedTransactionIds.length === 0) {
      return NextResponse.json({ transactions: [] });
    }

    // Fetch ONLY the escalated transactions
    const transactions = await prisma.transaction.findMany({
      where: {
        id: { in: escalatedTransactionIds }
      },
      orderBy: { timestamp: "desc" }
    });

    return NextResponse.json({ transactions });
  } catch (error: any) {
    console.error("GET Dev Escalated Transactions Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

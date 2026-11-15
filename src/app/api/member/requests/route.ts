import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deriveSeverity, deriveSlaDeadline } from "@/lib/ticket-routing";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tickets = await (prisma as any).ticket.findMany({
      where: { 
        memberId: session.user.id,
        source: "MEMBER_APP"
      },
      orderBy: { createdAt: "desc" }
    });

    return NextResponse.json(tickets);
  } catch (error: any) {
    console.error("GET Member Tickets Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { category, summary, description, escalatedTransactionIds } = await req.json();

    if (!summary || !description) {
      return NextResponse.json({ error: "Summary and Description are required" }, { status: 400 });
    }

    const severity = deriveSeverity(category);
    const slaBreachAt = deriveSlaDeadline(severity);

    const ticket = await (prisma as any).ticket.create({
      data: {
        memberId: session.user.id,
        source: "MEMBER_APP",
        category,
        severity,
        slaBreachAt,
        summary,
        description,
        metadata: escalatedTransactionIds && escalatedTransactionIds.length > 0 
          ? { escalatedTransactionIds } 
          : undefined,
      }
    });

    return NextResponse.json({ success: true, ticket });
  } catch (error: any) {
    console.error("POST Member Ticket Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

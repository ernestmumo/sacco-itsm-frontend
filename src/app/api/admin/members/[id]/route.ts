import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const member = await (prisma as any).user.findUnique({
      where: { id: id },
      include: {
        memberWallet: true,
        transactions: { orderBy: { timestamp: "desc" } },
        loanAccounts: { orderBy: { createdAt: "desc" } },
        memberTickets: { orderBy: { createdAt: "desc" } },
      }
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    return NextResponse.json(member);
  } catch (error: any) {
    console.error("GET Admin Member 360 Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

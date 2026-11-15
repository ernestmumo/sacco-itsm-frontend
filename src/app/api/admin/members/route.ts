import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const members = await (prisma as any).user.findMany({
      where: { role: "MEMBER" },
      include: {
        memberWallet: true,
        _count: {
          select: {
            transactions: true,
            memberTickets: true,
            loanAccounts: true,
          }
        }
      },
      orderBy: { name: "asc" }
    });

    return NextResponse.json(members);
  } catch (error: any) {
    console.error("GET Admin Members Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

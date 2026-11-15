import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const wallet = await (prisma as any).memberWallet.findUnique({
      where: { userId: session.user.id }
    });

    if (!wallet) return NextResponse.json({ error: "Wallet not found" }, { status: 404 });

    // Fetch the latest year's rates to use as the baseline for projection
    const latestHistory = await (prisma as any).dividendHistory.findFirst({
      orderBy: { financialYear: "desc" }
    });

    if (!latestHistory) {
        return NextResponse.json({ error: "No dividend rates declared yet" }, { status: 404 });
    }

    // Mathematical Engine: Calculate exact earnings based on member's live balances
    const projectedShareDividend = wallet.shareCapitalBalance * latestHistory.shareCapitalRate;
    const projectedDepositInterest = wallet.depositsBalance * latestHistory.depositInterestRate;
    const totalPayout = projectedShareDividend + projectedDepositInterest;

    return NextResponse.json({ 
      wallet,
      latestRates: latestHistory,
      projectedShareDividend,
      projectedDepositInterest,
      totalPayout,
      currentPreference: wallet.dividendPreference
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

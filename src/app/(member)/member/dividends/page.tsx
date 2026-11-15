export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import DividendDashboard from "@/components/DividendDashboard";

export default async function DividendsPage() {
  const session = await getServerSession(memberAuthOptions);
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;

  // 1. Fetch Wallet
  const wallet = await (prisma as any).memberWallet.findUnique({
    where: { userId }
  });

  if (!wallet) redirect("/member");

  // 2. Fetch History (ensure it exists)
  let history = await (prisma as any).dividendHistory.findMany({
    orderBy: { financialYear: "asc" }
  });

  if (history.length === 0) {
    await (prisma as any).dividendHistory.createMany({
      data: [
        { financialYear: 2023, shareCapitalRate: 0.10, depositInterestRate: 0.07 },
        { financialYear: 2024, shareCapitalRate: 0.12, depositInterestRate: 0.08 },
        { financialYear: 2025, shareCapitalRate: 0.115, depositInterestRate: 0.082 },
      ]
    });
    history = await (prisma as any).dividendHistory.findMany({
      orderBy: { financialYear: "asc" }
    });
  }

  const latestHistory = history[history.length - 1];

  const projectedShareDividend = wallet.shareCapitalBalance * latestHistory.shareCapitalRate;
  const projectedDepositInterest = wallet.depositsBalance * latestHistory.depositInterestRate;
  const totalPayout = projectedShareDividend + projectedDepositInterest;

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            Member Equity
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight flex items-center justify-center gap-3">
            Dividend & Reinvestment Engine
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Track SACCO financial performance and manage your annual payout allocations.
          </p>
        </div>

        <DividendDashboard 
          history={history}
          wallet={wallet}
          latestRates={latestHistory}
          projectedShareDividend={projectedShareDividend}
          projectedDepositInterest={projectedDepositInterest}
          totalPayout={totalPayout}
          initialPreference={wallet.dividendPreference}
        />
      </div>
    </>
  );
}

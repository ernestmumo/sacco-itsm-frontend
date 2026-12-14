export const dynamic = "force-dynamic";

import DividendDashboard from "@/components/DividendDashboard";
import { ensureMemberOnChainWallet } from "@/lib/member-wallet";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";

export default async function DividendsPage() {
  const tenant = await requireTenantPageSession("MEMBER");
  const wallet = await ensureMemberOnChainWallet(tenant.userId);

  const history = await prisma.dividendHistory.findMany({
    where: { saccoId: tenant.saccoId },
    orderBy: { financialYear: "asc" },
  });

  const latestHistory =
    history.length > 0 ? history[history.length - 1] : null;

  const projectedShareDividend = latestHistory
    ? wallet.shareCapitalBalance * latestHistory.shareCapitalRate
    : 0;
  const projectedDepositInterest = latestHistory
    ? wallet.depositsBalance * latestHistory.depositInterestRate
    : 0;
  const totalPayout = projectedShareDividend + projectedDepositInterest;

  return (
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
          Track {tenant.saccoName} financial performance and manage your annual
          payout allocations.
        </p>
      </div>

      {latestHistory ? (
        <DividendDashboard
          history={history}
          wallet={wallet}
          latestRates={latestHistory}
          projectedShareDividend={projectedShareDividend}
          projectedDepositInterest={projectedDepositInterest}
          totalPayout={totalPayout}
          initialPreference={wallet.dividendPreference}
        />
      ) : (
        <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-8 text-center shadow-xl">
          <h2 className="text-xl font-bold text-white mb-2">
            No Dividend Rates Declared Yet
          </h2>
          <p className="text-slate-400 text-sm max-w-lg mx-auto">
            {tenant.saccoName} has not published historical dividend or deposit
            interest rates yet. Check back after the next annual general
            meeting.
          </p>
        </div>
      )}
    </div>
  );
}

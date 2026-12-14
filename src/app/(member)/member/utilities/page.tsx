export const dynamic = "force-dynamic";

import { ensureMemberOnChainWallet } from "@/lib/member-wallet";
import { requireTenantPageSession } from "@/lib/tenant";
import UtilityEngine from "@/components/UtilityEngine";

export default async function UtilitiesPage() {
  const tenant = await requireTenantPageSession("MEMBER");

  // 1. Ensure the member has an active custodial Stellar wallet
  const wallet = await ensureMemberOnChainWallet(tenant.userId);

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
            {tenant.saccoName} • FOSA Liquidity Account
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight">
            Utilities &amp; Payments
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Spend directly from your withdrawable {tenant.saccoName} balance. Pay bills, buy airtime, or send money instantly.
          </p>
        </div>

        {/* The Interactive Client Component Engine */}
        <UtilityEngine 
          withdrawableBalance={wallet.withdrawableBalance} 
          userPhone={tenant.phoneNumber || ""}
        />
      </div>
    </>
  );
}

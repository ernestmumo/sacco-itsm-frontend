export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import UtilityEngine from "@/components/UtilityEngine";

export default async function UtilitiesPage() {
  const session = await getServerSession(memberAuthOptions);
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;

  // 1. Fetch Wallet to get the FOSA Withdrawable Balance
  const wallet = await (prisma as any).memberWallet.findUnique({
    where: { userId }
  });

  if (!wallet) redirect("/member");

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
            FOSA Liquidity Account
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight">
            Utilities & Payments
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Spend directly from your withdrawable SACCO balance. Pay bills, buy airtime, or send money instantly.
          </p>
        </div>

        {/* The Interactive Client Component Engine */}
        <UtilityEngine 
          withdrawableBalance={wallet.withdrawableBalance} 
          userPhone={(session.user as any)?.phoneNumber || ""}
        />
      </div>
    </>
  );
}

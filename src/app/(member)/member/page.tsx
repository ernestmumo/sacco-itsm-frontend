export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import QuickTransactionHub from "@/components/QuickTransactionHub";
import DataPrivacyHub from "@/components/DataPrivacyHub";

export default async function MemberDashboardPage() {
  const session = await getServerSession(memberAuthOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  const userId = session.user.id;

  // Temporarily bypass strictly typed TS until the user runs 'npx prisma generate'
  // Fetch the wallet to get Deposits & Share Capital
  let wallet = await (prisma as any).memberWallet.findUnique({
    where: { userId }
  });

  // Automatically seed the wallet for existing legacy users who log into this new portal
  if (!wallet) {
    wallet = await (prisma as any).memberWallet.create({
      data: {
        userId,
        depositsBalance: 15000.0, // Initial dummy balance
        shareCapitalBalance: 2000.0,
      }
    });
  }

  // Fetch all active loans to aggregate the outstanding balance
  const loans = await (prisma as any).loanAccount.findMany({
    where: { userId, status: "ACTIVE" }
  });

  // Using a standard reducer to sum up financial data
  const totalLoanBalance = loans.reduce((sum: number, loan: any) => sum + loan.outstandingBalance, 0);

  // Rule: Borrowing Power = (Deposits * 3) - Active Loans
  const maxBorrowingPower = (wallet.depositsBalance * 3) - totalLoanBalance;
  // Floor it to zero so the member doesn't see negative borrowing power
  const borrowingPower = maxBorrowingPower > 0 ? maxBorrowingPower : 0;

  // Helper utility for currency formatting
  const formatKsh = (num: number) => `Ksh ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <>
      <div className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Executive Summary
          </h1>
          <p className="text-slate-400 mt-1">
            Your comprehensive financial overview and real-time borrowing limits.
          </p>
        </div>
      </div>

      {/* Intrinsic, fluid grid layout exactly matching the Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5 mb-6">

        {/* Card 1: FOSA Liquidity (Withdrawable Balance) */}
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-fuchsia-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
          <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
            <span>FOSA Liquidity</span>
            <svg className="w-4 h-4 text-fuchsia-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2z" />
            </svg>
          </div>
          <div className="text-fuchsia-300 font-bold text-lg tracking-tight mt-2">
            {formatKsh(wallet.withdrawableBalance)}
          </div>
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mt-1">
            <span className="w-2 h-2 rounded-full bg-fuchsia-500 animate-pulse" />
            <span>Spendable Balance</span>
          </div>
        </div>

        {/* Card 2: Deposits Balance */}
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
          <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
            <span>Savings Deposits</span>
            <svg className="w-4 h-4 text-emerald-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="text-emerald-300 font-bold text-lg tracking-tight mt-2">
            {formatKsh(wallet.depositsBalance)}
          </div>
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mt-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Collateral base</span>
          </div>
        </div>

        {/* Card 2: Share Capital */}
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-blue-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
          <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
            <span>Share Capital</span>
            <svg className="w-4 h-4 text-blue-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <div className="text-blue-300 font-bold text-lg tracking-tight mt-2">
            {formatKsh(wallet.shareCapitalBalance)}
          </div>
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mt-1">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            <span>Equity Minimum</span>
          </div>
        </div>

        {/* Card 3: Active Loans */}
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-amber-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
          <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
            <span>Active Loans</span>
            <svg className="w-4 h-4 text-amber-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <div className="text-amber-300 font-bold text-lg tracking-tight mt-2">
            {formatKsh(totalLoanBalance)}
          </div>
          <div className="flex items-center gap-1.5 text-amber-400 text-xs font-medium mt-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>{loans.length} Active {loans.length === 1 ? 'Account' : 'Accounts'}</span>
          </div>
        </div>

        {/* Card 4: Borrowing Power */}
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-indigo-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
          <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
            <span>Borrowing Power</span>
            <svg className="w-4 h-4 text-indigo-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <div className="text-indigo-300 font-bold text-lg tracking-tight mt-2">
            {formatKsh(borrowingPower)}
          </div>
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mt-1">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            <span>Based on 3x Multiplier</span>
          </div>
        </div>

      </div>

      {/* Quick Transaction Hub (Chunk 2) */}
      <div className="mb-6">
        <QuickTransactionHub borrowingPower={borrowingPower} depositsBalance={wallet.depositsBalance} withdrawableBalance={wallet.withdrawableBalance} />
      </div>


      {/* Member Privacy & Data Self-Service (Chunk 5) */}
      <div className="w-full">
        <DataPrivacyHub />
      </div>
    </>
  );
}

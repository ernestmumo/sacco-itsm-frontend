export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import LoanEngine from "@/components/LoanEngine";

export default async function LoansPage() {
  const session = await getServerSession(memberAuthOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  const userId = session.user.id;

  // 1. Fetch the wallet to get Deposits
  let wallet = await (prisma as any).memberWallet.findUnique({
    where: { userId }
  });

  if (!wallet) {
    wallet = await (prisma as any).memberWallet.create({
      data: {
        userId,
        depositsBalance: 15000.0, // Initial dummy balance
        shareCapitalBalance: 2000.0,
      }
    });
  }

  // 2. Fetch all active loans to aggregate the outstanding balance
  const loans = await (prisma as any).loanAccount.findMany({
    where: { userId, status: "ACTIVE" }
  });

  const totalLoanBalance = loans.reduce((sum: number, loan: any) => sum + loan.outstandingBalance, 0);
  
  // Rule: Borrowing Power = (Deposits * 3) - Active Loans
  const maxBorrowingPower = (wallet.depositsBalance * 3) - totalLoanBalance;
  const borrowingPower = maxBorrowingPower > 0 ? maxBorrowingPower : 0;

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
            Member Portal
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight flex items-center justify-center gap-3">
            Loan Management Engine
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Apply for new loans and manage your guarantor commitments seamlessly.
          </p>
        </div>

        {/* The Component itself */}
        <div className="w-full">
          <LoanEngine borrowingPower={borrowingPower} />
        </div>
      </div>
    </>
  );
}

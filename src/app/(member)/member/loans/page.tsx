export const dynamic = "force-dynamic";

import { LoanStatus } from "@prisma/client";
import { ensureMemberOnChainWallet } from "@/lib/member-wallet";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import LoanEngine from "@/components/LoanEngine";

export default async function LoansPage() {
  const tenant = await requireTenantPageSession("MEMBER");

  // 1. Ensure the member has an active custodial Stellar wallet
  const wallet = await ensureMemberOnChainWallet(tenant.userId);

  // 2. Fetch all active loans to aggregate the outstanding balance
  const loans = await prisma.loanAccount.findMany({
    where: { userId: tenant.userId, status: LoanStatus.ACTIVE },
  });

  const totalLoanBalance = loans.reduce(
    (sum, loan) => sum + loan.outstandingBalance,
    0
  );

  // Rule: Borrowing Power = (Deposits * 3) - Active Loans
  const maxBorrowingPower = wallet.depositsBalance * 3 - totalLoanBalance;
  const borrowingPower = maxBorrowingPower > 0 ? maxBorrowingPower : 0;

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
            {tenant.saccoName}
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight flex items-center justify-center gap-3">
            Loan Management Engine
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Apply for new {tenant.saccoName} loans and manage your guarantor commitments seamlessly.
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

export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import TransactionLedger from "@/components/TransactionLedger";
import { SimulateFailureButton } from "@/components/SimulateFailureButton";

export default async function TransactionsPage() {
  const session = await getServerSession(memberAuthOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            Member Portal
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight flex items-center justify-center gap-3">
            Financial Ledger
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            View your complete history of deposits, withdrawals, and loan interactions.
          </p>
          <SimulateFailureButton />
        </div>

        {/* Transaction Ledger */}
        <div className="w-full">
          <TransactionLedger userId={session.user.id} />
        </div>
      </div>
    </>
  );
}

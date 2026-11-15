import { prisma } from "@/lib/prisma";
import { ReportTransactionButton } from "./ReportTransactionButton";

export default async function TransactionLedger({ userId }: { userId: string }) {
  // Fetch the last 15 transactions for this user to ensure we see the new utility tests
  const transactions = await (prisma as any).transaction.findMany({
    where: { userId },
    orderBy: { timestamp: 'desc' },
    take: 15,
  });

  const getTypeStyles = (type: string) => {
    switch (type) {
      case "DEPOSIT": return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      case "WITHDRAWAL": return "bg-amber-500/10 text-amber-400 border-amber-500/20";
      case "LOAN_REPAYMENT": return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      case "UTILITY_PAYMENT": return "bg-orange-500/10 text-orange-400 border-orange-500/20";
      case "AIRTIME_PURCHASE": return "bg-teal-500/10 text-teal-400 border-teal-500/20";
      case "P2P_TRANSFER_IN": return "bg-indigo-500/10 text-indigo-400 border-indigo-500/20";
      case "P2P_TRANSFER_OUT": return "bg-rose-500/10 text-rose-400 border-rose-500/20";
      default: return "bg-slate-500/10 text-slate-400 border-slate-500/20";
    }
  };

  const getReceiptInfo = (tx: any) => {
    if (tx.mpesaReceiptNumber) return tx.mpesaReceiptNumber;
    if (!tx.metadata) return "—";
    if (tx.metadata.generatedToken) return `Token: ${tx.metadata.generatedToken}`;
    if (tx.metadata.phoneNumber) return `Phone: ${tx.metadata.phoneNumber}`;
    if (tx.metadata.recipientId) return `To: ${tx.metadata.recipientId.substring(0,8).toUpperCase()}`;
    if (tx.metadata.senderId) return `From: ${tx.metadata.senderId.substring(0,8).toUpperCase()}`;
    return "—";
  };

  return (
    <div className="w-full bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl overflow-hidden shadow-xl">
      <div className="p-6 border-b border-slate-700/50 flex justify-between items-center">
        <div>
          <h3 className="text-white font-semibold text-lg tracking-wide">Live Transaction Ledger</h3>
          <p className="text-slate-400 text-xs mt-1">Your recent deposits, utility payments, and P2P transfers.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-semibold text-emerald-400 uppercase tracking-widest">Real-Time Sync</span>
        </div>
      </div>

      <div className="p-0 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-800/30 text-slate-400 text-xs uppercase tracking-wider">
              <th className="py-4 px-6 font-semibold">Date & Time</th>
              <th className="py-4 px-6 font-semibold">Type</th>
              <th className="py-4 px-6 font-semibold">Amount (Ksh)</th>
              <th className="py-4 px-6 font-semibold">Status</th>
              <th className="py-4 px-6 font-semibold text-right">Context / Receipt No.</th>
              <th className="py-4 px-6 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/50">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                  No transactions found.
                </td>
              </tr>
            ) : (
              transactions.map((tx: any) => (
                <tr key={tx.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-4 px-6 text-sm text-slate-300">
                    {new Date(tx.timestamp).toLocaleString(undefined, {
                      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    })}
                  </td>
                  <td className="py-4 px-6">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${getTypeStyles(tx.type)}`}>
                      {tx.type.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-sm font-semibold text-white">
                    {tx.type.includes("OUT") || tx.type === "WITHDRAWAL" || tx.type === "UTILITY_PAYMENT" || tx.type === "AIRTIME_PURCHASE" ? "-" : "+"}
                    {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-4 px-6">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      tx.status === "COMPLETED" ? "text-emerald-400" :
                      tx.status === "FAILED" ? "text-red-400" :
                      "text-slate-400 animate-pulse"
                    }`}>
                      {tx.status === "PENDING" && (
                        <svg className="animate-spin -ml-1 mr-2 h-3 w-3 text-slate-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                      )}
                      {tx.status}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-xs text-slate-400 text-right font-mono tracking-wide">
                    {getReceiptInfo(tx)}
                  </td>
                  <td className="py-4 px-6 text-right">
                    {tx.status === "FAILED" && (
                      <ReportTransactionButton txId={tx.id} txType={tx.type} txAmount={tx.amount} />
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

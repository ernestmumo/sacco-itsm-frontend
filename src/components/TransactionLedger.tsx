import { TransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getStellarTxUrl, shortenHash } from "@/lib/utils";
import { ReportTransactionButton } from "./ReportTransactionButton";

const DEBIT_TYPES = new Set<TransactionType>([
  TransactionType.WITHDRAWAL,
  TransactionType.UTILITY_PAYMENT,
  TransactionType.AIRTIME_PURCHASE,
  TransactionType.P2P_TRANSFER_OUT,
  TransactionType.SHARE_PURCHASE,
  TransactionType.LOAN_REPAYMENT,
]);

function parseMetadata(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function getTypeStyles(type: TransactionType): string {
  switch (type) {
    case TransactionType.DEPOSIT:
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    case TransactionType.WITHDRAWAL:
      return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    case TransactionType.LOAN_REPAYMENT:
      return "bg-blue-500/10 text-blue-400 border-blue-500/20";
    case TransactionType.LOAN_DISBURSEMENT:
      return "bg-cyan-500/10 text-cyan-300 border-cyan-500/20";
    case TransactionType.UTILITY_PAYMENT:
      return "bg-orange-500/10 text-orange-400 border-orange-500/20";
    case TransactionType.AIRTIME_PURCHASE:
      return "bg-teal-500/10 text-teal-400 border-teal-500/20";
    case TransactionType.P2P_TRANSFER_IN:
      return "bg-indigo-500/10 text-indigo-400 border-indigo-500/20";
    case TransactionType.P2P_TRANSFER_OUT:
      return "bg-rose-500/10 text-rose-400 border-rose-500/20";
    case TransactionType.INTERNAL_TRANSFER:
      return "bg-purple-500/10 text-purple-300 border-purple-500/20";
    case TransactionType.SHARE_PURCHASE:
      return "bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-500/20";
    case TransactionType.REFUND:
      return "bg-emerald-500/15 text-emerald-300 border-emerald-400/30";
    default:
      return "bg-slate-500/10 text-slate-400 border-slate-500/20";
  }
}

function getAmountPrefix(type: TransactionType): string {
  if (type === TransactionType.INTERNAL_TRANSFER) return "⇄ ";
  if (DEBIT_TYPES.has(type)) return "-";
  return "+";
}

function getFailureDiagnostic(meta: Record<string, unknown> | null): string | null {
  if (!meta) return null;
  const txCode =
    typeof meta.txResultCode === "string" && meta.txResultCode.trim()
      ? meta.txResultCode.trim()
      : null;
  const opCodes = Array.isArray(meta.opResultCodes)
    ? meta.opResultCodes.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
    : [];

  if (txCode && opCodes.length > 0) {
    return `${txCode} • ${opCodes[0]}`;
  }
  if (opCodes.length > 0) return opCodes[0];
  if (txCode) return txCode;
  if (typeof meta.failureReason === "string" && meta.failureReason.trim()) {
    return meta.failureReason.trim().slice(0, 48);
  }
  return null;
}

function getSecondaryContext(
  meta: Record<string, unknown> | null,
  stellarMemo: string | null,
  mpesaReceiptNumber: string | null
): string | null {
  if (meta) {
    if (typeof meta.generatedToken === "string" && meta.generatedToken) {
      return `Token: ${meta.generatedToken}`;
    }
    if (typeof meta.phoneNumber === "string" && meta.phoneNumber) {
      return `Phone: ${meta.phoneNumber}`;
    }
    if (typeof meta.bucket === "string" && meta.bucket) {
      return `Bucket: ${meta.bucket}`;
    }
    if (typeof meta.recipientId === "string" && meta.recipientId) {
      return `To: ${meta.recipientId.substring(0, 8).toUpperCase()}`;
    }
    if (typeof meta.senderId === "string" && meta.senderId) {
      return `From: ${meta.senderId.substring(0, 8).toUpperCase()}`;
    }
  }
  if (stellarMemo) return stellarMemo;
  if (mpesaReceiptNumber) return mpesaReceiptNumber;
  return null;
}

export default async function TransactionLedger({
  userId,
  saccoId,
}: {
  userId: string;
  saccoId: string;
}) {
  const transactions = await prisma.transaction.findMany({
    where: { userId, saccoId },
    orderBy: { timestamp: "desc" },
    take: 25,
  });

  return (
    <div className="w-full bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl overflow-hidden shadow-xl">
      <div className="p-6 border-b border-slate-700/50 flex justify-between items-center">
        <div>
          <h3 className="text-white font-semibold text-lg tracking-wide">
            Live Transaction Ledger
          </h3>
          <p className="text-slate-400 text-xs mt-1">
            Your recent Stellar-verified deposits, share purchases, utilities, and P2P transfers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-semibold text-emerald-400 uppercase tracking-widest">
            Stellar Sync
          </span>
        </div>
      </div>

      <div className="p-0 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-800/30 text-slate-400 text-xs uppercase tracking-wider">
              <th className="py-4 px-6 font-semibold">Date &amp; Time</th>
              <th className="py-4 px-6 font-semibold">Type</th>
              <th className="py-4 px-6 font-semibold">Amount (Ksh)</th>
              <th className="py-4 px-6 font-semibold">Status</th>
              <th className="py-4 px-6 font-semibold text-right">
                Proof / Reference
              </th>
              <th className="py-4 px-6 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/50">
            {transactions.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-8 text-center text-slate-500 text-sm"
                >
                  No transactions found.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => {
                const meta = parseMetadata(tx.metadata);
                const failureDiagnostic =
                  tx.status === "FAILED" ? getFailureDiagnostic(meta) : null;
                const secondaryContext = getSecondaryContext(
                  meta,
                  tx.stellarMemo,
                  tx.mpesaReceiptNumber
                );

                return (
                  <tr
                    key={tx.id}
                    className="hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-4 px-6 text-sm text-slate-300 whitespace-nowrap">
                      {new Date(tx.timestamp).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-4 px-6">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${getTypeStyles(tx.type)}`}
                      >
                        {tx.type.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-sm font-semibold text-white whitespace-nowrap">
                      {getAmountPrefix(tx.type)}
                      {tx.amount.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-4 px-6">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          tx.status === "COMPLETED"
                            ? "text-emerald-400"
                            : tx.status === "FAILED"
                              ? "text-red-400"
                              : "text-slate-400 animate-pulse"
                        }`}
                      >
                        {tx.status === "PENDING" && (
                          <svg
                            className="animate-spin -ml-1 mr-2 h-3 w-3 text-slate-400"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            ></circle>
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                          </svg>
                        )}
                        {tx.status}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-xs text-right font-mono tracking-wide">
                      <div className="flex flex-col items-end gap-1">
                        {tx.stellarTxHash && (
                          <a
                            href={getStellarTxUrl(tx.stellarTxHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Inspect ${tx.stellarTxHash} on Stellar.Expert`}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 hover:bg-indigo-500/25 hover:text-white transition-colors text-[11px] font-semibold"
                          >
                            <span>⛓ {shortenHash(tx.stellarTxHash)} ↗</span>
                          </a>
                        )}
                        {failureDiagnostic && (
                          <span
                            title={failureDiagnostic}
                            className="inline-flex items-center px-2 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-[10px] font-semibold max-w-[220px] truncate"
                          >
                            {failureDiagnostic}
                          </span>
                        )}
                        {secondaryContext ? (
                          <span className="text-[11px] text-slate-400 truncate max-w-[220px]">
                            {secondaryContext}
                          </span>
                        ) : (
                          !tx.stellarTxHash &&
                          !failureDiagnostic && (
                            <span className="text-slate-500">—</span>
                          )
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-6 text-right">
                      {tx.status === "FAILED" && (
                        <ReportTransactionButton
                          txId={tx.id}
                          txType={tx.type}
                          txAmount={tx.amount}
                          stellarTxHash={tx.stellarTxHash}
                          failureReason={failureDiagnostic}
                        />
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

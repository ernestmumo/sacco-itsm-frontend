"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

interface Props {
  txId: string;
  txType: string;
  txAmount: number;
  stellarTxHash?: string | null;
  failureReason?: string | null;
}

export function ReportTransactionButton({
  txId,
  txType,
  txAmount,
  stellarTxHash,
  failureReason,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReported, setIsReported] = useState(false);
  const router = useRouter();

  const formattedType = txType.replace(/_/g, " ");
  const formattedAmount = txAmount.toLocaleString(undefined, { minimumFractionDigits: 2 });

  const initialDescriptionLines = [
    `Transaction ID: ${txId} failed.`,
    ...(stellarTxHash?.trim() ? [`Stellar Tx Hash: ${stellarTxHash.trim()}`] : []),
    ...(failureReason?.trim() ? [`Horizon Diagnostic: ${failureReason.trim()}`] : []),
    "",
    "Please investigate this issue.",
  ];

  const [summary, setSummary] = useState(`Failed ${formattedType} of KSh ${formattedAmount}`);
  const [description, setDescription] = useState(initialDescriptionLines.join("\n"));
  const [category, setCategory] = useState(
    txType === "LOAN_DISBURSEMENT" ? "LOAN_DELAY" : "STELLAR_SETTLEMENT_FAILURE"
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const toastId = toast.loading("Submitting issue report...");

    try {
      const res = await fetch("/api/member/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          summary,
          description,
          escalatedTransactionIds: [txId], // The critical bridge!
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (res.ok) {
        toast.success("Issue reported to the IT Service Desk.", { id: toastId });
        setIsReported(true);
        setIsOpen(false);
        router.refresh();
      } else {
        toast.error(data.error || "Failed to submit report. Please try again.", {
          id: toastId,
        });
      }
    } catch (error: unknown) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "An error occurred while submitting your report.",
        { id: toastId }
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isReported) {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-slate-800 text-slate-400 border border-slate-700">
        ✓ Reported
      </span>
    );
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center px-2.5 py-1 rounded-md text-[10px] uppercase font-bold tracking-wider bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-colors"
      >
        ⚠ Report Issue
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-600 rounded-3xl w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/80">
              <div>
                <h3 className="text-xl font-bold text-white">Report Transaction</h3>
                <p className="text-xs text-slate-400 mt-1">Submit this failed transaction to the IT Service Desk.</p>
              </div>
              <button
                onClick={() => !isSubmitting && setIsOpen(false)}
                className="text-slate-400 hover:text-white bg-slate-700/50 hover:bg-slate-700 rounded-full p-2 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Issue Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={isSubmitting}
                  className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-xl focus:ring-blue-500 focus:border-blue-500 block w-full p-3 disabled:opacity-50"
                >
                  <option value="STELLAR_SETTLEMENT_FAILURE">Settlement / Financial Failure</option>
                  <option value="TRANSACTION_DISPUTE">Transaction Dispute</option>
                  <option value="LOAN_DELAY">Loan Issue / Delay</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Summary</label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  required
                  disabled={isSubmitting}
                  className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-xl focus:ring-blue-500 focus:border-blue-500 block w-full p-3 placeholder-slate-600 disabled:opacity-50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Description & Evidence</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  rows={4}
                  disabled={isSubmitting}
                  className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-xl focus:ring-blue-500 focus:border-blue-500 block w-full p-3 placeholder-slate-600 disabled:opacity-50 resize-none font-mono text-xs"
                />
                <p className="text-[10px] text-emerald-400 font-mono mt-1">✓ Transaction metadata will be automatically attached.</p>
              </div>

              <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-slate-700/50">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 px-6 rounded-xl transition-all shadow-lg shadow-blue-900/20 disabled:opacity-50 flex items-center justify-center min-w-[120px]"
                >
                  {isSubmitting ? (
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  ) : (
                    "Submit Report"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

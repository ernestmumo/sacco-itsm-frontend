"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";
import { shortenHash } from "@/lib/utils";

type ActionModalType =
  | "DEPOSIT"
  | "WITHDRAW"
  | "REPAY"
  | "TRANSFER"
  | "BUY_SHARES";

export default function QuickTransactionHub({
  borrowingPower,
  depositsBalance,
  withdrawableBalance,
}: {
  borrowingPower: number;
  depositsBalance: number;
  withdrawableBalance?: number;
}) {
  const router = useRouter();
  const [activeModal, setActiveModal] = useState<ActionModalType | null>(null);
  const [depositBucket, setDepositBucket] = useState<"FOSA" | "BOSA">("FOSA");
  const [amount, setAmount] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  const actions: {
    id: ActionModalType;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    color: string;
  }[] = [
    {
      id: "DEPOSIT",
      title: "Instant Deposit",
      subtitle: "Top up FOSA or BOSA Savings",
      icon: (
        <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
        </svg>
      ),
      color: "border-emerald-500/50 hover:border-emerald-400/80 bg-emerald-500/10",
    },
    {
      id: "WITHDRAW",
      title: "Instant Withdrawal",
      subtitle: "Cash out from FOSA liquidity",
      icon: (
        <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4m8-8l-8 8 8 8" />
        </svg>
      ),
      color: "border-amber-500/50 hover:border-amber-400/80 bg-amber-500/10",
    },
    {
      id: "REPAY",
      title: "Repay Loan",
      subtitle: "Clear active loan from FOSA",
      icon: (
        <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: "border-blue-500/50 hover:border-blue-400/80 bg-blue-500/10",
    },
    {
      id: "TRANSFER",
      title: "BOSA to FOSA",
      subtitle: "Move savings to spendable liquidity",
      icon: (
        <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
        </svg>
      ),
      color: "border-purple-500/50 hover:border-purple-400/80 bg-purple-500/10",
    },
    {
      id: "BUY_SHARES",
      title: "Buy Share Capital",
      subtitle: "Increase ownership equity via FOSA",
      icon: (
        <svg className="w-5 h-5 text-fuchsia-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
      color: "border-fuchsia-500/50 hover:border-fuchsia-400/80 bg-fuchsia-500/10",
    },
  ];

  const closeModal = () => {
    setActiveModal(null);
    setAmount("");
    setDepositBucket("FOSA");
  };

  const getLoadingLabel = (modal: ActionModalType) => {
    switch (modal) {
      case "DEPOSIT":
        return `Settling ${depositBucket} deposit on Stellar...`;
      case "WITHDRAW":
        return "Settling withdrawal on Stellar...";
      case "REPAY":
        return "Settling loan repayment on Stellar...";
      case "TRANSFER":
        return "Settling BOSA → FOSA transfer on Stellar...";
      case "BUY_SHARES":
        return "Purchasing share capital on Stellar...";
    }
  };

  const getSubmitButtonLabel = (modal: ActionModalType) => {
    switch (modal) {
      case "DEPOSIT":
        return `Confirm ${depositBucket} Deposit`;
      case "WITHDRAW":
        return "Confirm Withdrawal";
      case "REPAY":
        return "Confirm Repayment";
      case "TRANSFER":
        return "Confirm Transfer";
      case "BUY_SHARES":
        return "Purchase Shares";
    }
  };

  const handleTransaction = async () => {
    if (!activeModal) return;

    const numericAmount = Number(amount);
    if (!amount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      toast.error("Please enter a valid amount.");
      return;
    }

    // Client-side balance gates
    if (
      (activeModal === "WITHDRAW" ||
        activeModal === "BUY_SHARES" ||
        activeModal === "REPAY") &&
      withdrawableBalance !== undefined &&
      numericAmount > withdrawableBalance
    ) {
      toast.error(
        "Insufficient FOSA withdrawable balance. Deposit to FOSA or transfer from BOSA first."
      );
      return;
    }

    if (activeModal === "TRANSFER" && numericAmount > depositsBalance) {
      toast.error("Insufficient BOSA savings balance for this transfer.");
      return;
    }

    setIsProcessing(true);
    const loadingToast = toast.loading(getLoadingLabel(activeModal));

    try {
      const payload =
        activeModal === "DEPOSIT"
          ? { amount: numericAmount, destinationBucket: depositBucket }
          : { amount: numericAmount };

      const res = await fetch(`/api/transactions/${activeModal.toLowerCase()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        stellarTxHash?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Transaction failed");
      }

      const fallbackSuccess =
        activeModal === "DEPOSIT"
          ? `Deposit to ${depositBucket} settled instantly!`
          : activeModal === "WITHDRAW"
            ? "Withdrawal settled instantly!"
            : activeModal === "REPAY"
              ? "Loan repayment settled!"
              : activeModal === "TRANSFER"
                ? "Transfer complete. FOSA updated."
                : "Share Capital increased successfully!";

      const refSuffix =
        typeof data.stellarTxHash === "string" && data.stellarTxHash
          ? ` • Ref: ${shortenHash(data.stellarTxHash)}`
          : "";

      toast.success(`${data.message || fallbackSuccess}${refSuffix}`, {
        id: loadingToast,
        duration: 5000,
      });

      closeModal();
      router.refresh();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Transaction failed to settle. Support notified.";
      toast.error(message, { id: loadingToast });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-white font-bold text-base tracking-tight">
            Quick Transaction Hub
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Instant 24/7 settlements powered by Stellar
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {actions.map((action) => (
          <button
            key={action.id}
            onClick={() => {
              setDepositBucket("FOSA");
              setActiveModal(action.id);
            }}
            className={`flex items-center gap-4 p-4 rounded-2xl border bg-slate-800/40 backdrop-blur-sm transition-all shadow-sm hover:shadow-lg ${action.color} group`}
          >
            <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-slate-900/50 flex items-center justify-center border border-slate-700">
              {action.icon}
            </div>
            <div className="text-left flex-1">
              <h4 className="text-sm font-semibold text-white group-hover:text-blue-300 transition-colors">
                {action.title}
              </h4>
              <p className="text-[11px] text-slate-400 font-medium tracking-wide mt-0.5 uppercase">
                {action.subtitle}
              </p>
            </div>
            <svg className="w-4 h-4 text-slate-500 group-hover:text-white transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ))}
      </div>

      {/* Transaction Modal */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-600 rounded-3xl p-6 w-full max-w-sm shadow-2xl relative">
            <button
              onClick={closeModal}
              disabled={isProcessing}
              className="absolute top-4 right-4 text-slate-400 hover:text-white disabled:opacity-50"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <h3 className="text-lg font-bold text-white mb-1">
              {actions.find((a) => a.id === activeModal)?.title}
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              {activeModal === "WITHDRAW" ||
              activeModal === "BUY_SHARES" ||
              activeModal === "REPAY"
                ? `Available FOSA liquidity: Ksh ${withdrawableBalance?.toLocaleString() || "0.00"}`
                : activeModal === "TRANSFER"
                  ? `Available BOSA savings: Ksh ${depositsBalance.toLocaleString()}`
                  : "Choose your destination account and enter an amount."}
            </p>

            {/* FOSA / BOSA Destination Bucket Toggle for Deposits */}
            {activeModal === "DEPOSIT" && (
              <div className="mb-5 space-y-2">
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900/70 border border-slate-700/70 rounded-xl">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setDepositBucket("FOSA")}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      depositBucket === "FOSA"
                        ? "bg-fuchsia-600 text-white shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    FOSA Spendable
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setDepositBucket("BOSA")}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      depositBucket === "BOSA"
                        ? "bg-emerald-600 text-white shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    BOSA Savings
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed px-1">
                  {depositBucket === "FOSA"
                    ? `Instant spendable liquidity (Available: Ksh ${withdrawableBalance?.toLocaleString() || "0.00"})`
                    : `Non-withdrawable collateral savings (boosts 3x borrowing power — current limit: Ksh ${borrowingPower.toLocaleString()})`}
                </p>
              </div>
            )}

            <div className="relative mb-6">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-semibold">
                Ksh
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                disabled={isProcessing}
                className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 pl-14 pr-4 text-white font-bold placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all disabled:opacity-50"
                autoFocus
              />
            </div>

            <button
              onClick={handleTransaction}
              disabled={isProcessing || !amount}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-400 text-white font-bold py-3 px-4 rounded-xl transition-colors shadow-lg shadow-blue-900/20 flex justify-center items-center gap-2"
            >
              {isProcessing ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Settling...
                </>
              ) : (
                getSubmitButtonLabel(activeModal)
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

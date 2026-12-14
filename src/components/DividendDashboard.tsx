"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";

interface DividendHistoryItem {
  id: string;
  financialYear: number;
  shareCapitalRate: number;
  depositInterestRate: number;
  declaredAt?: Date | string;
}

interface MemberWalletSummary {
  shareCapitalBalance: number;
  depositsBalance: number;
  withdrawableBalance?: number;
}

interface DividendDashboardProps {
  history: DividendHistoryItem[];
  wallet: MemberWalletSummary;
  latestRates: DividendHistoryItem;
  projectedShareDividend: number;
  projectedDepositInterest: number;
  totalPayout: number;
  initialPreference: string;
}

export default function DividendDashboard({
  history,
  wallet,
  latestRates,
  projectedShareDividend,
  projectedDepositInterest,
  totalPayout,
  initialPreference,
}: DividendDashboardProps) {
  const [preference, setPreference] = useState(initialPreference);
  const [isUpdating, setIsUpdating] = useState(false);

  const isInstantWalletSelected =
    preference === "PAYOUT_STELLAR" || preference === "PAYOUT_MPESA";

  const handleUpdatePreference = async (newPref: string) => {
    if (isUpdating) return;

    const previousPreference = preference;
    setPreference(newPref);
    setIsUpdating(true);

    const toastId = toast.loading("Updating your automated payout routing...");

    try {
      const res = await fetch("/api/dividends/preference", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preference: newPref }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to update preference");
      }

      toast.success("Allocation routing updated successfully!", { id: toastId });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to update preference";
      toast.error(message, { id: toastId });
      setPreference(previousPreference);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      {/* Module 1: The Historical Tracker (Visual Dashboard) */}
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl">
        <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <svg
            className="w-5 h-5 text-indigo-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"
            ></path>
          </svg>
          Dividend Payout Tracker (Last 3 Years)
        </h3>

        <div className="space-y-6">
          {history.map((yr) => (
            <div key={yr.financialYear} className="space-y-2">
              <div className="flex justify-between items-center text-sm font-semibold">
                <span className="text-white">FY {yr.financialYear}</span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <div className="w-28 text-xs text-slate-400 font-medium text-right">
                    Shares ({(yr.shareCapitalRate * 100).toFixed(1)}%)
                  </div>
                  <div className="flex-1 bg-slate-800 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-indigo-500 h-full rounded-full transition-all duration-1000"
                      style={{ width: `${yr.shareCapitalRate * 100 * 5}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-28 text-xs text-slate-400 font-medium text-right">
                    Deposits ({(yr.depositInterestRate * 100).toFixed(1)}%)
                  </div>
                  <div className="flex-1 bg-slate-800 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full transition-all duration-1000"
                      style={{ width: `${yr.depositInterestRate * 100 * 5}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Module 2: The Personal Projection Engine */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <svg
              className="w-24 h-24 text-indigo-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z"></path>
            </svg>
          </div>
          <p className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-1">
            Projected Dividend
          </p>
          <p className="text-3xl font-extrabold text-indigo-400">
            Ksh {projectedShareDividend.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-medium">
            Current Shares (Ksh {wallet.shareCapitalBalance.toLocaleString()}) ×{" "}
            {(latestRates.shareCapitalRate * 100).toFixed(1)}%
          </p>
        </div>

        <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <svg
              className="w-24 h-24 text-emerald-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z"
                clipRule="evenodd"
              ></path>
            </svg>
          </div>
          <p className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-1">
            Projected Interest
          </p>
          <p className="text-3xl font-extrabold text-emerald-400">
            Ksh {projectedDepositInterest.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-medium">
            Main Savings (Ksh {wallet.depositsBalance.toLocaleString()}) ×{" "}
            {(latestRates.depositInterestRate * 100).toFixed(1)}%
          </p>
        </div>

        <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-600 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-center">
          <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
          <p className="text-sm font-bold text-slate-300 uppercase tracking-wide mb-1 relative z-10">
            Total Expected Payout
          </p>
          <p className="text-4xl font-black text-white relative z-10">
            Ksh {totalPayout.toLocaleString()}
          </p>
          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-bold uppercase tracking-wider w-max relative z-10">
            <span>FY {latestRates.financialYear} Forecast</span>
          </div>
        </div>
      </div>

      {/* Module 3: The Dividend Allocation Selector */}
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 md:p-8 shadow-xl">
        <div className="mb-8 text-center max-w-2xl mx-auto">
          <h2 className="text-2xl font-bold text-white mb-2">
            Automated Allocation Selector
          </h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            Decide exactly how your{" "}
            <strong className="text-white">
              Ksh {totalPayout.toLocaleString()}
            </strong>{" "}
            annual payout should be routed when the SACCO executes the
            end-of-year distribution.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-3 gap-6 transition-opacity ${
            isUpdating ? "opacity-75 pointer-events-none" : ""
          }`}
        >
          {/* Option A: Reinvest Shares */}
          <div
            onClick={() => handleUpdatePreference("REINVEST_SHARES")}
            className={`relative p-6 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
              preference === "REINVEST_SHARES"
                ? "bg-indigo-500/10 border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.2)]"
                : "bg-slate-800/40 border-slate-700/50 hover:bg-slate-800/80 hover:border-slate-600"
            }`}
          >
            {preference === "REINVEST_SHARES" && (
              <div className="absolute top-4 right-4">
                <div className="w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center">
                  <svg
                    className="w-3.5 h-3.5 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="3"
                      d="M5 13l4 4L19 7"
                    ></path>
                  </svg>
                </div>
              </div>
            )}
            <div
              className={`w-12 h-12 rounded-full mb-4 flex items-center justify-center transition-colors ${
                preference === "REINVEST_SHARES"
                  ? "bg-indigo-500/20 text-indigo-400"
                  : "bg-slate-700/50 text-slate-400"
              }`}
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                ></path>
              </svg>
            </div>
            <h4
              className={`text-lg font-bold mb-1 transition-colors ${
                preference === "REINVEST_SHARES"
                  ? "text-indigo-400"
                  : "text-white"
              }`}
            >
              Option A
            </h4>
            <h5 className="font-semibold text-slate-200 mb-3">
              Reinvest into Shares
            </h5>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Capitalize your dividends to increase your core SACCO ownership
              equity.
            </p>
            <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-3">
              <p className="text-xs font-semibold text-indigo-300">
                Financial Effect:
              </p>
              <p className="text-[11px] text-indigo-200/70 mt-1 leading-relaxed">
                Next year, your {(latestRates.shareCapitalRate * 100).toFixed(1)}%
                dividend will be calculated against a larger share base.
              </p>
            </div>
          </div>

          {/* Option B: Instant FOSA Wallet (Stellar) */}
          <div
            onClick={() => handleUpdatePreference("PAYOUT_STELLAR")}
            className={`relative p-6 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
              isInstantWalletSelected
                ? "bg-green-500/10 border-green-500 shadow-[0_0_20px_rgba(34,197,94,0.2)]"
                : "bg-slate-800/40 border-slate-700/50 hover:bg-slate-800/80 hover:border-slate-600"
            }`}
          >
            {isInstantWalletSelected && (
              <div className="absolute top-4 right-4">
                <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                  <svg
                    className="w-3.5 h-3.5 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="3"
                      d="M5 13l4 4L19 7"
                    ></path>
                  </svg>
                </div>
              </div>
            )}
            <div
              className={`w-12 h-12 rounded-full mb-4 flex items-center justify-center transition-colors ${
                isInstantWalletSelected
                  ? "bg-green-500/20 text-green-400"
                  : "bg-slate-700/50 text-slate-400"
              }`}
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2z"
                ></path>
              </svg>
            </div>
            <h4
              className={`text-lg font-bold mb-1 transition-colors ${
                isInstantWalletSelected ? "text-green-400" : "text-white"
              }`}
            >
              Option B
            </h4>
            <h5 className="font-semibold text-slate-200 mb-3">
              Instant FOSA Wallet (Stellar)
            </h5>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Payout directly to your custodial Stellar FOSA settlement wallet.
            </p>
            <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3">
              <p className="text-xs font-semibold text-green-300">
                Financial Effect:
              </p>
              <p className="text-[11px] text-green-200/70 mt-1 leading-relaxed">
                Immediate Ksh {totalPayout.toLocaleString()} spendable liquidity
                settled directly into your FOSA wallet on Stellar.
              </p>
            </div>
          </div>

          {/* Option C: Deposit Savings */}
          <div
            onClick={() => handleUpdatePreference("DEPOSIT_SAVINGS")}
            className={`relative p-6 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
              preference === "DEPOSIT_SAVINGS"
                ? "bg-emerald-500/10 border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                : "bg-slate-800/40 border-slate-700/50 hover:bg-slate-800/80 hover:border-slate-600"
            }`}
          >
            {preference === "DEPOSIT_SAVINGS" && (
              <div className="absolute top-4 right-4">
                <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center">
                  <svg
                    className="w-3.5 h-3.5 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="3"
                      d="M5 13l4 4L19 7"
                    ></path>
                  </svg>
                </div>
              </div>
            )}
            <div
              className={`w-12 h-12 rounded-full mb-4 flex items-center justify-center transition-colors ${
                preference === "DEPOSIT_SAVINGS"
                  ? "bg-emerald-500/20 text-emerald-400"
                  : "bg-slate-700/50 text-slate-400"
              }`}
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                ></path>
              </svg>
            </div>
            <h4
              className={`text-lg font-bold mb-1 transition-colors ${
                preference === "DEPOSIT_SAVINGS"
                  ? "text-emerald-400"
                  : "text-white"
              }`}
            >
              Option C
            </h4>
            <h5 className="font-semibold text-slate-200 mb-3">Main Savings</h5>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Move funds into your Non-Withdrawable Savings balance.
            </p>
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
              <p className="text-xs font-semibold text-emerald-300">
                Financial Effect:
              </p>
              <p className="text-[11px] text-emerald-200/70 mt-1 leading-relaxed">
                Triggers the 3x Multiplier Rule. Instantly boosts your loan
                borrowing power by +Ksh {(totalPayout * 3).toLocaleString()}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

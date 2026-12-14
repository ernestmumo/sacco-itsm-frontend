"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { shortenHash } from "@/lib/utils";

interface GuarantorRequestItem {
  id: string;
  guaranteedAmount: number;
  loanApplication: {
    purpose: string;
    durationMonths: number;
    user: {
      name: string;
    };
  };
}

interface LoanItem {
  id: string;
  principalAmount: number;
  outstandingBalance: number;
  status: string;
}

interface ActiveGuaranteeItem {
  guaranteeId: string;
  loanAccountId: string;
  borrowerName: string;
  status: string;
  outstandingBalance: number;
}

// --- LOAN SIMULATION MATH ENGINE ---
export interface ScheduleRow {
  month: number;
  totalPayment: number;
  principalPayment: number;
  interestPayment: number;
  remainingBalance: number;
}

const ANNUAL_INTEREST_RATE = 0.12; // 12% SACCO standard rate

export function calculateFlatRateSchedule(principal: number, months: number): ScheduleRow[] {
  if (principal <= 0 || months <= 0) return [];
  
  const totalInterest = principal * ANNUAL_INTEREST_RATE * (months / 12);
  const monthlyTotal = (principal + totalInterest) / months;
  const monthlyPrincipal = principal / months;
  const monthlyInterest = totalInterest / months;

  const schedule: ScheduleRow[] = [];
  let remainingBalance = principal;

  for (let i = 1; i <= months; i++) {
    remainingBalance -= monthlyPrincipal;
    schedule.push({
      month: i,
      totalPayment: monthlyTotal,
      principalPayment: monthlyPrincipal,
      interestPayment: monthlyInterest,
      // Fix floating point math drifts near 0
      remainingBalance: remainingBalance < 0.01 ? 0 : remainingBalance 
    });
  }
  return schedule;
}

export function calculateAmortizationSchedule(principal: number, months: number): ScheduleRow[] {
  if (principal <= 0 || months <= 0) return [];
  
  const r = ANNUAL_INTEREST_RATE / 12;
  // Standard Amortization Formula: M = P[r(1+r)^n] / [(1+r)^n - 1]
  const monthlyTotal = (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  
  const schedule: ScheduleRow[] = [];
  let remainingBalance = principal;

  for (let i = 1; i <= months; i++) {
    const interestPayment = remainingBalance * r;
    const principalPayment = monthlyTotal - interestPayment;
    remainingBalance -= principalPayment;
    
    schedule.push({
      month: i,
      totalPayment: monthlyTotal,
      principalPayment: principalPayment,
      interestPayment: interestPayment,
      remainingBalance: remainingBalance < 0.01 ? 0 : remainingBalance
    });
  }
  return schedule;
}
// -----------------------------------

export default function LoanEngine({ borrowingPower }: { borrowingPower: number }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"SIMULATE" | "APPLY" | "MY_LOANS" | "GUARANTORS">("SIMULATE");
  
  // --- SIMULATOR STATE ---
  const [simAmount, setSimAmount] = useState("");
  const [simDuration, setSimDuration] = useState(12);
  const [simType, setSimType] = useState<"REDUCING" | "FLAT">("REDUCING");

  const parsedSimAmount = Number(simAmount);
  const schedule = (parsedSimAmount > 0 && parsedSimAmount <= borrowingPower) 
    ? (simType === "REDUCING" 
        ? calculateAmortizationSchedule(parsedSimAmount, simDuration) 
        : calculateFlatRateSchedule(parsedSimAmount, simDuration))
    : [];

  const totalInterest = schedule.reduce((acc, row) => acc + row.interestPayment, 0);
  const totalPayable = parsedSimAmount + totalInterest;
  const firstMonthPayment = schedule.length > 0 ? schedule[0].totalPayment : 0;
  // -----------------------

  // Apply Form State
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [duration, setDuration] = useState("12");
  const [guarantorEmail, setGuarantorEmail] = useState("");
  const [isApplying, setIsApplying] = useState(false);

  // Guarantor & My Loans State
  const [requests, setRequests] = useState<GuarantorRequestItem[]>([]);
  const [myLoans, setMyLoans] = useState<LoanItem[]>([]);
  const [activeGuarantees, setActiveGuarantees] = useState<ActiveGuaranteeItem[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [isActioning, setIsActioning] = useState<string | null>(null);

  const fetchRequests = async () => {
    setIsLoadingRequests(true);
    try {
      const res = await fetch("/api/loans/guarantors");
      if (res.ok) {
        const data = (await res.json()) as { requests?: GuarantorRequestItem[] };
        setRequests(data.requests || []);
      }
      const resGuar = await fetch("/api/loans/my-guarantees");
      if (resGuar.ok) {
        const data = (await resGuar.json()) as { activeGuarantees?: ActiveGuaranteeItem[] };
        setActiveGuarantees(data.activeGuarantees || []);
      }
    } catch {
      console.error("Failed to fetch guarantor requests");
    } finally {
      setIsLoadingRequests(false);
    }
  };

  const fetchMyLoans = async () => {
    try {
      const res = await fetch("/api/loans/my-loans");
      if (res.ok) {
        const data = (await res.json()) as { loans?: LoanItem[] };
        setMyLoans(data.loans || []);
      }
    } catch {
      console.error("Failed to fetch my loans");
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    
    // Business Logic Gate 1: Borrowing Limit
    if (numAmount > borrowingPower) {
      toast.error(`Amount exceeds your maximum borrowing power of Ksh ${borrowingPower.toLocaleString()}`);
      return;
    }
    
    if (numAmount <= 0 || !purpose || !guarantorEmail) {
      toast.error("Please complete all required fields.");
      return;
    }

    setIsApplying(true);
    const loadingToast = toast.loading("Submitting loan application & notifying guarantor...");

    try {
      const res = await fetch("/api/loans/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: numAmount, purpose, durationMonths: Number(duration), guarantorEmail }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Application failed");
      }

      toast.success("Loan application submitted successfully!", { id: loadingToast });
      setAmount("");
      setPurpose("");
      setGuarantorEmail("");
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Application failed",
        { id: loadingToast }
      );
    } finally {
      setIsApplying(false);
    }
  };

  const handleGuarantorAction = async (requestId: string, action: "APPROVE" | "REJECT") => {
    setIsActioning(requestId);
    const loadingToast = toast.loading(
      action === "APPROVE"
        ? "Settling loan disbursement on Stellar..."
        : "Processing guarantor rejection..."
    );

    try {
      const res = await fetch(`/api/loans/guarantors/${requestId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        stellarTxHash?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Action failed");
      }

      if (action === "APPROVE" && typeof data.stellarTxHash === "string" && data.stellarTxHash) {
        toast.success(
          `Loan approved & disbursed! Ref: ${shortenHash(data.stellarTxHash)}`,
          { id: loadingToast, duration: 6000 }
        );
      } else {
        toast.success(`Guarantor request ${action.toLowerCase()}d successfully.`, {
          id: loadingToast,
        });
      }
      await fetchRequests(); // Refresh the list
      router.refresh();
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Action failed",
        { id: loadingToast }
      );
    } finally {
      setIsActioning(null);
    }
  };

  const handleMarkDefaulted = async (loanId: string) => {
    const loadingToast = toast.loading("Simulating Default...");
    try {
      const res = await fetch(`/api/loans/default/${loanId}`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to mark loan as defaulted");
      toast.success("Loan marked as DEFAULTED", { id: loadingToast });
      await fetchMyLoans();
      router.refresh();
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Error marking loan as defaulted",
        { id: loadingToast }
      );
    }
  };

  const handleGuarantorRepayment = async (loanId: string, repayAmount: number) => {
    setIsActioning(loanId);
    const loadingToast = toast.loading("Settling guarantee repayment on Stellar...");
    try {
      const res = await fetch(`/api/loans/repay-guarantee/${loanId}`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: repayAmount })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        stellarTxHash?: string;
      };
      if (!res.ok) throw new Error(data.error || "Payment Failed");
      const refSuffix =
        typeof data.stellarTxHash === "string" && data.stellarTxHash
          ? ` Ref: ${shortenHash(data.stellarTxHash)}`
          : "";
      toast.success(
        `Payment successful! The SACCO thanks you for honoring your guarantee.${refSuffix}`,
        { id: loadingToast, duration: 6000 }
      );
      await fetchRequests();
      router.refresh();
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Payment Failed",
        { id: loadingToast }
      );
    } finally {
      setIsActioning(null);
    }
  };

  return (
    <div className="w-full bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl overflow-hidden shadow-xl">
      {/* Tab Navigation */}
      <div className="flex border-b border-slate-700/50 flex-wrap">
        <button
          onClick={() => setActiveTab("SIMULATE")}
          className={`flex-1 min-w-[120px] py-4 text-sm font-bold tracking-wide transition-colors ${
            activeTab === "SIMULATE" 
              ? "text-indigo-400 border-b-2 border-indigo-500 bg-slate-800/30" 
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/20"
          }`}
        >
          Simulator
        </button>
        <button
          onClick={() => setActiveTab("APPLY")}
          className={`flex-1 min-w-[120px] py-4 text-sm font-bold tracking-wide transition-colors ${
            activeTab === "APPLY" 
              ? "text-blue-400 border-b-2 border-blue-500 bg-slate-800/30" 
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/20"
          }`}
        >
          Apply
        </button>
        <button
          onClick={() => {
            setActiveTab("MY_LOANS");
            void fetchMyLoans();
          }}
          className={`flex-1 min-w-[120px] py-4 text-sm font-bold tracking-wide transition-colors ${
            activeTab === "MY_LOANS" 
              ? "text-blue-400 border-b-2 border-blue-500 bg-slate-800/30" 
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/20"
          }`}
        >
          My Loans
        </button>
        <button
          onClick={() => {
            setActiveTab("GUARANTORS");
            void fetchRequests();
          }}
          className={`flex-1 min-w-[120px] py-4 text-sm font-bold tracking-wide transition-colors relative ${
            activeTab === "GUARANTORS" 
              ? "text-blue-400 border-b-2 border-blue-500 bg-slate-800/30" 
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/20"
          }`}
        >
          Guarantor Portal
          {activeTab !== "GUARANTORS" && requests.length > 0 && (
            <span className="absolute top-4 right-4 w-2 h-2 rounded-full bg-amber-500"></span>
          )}
        </button>
      </div>

      <div className="p-6">
        {activeTab === "SIMULATE" && (
          <div className="space-y-6">
            <div className="flex justify-between items-end mb-2">
              <h3 className="text-white font-semibold text-lg">Interactive Loan Simulator</h3>
              <div className="text-right">
                <p className="text-xs text-slate-400">Available Limit</p>
                <p className="text-sm font-bold text-indigo-400">Ksh {borrowingPower.toLocaleString()}</p>
              </div>
            </div>

            {/* 1. Control Panel */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 bg-slate-800/30 p-4 rounded-2xl border border-slate-700/50">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Simulated Amount (Ksh)</label>
                <input
                  type="number"
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  placeholder="0.00"
                  max={borrowingPower}
                  className="w-full bg-slate-800/50 border border-slate-600/50 rounded-xl py-2 px-3 text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Duration</label>
                <select
                  value={simDuration}
                  onChange={(e) => setSimDuration(Number(e.target.value))}
                  className="w-full bg-slate-800/50 border border-slate-600/50 rounded-xl py-2 px-3 text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all appearance-none"
                >
                  <option value={6}>6 Months</option>
                  <option value={12}>12 Months</option>
                  <option value={24}>24 Months</option>
                  <option value={36}>36 Months</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Interest Engine</label>
                <div className="flex rounded-xl overflow-hidden border border-slate-600/50 text-sm font-medium">
                  <button
                    onClick={() => setSimType("REDUCING")}
                    className={`flex-1 py-2 text-center transition-colors ${simType === "REDUCING" ? "bg-indigo-500 text-white" : "bg-slate-800/50 text-slate-400 hover:bg-slate-700"}`}
                  >
                    Reducing
                  </button>
                  <button
                    onClick={() => setSimType("FLAT")}
                    className={`flex-1 py-2 text-center transition-colors ${simType === "FLAT" ? "bg-indigo-500 text-white" : "bg-slate-800/50 text-slate-400 hover:bg-slate-700"}`}
                  >
                    Flat Rate
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Executive Summary */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-slate-800/20 p-4 rounded-xl border border-slate-700/50 text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent pointer-events-none" />
                <p className="text-xs text-slate-400 mb-1 relative z-10">Monthly Payment</p>
                <p className="text-lg md:text-xl font-bold text-white relative z-10">Ksh {firstMonthPayment.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                {simType === "REDUCING" && schedule.length > 0 && (
                  <p className="text-[10px] text-slate-500 relative z-10 mt-0.5">(Decays over time)</p>
                )}
              </div>
              <div className="bg-slate-800/20 p-4 rounded-xl border border-slate-700/50 text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-rose-500/5 to-transparent pointer-events-none" />
                <p className="text-xs text-slate-400 mb-1 relative z-10">Total Interest</p>
                <p className="text-lg md:text-xl font-bold text-rose-400 relative z-10">Ksh {totalInterest.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
              </div>
              <div className="bg-slate-800/20 p-4 rounded-xl border border-slate-700/50 text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent pointer-events-none" />
                <p className="text-xs text-slate-400 mb-1 relative z-10">Total Payable</p>
                <p className="text-lg md:text-xl font-bold text-emerald-400 relative z-10">Ksh {totalPayable.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
              </div>
            </div>

            {/* 3. Amortization Ledger */}
            {schedule.length > 0 ? (
              <div className="overflow-x-auto border border-slate-700/50 rounded-xl max-h-72 overflow-y-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-800/80 sticky top-0 z-20 backdrop-blur-md">
                    <tr className="text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Month</th>
                      <th className="py-3 px-4">Total Payment</th>
                      <th className="py-3 px-4">Principal Part</th>
                      <th className="py-3 px-4">Interest Part</th>
                      <th className="py-3 px-4 text-right">Remaining Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {schedule.map((row) => (
                      <tr key={row.month} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 text-slate-300 font-medium">Month {row.month}</td>
                        <td className="py-3 px-4 text-white">Ksh {row.totalPayment.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="py-3 px-4 text-emerald-400">Ksh {row.principalPayment.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="py-3 px-4 text-rose-400">Ksh {row.interestPayment.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="py-3 px-4 text-slate-400 text-right font-mono text-xs">
                          Ksh {row.remainingBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="h-32 flex flex-col items-center justify-center border-2 border-dashed border-slate-700/50 rounded-xl text-slate-500 text-sm bg-slate-800/10">
                <svg className="w-6 h-6 mb-2 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path>
                </svg>
                Enter an amount above to generate a schedule
              </div>
            )}

            {/* Action (Fulfills Step 4 implicitly, but we'll include it here to complete the UI) */}
            <div className="flex justify-end pt-2 border-t border-slate-700/50">
              <button 
                onClick={() => {
                   setAmount(simAmount);
                   setDuration(simDuration.toString());
                   setActiveTab("APPLY");
                }}
                disabled={schedule.length === 0}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                Proceed with this Loan
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path>
                </svg>
              </button>
            </div>
          </div>
        )}

        {activeTab === "APPLY" && (
          <form onSubmit={handleApply} className="space-y-5">
            <div className="flex justify-between items-end mb-2">
              <h3 className="text-white font-semibold text-lg">Loan Application</h3>
              <div className="text-right">
                <p className="text-xs text-slate-400">Available Limit</p>
                <p className="text-sm font-bold text-indigo-400">Ksh {borrowingPower.toLocaleString()}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Requested Amount (Ksh)</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-800/50 border border-slate-600/50 rounded-xl py-2.5 px-4 text-white font-medium placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Repayment Duration</label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full bg-slate-800/50 border border-slate-600/50 rounded-xl py-2.5 px-4 text-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all appearance-none"
                >
                  <option value="6">6 Months</option>
                  <option value="12">12 Months</option>
                  <option value="24">24 Months</option>
                  <option value="36">36 Months</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Loan Purpose</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g., Land Purchase, Emergency Medical, Education"
                className="w-full bg-slate-800/50 border border-slate-600/50 rounded-xl py-2.5 px-4 text-white font-medium placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                required
              />
            </div>

            <div className="space-y-1.5 border-t border-slate-700/50 pt-5 mt-5">
              <h4 className="text-sm font-semibold text-white mb-3">Guarantor Designation</h4>
              <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Guarantor Member Email</label>
              <input
                type="email"
                value={guarantorEmail}
                onChange={(e) => setGuarantorEmail(e.target.value)}
                placeholder="member@example.com"
                className="w-full bg-slate-800/50 border border-slate-600/50 rounded-xl py-2.5 px-4 text-white font-medium placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                required
              />
              <p className="text-[10px] text-slate-500 mt-1">
                An automatic request will be sent to this member to approve backing your loan.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isApplying || Number(amount) > borrowingPower || !amount}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-400 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-lg shadow-blue-900/20"
              >
                {isApplying ? "Submitting Application..." : "Submit Loan Application"}
              </button>
            </div>
          </form>
        )}

        {activeTab === "MY_LOANS" && (
          <div className="space-y-4">
            <h3 className="text-white font-semibold text-lg">My Active Loans</h3>
            {myLoans.length === 0 ? (
              <div className="bg-slate-800/30 border border-slate-700/50 rounded-xl p-8 text-center text-slate-400">
                You have no active loans.
              </div>
            ) : (
              <div className="space-y-3">
                {myLoans.map((loan) => (
                  <div key={loan.id} className="bg-slate-800/60 border border-slate-600/50 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <p className="text-white font-bold">Principal: Ksh {loan.principalAmount.toLocaleString()}</p>
                      <p className="text-indigo-400 font-medium mt-0.5">Outstanding: Ksh {loan.outstandingBalance.toLocaleString()}</p>
                      <p className={`text-xs mt-1 font-bold ${loan.status === "DEFAULTED" ? "text-rose-400" : "text-emerald-400"}`}>
                        STATUS: {loan.status}
                      </p>
                    </div>
                    {loan.status === "ACTIVE" && (
                      <button
                        onClick={() => handleMarkDefaulted(loan.id)}
                        className="px-4 py-2 bg-rose-500/20 text-rose-400 border border-rose-500/30 hover:bg-rose-500/30 text-xs font-bold rounded-lg transition-colors"
                      >
                        Simulate Default
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "GUARANTORS" && (
          <div className="space-y-8">
            <div>
              <div className="mb-4">
                <h3 className="text-white font-semibold text-lg">Requests Pending My Approval</h3>
                <p className="text-xs text-slate-400 mt-0.5">Fellow members who have requested you to back their loans.</p>
              </div>

              {isLoadingRequests ? (
                <div className="animate-pulse space-y-3">
                  <div className="h-20 bg-slate-800/50 rounded-xl w-full"></div>
                  <div className="h-20 bg-slate-800/50 rounded-xl w-full"></div>
                </div>
              ) : requests.length === 0 ? (
                <div className="bg-slate-800/30 border border-slate-700/50 rounded-xl p-8 text-center">
                  <svg className="w-10 h-10 text-slate-500 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-slate-400 text-sm">No pending guarantor requests.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {requests.map((req) => (
                    <div key={req.id} className="bg-slate-800/60 border border-slate-600/50 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all hover:bg-slate-800">
                      <div>
                        <p className="text-white font-medium text-sm">
                          <span className="text-slate-400 font-normal mr-1">Applicant:</span> 
                          {req.loanApplication.user.name}
                        </p>
                        <p className="text-blue-300 font-bold text-lg mt-0.5">
                          Ksh {req.guaranteedAmount.toLocaleString()}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Purpose: {req.loanApplication.purpose} ({req.loanApplication.durationMonths} months)
                        </p>
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto">
                        <button
                          onClick={() => handleGuarantorAction(req.id, "REJECT")}
                          disabled={isActioning === req.id}
                          className="flex-1 sm:flex-none px-4 py-2 border border-slate-600 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-lg transition-colors"
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => handleGuarantorAction(req.id, "APPROVE")}
                          disabled={isActioning === req.id}
                          className="flex-1 sm:flex-none px-4 py-2 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 hover:text-emerald-300 border border-emerald-500/30 text-xs font-bold rounded-lg transition-colors"
                        >
                          {isActioning === req.id ? "Processing..." : "Approve"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-slate-700/50 pt-6">
              <div className="mb-4">
                <h3 className="text-white font-semibold text-lg">Active Guarantees</h3>
                <p className="text-xs text-slate-400 mt-0.5">Loans you have backed that are currently active or defaulted.</p>
              </div>

              {activeGuarantees.length === 0 ? (
                <div className="bg-slate-800/30 border border-slate-700/50 rounded-xl p-6 text-center text-slate-400 text-sm">
                  You are not actively backing any loans.
                </div>
              ) : (
                <div className="space-y-3">
                  {activeGuarantees.map((guar) => (
                    <div key={guar.guaranteeId} className={`border rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 ${guar.status === "DEFAULTED" ? "bg-rose-500/10 border-rose-500/50" : "bg-slate-800/40 border-slate-700/50"}`}>
                      <div>
                        <p className="text-white font-medium text-sm">Borrower: {guar.borrowerName}</p>
                        <p className={`font-bold mt-1 ${guar.status === "DEFAULTED" ? "text-rose-400" : "text-emerald-400"}`}>
                          STATUS: {guar.status}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Outstanding: Ksh {guar.outstandingBalance.toLocaleString()}
                        </p>
                      </div>
                      {guar.status === "DEFAULTED" && (
                        <button
                          onClick={() => handleGuarantorRepayment(guar.loanAccountId, guar.outstandingBalance)}
                          disabled={isActioning === guar.loanAccountId}
                          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-lg"
                        >
                          {isActioning === guar.loanAccountId ? "Settling..." : "Pay Defaulter's Loan"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

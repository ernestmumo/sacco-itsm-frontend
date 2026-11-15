

========== package.json ==========
{
  "name": "saccoconnect",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "postinstall": "prisma skills sync || exit 0"
  },
  "dependencies": {
    "@prisma/client": "5.21.0",
    "@react-email/components": "^1.0.12",
    "bcryptjs": "^3.0.3",
    "date-fns": "^4.4.0",
    "lucide-react": "^1.48.0",
    "next": "^16.3.8",
    "next-auth": "^4.24.15",
    "pdf-lib": "^1.17.1",
    "react": "19.2.8",
    "react-dom": "19.2.8",
    "react-hot-toast": "^2.6.1",
    "recharts": "^3.10.1",
    "resend": "^6.30.0",
    "swr": "^2.5.1"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/bcryptjs": "^2.4.6",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "eslint": "^9",
    "eslint-config-next": "16.3.5",
    "prisma": "5.21.0",
    "tailwindcss": "^4",
    "typescript": "^5"
  },
  "prisma": {
    "seed": "npx tsx prisma/seed.ts"
  }
}


========== tsconfig.json ==========
{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [
      {
        "name": "next"
      }
    ],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts",
    "**/*.mts"
  ],
  "exclude": ["node_modules"]
}


========== src/components/LoanEngine.tsx ==========
"use client";

import { useState, useEffect } from "react";
import { toast } from "react-hot-toast";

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
  const [requests, setRequests] = useState<any[]>([]);
  const [myLoans, setMyLoans] = useState<any[]>([]);
  const [activeGuarantees, setActiveGuarantees] = useState<any[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [isActioning, setIsActioning] = useState<string | null>(null);

  const fetchRequests = async () => {
    setIsLoadingRequests(true);
    try {
      const res = await fetch("/api/loans/guarantors");
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
      const resGuar = await fetch("/api/loans/my-guarantees");
      if (resGuar.ok) {
        const data = await resGuar.json();
        setActiveGuarantees(data.activeGuarantees || []);
      }
    } catch (error) {
      console.error("Failed to fetch guarantor requests");
    } finally {
      setIsLoadingRequests(false);
    }
  };

  const fetchMyLoans = async () => {
    try {
      const res = await fetch("/api/loans/my-loans");
      if (res.ok) {
        const data = await res.json();
        setMyLoans(data.loans || []);
      }
    } catch (error) {
      console.error("Failed to fetch my loans");
    }
  };

  useEffect(() => {
    if (activeTab === "GUARANTORS") {
      fetchRequests();
    } else if (activeTab === "MY_LOANS") {
      fetchMyLoans();
    }
  }, [activeTab]);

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
    } catch (error: any) {
      toast.error(error.message, { id: loadingToast });
    } finally {
      setIsApplying(false);
    }
  };

  const handleGuarantorAction = async (requestId: string, action: "APPROVE" | "REJECT") => {
    setIsActioning(requestId);
    const loadingToast = toast.loading(`Processing your ${action.toLowerCase()}...`);

    try {
      const res = await fetch(`/api/loans/guarantors/${requestId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Action failed");
      }

      toast.success(`Guarantor request ${action.toLowerCase()}d successfully.`, { id: loadingToast });
      fetchRequests(); // Refresh the list
    } catch (error: any) {
      toast.error(error.message, { id: loadingToast });
    } finally {
      setIsActioning(null);
    }
  };

  const handleMarkDefaulted = async (loanId: string) => {
    const loadingToast = toast.loading("Simulating Default...");
    try {
      const res = await fetch(`/api/loans/default/${loanId}`, { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      toast.success("Loan marked as DEFAULTED", { id: loadingToast });
      fetchMyLoans();
    } catch (error: any) {
      toast.error("Error", { id: loadingToast });
    }
  };

  const handleGuarantorRepayment = async (loanId: string, amount: number) => {
    const loadingToast = toast.loading("Deducting from your FOSA to repay defaulter's loan...");
    try {
      const res = await fetch(`/api/loans/repay-guarantee/${loanId}`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Payment Failed");
      toast.success("Payment successful! The SACCO thanks you for honoring your guarantee.", { id: loadingToast });
      fetchRequests();
    } catch (error: any) {
      toast.error(error.message, { id: loadingToast });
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
          onClick={() => setActiveTab("MY_LOANS")}
          className={`flex-1 min-w-[120px] py-4 text-sm font-bold tracking-wide transition-colors ${
            activeTab === "MY_LOANS" 
              ? "text-blue-400 border-b-2 border-blue-500 bg-slate-800/30" 
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/20"
          }`}
        >
          My Loans
        </button>
        <button
          onClick={() => setActiveTab("GUARANTORS")}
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
                          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg shadow-lg"
                        >
                          Pay Defaulter's Loan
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


========== src/components/UptimeDropdown.tsx ==========
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useRef, useEffect } from "react";

export function UptimeDropdown() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentWindow = searchParams.get("window") || "30d";
  
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const options = [
    { value: "24h", label: "24 Hours Rolling" },
    { value: "14d", label: "14 Days Rolling" },
    { value: "30d", label: "30 Days Rolling" }
  ];

  const currentLabel = options.find(o => o.value === currentWindow)?.label || "30 Days Rolling";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (value: string) => {
    setIsOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set("window", value);
    router.push(`/?${params.toString()}`);
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-2 whitespace-nowrap shadow-sm hover:border-blue-400/60"
      >
        <svg className="w-3.5 h-3.5 text-blue-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>{currentLabel}</span>
        <svg className="w-3 h-3 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-48 origin-top-right rounded-xl bg-slate-800 border border-slate-700/50 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none z-50">
          <div className="py-1">
            {options.map((option) => (
              <button
                key={option.value}
                onClick={() => handleSelect(option.value)}
                className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors ${
                  currentWindow === option.value
                    ? "bg-blue-500/10 text-blue-400"
                    : "text-slate-300 hover:bg-slate-700/50 hover:text-white"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


========== src/components/DataPrivacyHub.tsx ==========
"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";

export default function DataPrivacyHub() {
  const [isExporting, setIsExporting] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    const loadingToast = toast.loading("Compiling your financial data payload...");

    try {
      const response = await fetch("/api/member/export", {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error("Failed to compile data export.");
      }

      // Convert the response to a Blob to trigger a browser download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SACCO_Connect_Data_${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success("Data export successful. File downloaded.", { id: loadingToast });
    } catch (error: any) {
      toast.error(error.message, { id: loadingToast });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="w-full bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl relative overflow-hidden">
      {/* Decorative shield background */}
      <div className="absolute -right-6 -bottom-6 text-slate-800/20 pointer-events-none">
        <svg className="w-48 h-48" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      </div>

      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h3 className="text-white font-semibold text-lg tracking-wide flex items-center gap-2">
            <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            Data Privacy & Compliance
          </h3>
          <p className="text-slate-400 text-sm mt-2 max-w-xl">
            In strict accordance with the <strong>Kenya Data Protection Act (DPA 2019)</strong>, you retain complete ownership of your personal and financial data. You have the statutory right to request, view, and port your information at any time.
          </p>
        </div>
        
        <div className="shrink-0 w-full md:w-auto">
          <button
            onClick={handleExportData}
            disabled={isExporting}
            className="w-full md:w-auto bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg"
          >
            {isExporting ? (
              <svg className="animate-spin h-5 w-5 text-indigo-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            ) : (
              <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            )}
            {isExporting ? "Compiling Payload..." : "Download My Data (JSON)"}
          </button>
        </div>
      </div>
    </div>
  );
}


========== src/components/VendorSearchInput.tsx ==========
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export default function VendorSearchInput({
    defaultValue = "",
}: {
    defaultValue?: string;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const handleSearch = (term: string) => {
        const params = new URLSearchParams(searchParams.toString());

        if (term) {
            params.set("query", term);
        } else {
            params.delete("query"); // Clears parameter when empty to restore full view
        }

        startTransition(() => {
            router.replace(`${pathname}?${params.toString()}`);
        });
    };

    return (
        <div className="relative">
            <input
                defaultValue={defaultValue}
                onChange={(e) => handleSearch(e.target.value)}
                className="bg-slate-800/50 border border-slate-700/40 text-slate-300 text-xs rounded-xl px-3.5 py-2 placeholder-slate-500 w-64 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
                placeholder="Search ticket or vendor..."
                type="text"
            />
            <svg
                className={`w-4 h-4 text-slate-500 absolute right-3 top-2.5 pointer-events-none ${isPending ? "animate-spin text-blue-400" : ""
                    }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
            >
                <path
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                />
            </svg>
        </div>
    );
}

========== src/components/Header.tsx ==========
"use client";
import { useState } from "react";
import NewTicketModal from "@/components/NewTicketModal";
interface HeaderProps {
  vendors?: { id: string; name: string }[];
}

export default function Header({ vendors = [] }: HeaderProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  return (
    <>
    <header className="sticky top-4 mx-4 min-h-[5rem] py-4 rounded-2xl z-50 px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0 bg-white/[0.45] backdrop-blur-3xl border border-white/50 shadow-sm transition-all">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-snug">
            Operations Dashboard
          </h1>
          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Last updated: Just now</span>
          </div>
        </div>

      </div>

      <div className="flex items-center gap-3 self-end sm:self-auto">


        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm px-5 py-2.5 rounded-xl shadow-md shadow-blue-600/20 hover:shadow-blue-600/30 flex items-center gap-2 transition-all active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          type="button"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M12 4v16m8-8H4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
          </svg>
          <span>New Ticket</span>
        </button>
      </div>

    </header>
          <NewTicketModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        vendors={vendors}
      />
    </>
  );
}


========== src/components/Sidebar.tsx ==========
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  
  const userRole = (session?.user as any)?.role || "MEMBER";
  const userName = session?.user?.name || "Guest User";
  
  const nameParts = userName.trim().split(/\s+/);
  const userInitials = nameParts.length > 1 
    ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
    : userName.substring(0, 2).toUpperCase();

  const navItems = [
    {
      name: "Dashboard",
      href: "/",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Incidents",
      href: "/incidents",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Members",
      href: "/members",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
    },
    {
      name: "Vendor SLAs",
      href: "/vendor-slas",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Compliance Reports",
      href: "/compliance",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
      {
        name: "Performance Analytics",
        href: "/analytics",
        icon: (
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        ),
      },
      {
        name: "Developers",
        href: "/developers",
        icon: (
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
          </svg>
        ),
      }
  ];

  return (
    <aside className="hidden lg:flex sticky top-4 h-[calc(100vh-2rem)] w-64 shrink-0 rounded-3xl z-40 flex-col justify-between p-5 bg-white/[0.45] backdrop-blur-3xl border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.06)] ml-4 my-4 transition-all">
      <div>
        {/* Brand & Version Header */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="w-8 h-8 flex-shrink-0 flex items-center justify-center">
            <svg
              className="w-8 h-8 rounded-lg shadow-sm"
              fill="none"
              viewBox="0 0 161 164"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0 C53.13 0 106.26 0 161 0 C161 54.12 161 108.24 161 164 C107.87 164 54.74 164 0 164 C0 109.88 0 55.76 0 0 Z"
                fill="#232A32"
              />
              <path
                d="M0 0 C2.3 1.01 2.3 1.01 4.66 2.41 ... Z"
                fill="#216AD9"
                transform="translate(82,11)"
              />
              <path
                d="M0 0 C0 3.3 0 6.6 0 10 ... Z"
                fill="#216BD9"
                transform="translate(69,16)"
              />
              <path
                d="M0 0 C4.4 0.79 5.87 2.05 8.5 5.62 ... Z"
                fill="#216AD8"
                transform="translate(79.5,51.375)"
              />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-slate-900 font-bold tracking-tight text-base leading-none">
              SACCO Connect
            </span>
            <div className="mt-1">
              <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded font-medium">
                ITSM v4.8
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Link List */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems
            .filter((item) => {
              // Extremely simple RBAC for the UI:
              if (userRole === "MEMBER") {
                // Retail members only see the Dashboard (which will be built in Phase 7)
                return item.name === "Dashboard";
              }
              // Admins and Developers see everything for now
              return true;
            })
            .map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-500/30 font-medium"
                      : "text-slate-500 hover:text-slate-900 hover:bg-white/60"
                  }`}
                >
                  <span className={isActive ? "text-white" : "text-slate-400"}>
                    {item.icon}
                  </span>
                  <span>{item.name}</span>
                </Link>
              );
            })}
        </nav>
      </div>

      {/* User Profile Badge */}
      <Link
        href="/profile"
        className={`p-3 rounded-2xl bg-white/50 border border-white/80 shadow-sm flex items-center gap-3 transition-all hover:bg-white/80 ${
          pathname === "/profile" || pathname.startsWith("/profile/")
            ? "ring-2 ring-blue-500/40"
            : ""
        }`}
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm select-none">
          {userInitials}
        </div>
        <div className="overflow-hidden">
          <span className="text-xs font-semibold text-slate-900 block truncate">
            {userName}
          </span>
          <span className="text-[11px] text-slate-500 block truncate">
            {userRole}
          </span>
        </div>
        <div
          className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white ml-auto flex-shrink-0 shadow-xs"
          title="Connected"
        />
      </Link>
    </aside>
  );
}


========== src/components/MemberActivityInput.tsx ==========
"use client";

import { useState, useTransition } from "react";
import { postCommentAction } from "@/app/(dashboard)/incidents/actions";

export function MemberActivityInput({ ticketId }: { ticketId: string }) {
  const [content, setContent] = useState("");
  const [isPending, startTransition] = useTransition();

  const handlePost = async () => {
    if (!content.trim()) return;

    startTransition(async () => {
      // Members always post publicly on their own tickets
      await postCommentAction(ticketId, content, true, "MEMBER");
      setContent("");
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handlePost();
    }
  };

  return (
    <div className="mt-4 pt-3 border-t border-slate-700/60 flex flex-col gap-2">
      <div className="flex gap-2 mt-2">
        <input
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isPending}
          placeholder="Type your message to the support team..."
          className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs px-3 py-3 rounded-xl focus:outline-none focus:border-blue-500 flex-1 placeholder-slate-500 disabled:opacity-50"
        />
      <button 
        onClick={handlePost}
        disabled={isPending || !content.trim()}
        className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center min-w-[60px]"
      >
        {isPending ? (
          <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        ) : (
          "Send"
        )}
      </button>
      </div>
    </div>
  );
}


========== src/components/ExportButton.tsx ==========
"use client";

export default function ExportButton({ logs, vendorSlug }: { logs: any[], vendorSlug: string }) {


    const handleExport = () => {
        if (logs.length === 0) {
            alert("No logs to export!");
            return;
        }

        // 1. Create the CSV Header (The top row in Excel)
        let csvContent = "Timestamp,Endpoint,Event Type,Error Message,Status Code\n";

        // 2. Loop through every single log and build the rows
        logs.forEach((log) => {
            const time = `"${new Date(log.timestamp).toLocaleString()}"`;

            const endpoint = log.targetEndpoint;
            const event = log.eventType;

            // We wrap the error message in quotation marks just in case Safaricom 
            // sends an error that has a comma in it (which would break the CSV!)
            const error = `"${log.errorMessage || ""}"`;
            const code = log.statusCode || "";

            // Add the row to our giant text string
            csvContent += `${time},${endpoint},${event},${error},${code}\n`;
        });

        // 3. Create a "Blob" (Binary Large Object)
        // The browser needs the raw text converted into a physical file object in memory
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        // 4. The "Hidden Link" Trick
        // Browsers block downloads unless a user physically clicks a link.
        // So, we use Javascript to invisibly create an <a> tag, attach the Blob to it,
        // force a fake click on it, and then instantly destroy the link!
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `${vendorSlug}_webhook_failures.csv`);
 // The name of the file

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <button
            onClick={handleExport}
            className="text-xs bg-slate-900/80 hover:bg-slate-700/60 text-slate-300 px-3 py-1.5 rounded-xl transition-colors border border-slate-700/60"
        >
            Export Payload Logs
        </button>
    );
}


========== src/components/AssignAgentDropdown.tsx ==========
"use client";

import { useTransition } from "react";
import { assignTicketAction } from "@/app/(dashboard)/incidents/actions";

interface Developer {
  id: string;
  name: string;
}

export function AssignAgentDropdown({ 
  ticketId, 
  developers, 
  currentAssigneeId 
}: { 
  ticketId: string;
  developers: Developer[];
  currentAssigneeId: string | null;
}) {
  const [isPending, startTransition] = useTransition();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newDeveloperId = e.target.value;
    if (!newDeveloperId) return;

    // We wrap the Server Action in a transition so the UI doesn't freeze
    // while the database is saving.
    startTransition(() => {
      assignTicketAction(ticketId, newDeveloperId);
    });
  };

  return (
    <div className="relative">
      <select
        value={currentAssigneeId || ""}
        onChange={handleChange}
        disabled={isPending}
        className="appearance-none bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 text-xs font-semibold px-4 py-2 pr-8 rounded-xl transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:opacity-50"
      >
        <option value="" disabled>
          Reassign Agent...
        </option>
        {developers.map((dev) => (
          <option key={dev.id} value={dev.id}>
            {dev.name}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-400">
        {isPending ? (
          <svg className="animate-spin h-3.5 w-3.5 text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        ) : (
          <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
            <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
          </svg>
        )}
      </div>
    </div>
  );
}


========== src/components/NewTicketButton.tsx ==========
"use client";

import { useState } from "react";
import NewTicketModal from "@/components/NewTicketModal";

interface NewTicketButtonProps {
    vendors: { id: string; name: string }[];
}

export default function NewTicketButton({ vendors }: NewTicketButtonProps) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <>
            <button
                onClick={() => setIsOpen(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                type="button"
            >
                <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path
                        d="M12 4.5v15m7.5-7.5h-15"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                    />
                </svg>
                <span>+ New Ticket</span>
            </button>

            <NewTicketModal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                vendors={vendors}
            />
        </>
    );
}


========== src/components/TelemetryCharts.tsx ==========
"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type ChartData = {
  time: string;
  latency: number;
};

export default function TelemetryCharts({ data }: { data: ChartData[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="gradientBlue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="time"
          tick={{ fontSize: 10, fill: "#64748b" }}
          tickLine={false}
          axisLine={false}
          minTickGap={30}
        />
        <YAxis
          tick={{ fontSize: 10, fill: "#64748b" }}
          tickLine={false}
          axisLine={false}
          domain={["auto", "auto"]}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "#1e293b",
            border: "1px solid #475569",
            borderRadius: "0.5rem",
            fontSize: "12px",
            color: "#f1f5f9",
          }}
          itemStyle={{ color: "#60a5fa" }}
        />
        <Line
          type="monotone"
          dataKey="latency"
          stroke="#3b82f6"
          strokeWidth={3}
          dot={{ r: 4, fill: "#f59e0b", stroke: "#1e293b", strokeWidth: 2 }}
          activeDot={{ r: 6, fill: "#f59e0b", stroke: "#1e293b", strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}


========== src/components/compliance/ExportPdfButton.tsx ==========
"use client";

import { useState } from "react";

export default function ExportPdfButton({ adminUserId }: { adminUserId: string }) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    
    try {
      const response = await fetch("/api/export/compliance-pdf", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${adminUserId}`,
          "Content-Type": "application/json"
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        alert(`Export Failed: ${errorData.error}`);
        setIsExporting(false);
        return;
      }

      // Chunk 2: The server now returns a binary PDF Blob
      const blob = await response.blob();
      
      // Create a hidden anchor tag to force the browser to download the file
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SACCO_Compliance_Report_${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      
      // Cleanup
      a.remove();
      window.URL.revokeObjectURL(url);
      
      // Simulate download delay to show UI state
      setTimeout(() => {
        setIsExporting(false);
      }, 500);

    } catch (error) {
      console.error("Failed to export PDF", error);
      alert("A critical error occurred while attempting to contact the PDF engine.");
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={handleExport}
      disabled={isExporting}
      className={`w-full lg:w-auto ${
        isExporting 
          ? "bg-slate-800/70 backdrop-blur-md border border-slate-600/40 cursor-wait shadow-[0_8px_24px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.08)]" 
          : "bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-blue-600/30 border border-transparent"
      } text-white font-bold px-5 py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-400 font-mono group`}
      type="button"
    >
      {isExporting ? (
        <>
          <svg className="w-4 h-4 text-slate-300 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span>[ Compiling Legal Document... ]</span>
        </>
      ) : (
        <>
          <svg
            className="w-4 h-4 text-blue-200 group-hover:translate-y-0.5 transition-transform"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
          <span>[ ↓ Export Full Compliance PDF ]</span>
        </>
      )}
    </button>
  );
}


========== src/components/compliance/ComplianceFilters.tsx ==========
"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useCallback, useState, useEffect } from "react";

interface FrameworkCount {
  id: string;
  abbreviation: string;
  name: string;
  count: number;
}

interface ComplianceFiltersProps {
  frameworks: FrameworkCount[];
  totalCount: number;
}

export default function ComplianceFilters({ frameworks, totalCount }: ComplianceFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  
  const currentFramework = searchParams.get("framework") || "ALL";
  const initialSearch = searchParams.get("search") || "";
  
  const [searchTerm, setSearchTerm] = useState(initialSearch);

  // Create a new URL search string
  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value !== "ALL") {
        params.set(name, value);
      } else {
        params.delete(name);
      }
      return params.toString();
    },
    [searchParams]
  );

  // Handle Tab Click
  const handleFrameworkChange = (frameworkAbbr: string) => {
    router.push(pathname + "?" + createQueryString("framework", frameworkAbbr));
  };

  // Handle Search Input (Debounced)
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchTerm !== initialSearch) {
        router.push(pathname + "?" + createQueryString("search", searchTerm));
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm, pathname, router, createQueryString, initialSearch]);

  return (
    <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 shadow-lg flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => handleFrameworkChange("ALL")}
          className={`${
            currentFramework === "ALL"
              ? "bg-blue-600 text-white shadow-blue-600/20"
              : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
          } font-medium px-4 py-2 rounded-xl text-xs shadow-md font-mono transition-all`}
          type="button"
        >
          All Frameworks ({totalCount})
        </button>
        
        {frameworks.map((fw) => {
          const isActive = currentFramework === fw.abbreviation;
          return (
            <button
              key={fw.id}
              onClick={() => handleFrameworkChange(fw.abbreviation)}
              className={`${
                isActive
                  ? "bg-blue-600 text-white shadow-blue-600/20 border-transparent"
                  : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
              } px-4 py-2 rounded-xl text-xs font-mono transition-colors shadow-md`}
              type="button"
            >
              {fw.name} ({fw.count})
            </button>
          );
        })}
      </div>

      {/* Search Input */}
      <div className="relative w-full md:w-72">
        <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </span>
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="bg-slate-800/60 border border-slate-700/50 text-slate-200 text-xs pl-9 pr-4 py-2 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-full placeholder-slate-500 font-mono transition-all"
          placeholder="Search framework or regulation..."
          type="text"
        />
      </div>
    </section>
  );
}


========== src/components/AutoRefresh.tsx ==========
"use client"; // This tells Next.js this code runs in the browser, not the server

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function AutoRefresh({ intervalMs = 5000 }: { intervalMs?: number }) {
    const router = useRouter();

    useEffect(() => {
        // Set up a background loop in the browser
        const interval = setInterval(() => {
            // Quietly ask the Next.js server for fresh data without reloading the page
            router.refresh();
        }, intervalMs);

        // Clean up the timer if we leave the page
        return () => clearInterval(interval);
    }, [router, intervalMs]);

    // This component renders absolutely nothing to the screen. It is completely invisible!
    return null;
}


========== src/components/CronSimulator.tsx ==========
"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";

/**
 * In a real production environment, Vercel Cron or AWS EventBridge 
 * would trigger the /api/cron/telemetry route automatically.
 * 
 * Since we are running locally, this invisible client component
 * acts as our "cron engine". As long as the Admin Dashboard is open,
 * it silently pings the telemetry route every 10 seconds.
 */
export default function CronSimulator() {
  // Silently triggers the telemetry cron job in the background
  useSWR("/api/cron/telemetry", fetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: false,
  });

  // This component renders nothing
  return null;
}


========== src/components/ReportTransactionButton.tsx ==========
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  txId: string;
  txType: string;
  txAmount: number;
}

export function ReportTransactionButton({ txId, txType, txAmount }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReported, setIsReported] = useState(false);
  const router = useRouter();

  const formattedType = txType.replace(/_/g, " ");
  const formattedAmount = txAmount.toLocaleString(undefined, { minimumFractionDigits: 2 });

  const [summary, setSummary] = useState(`Failed ${formattedType} of KSh ${formattedAmount}`);
  const [description, setDescription] = useState(`Transaction ID: ${txId} failed.\n\nPlease investigate this issue.`);
  const [category, setCategory] = useState(txType === "LOAN_DISBURSEMENT" ? "LOAN_DELAY" : "TRANSACTION_DISPUTE");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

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

      if (res.ok) {
        setIsReported(true);
        setIsOpen(false);
        router.refresh();
      } else {
        alert("Failed to submit report. Please try again.");
      }
    } catch (error) {
      console.error(error);
      alert("An error occurred.");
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
                  <option value="TRANSACTION_DISPUTE">Transaction Dispute</option>
                  <option value="MPESA_FAILURE">M-Pesa / Financial Failure</option>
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


========== src/components/TriageFilters.tsx ==========
"use client";

import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";

export function TriageFilters({ activeCount, breachedCount }: { activeCount: number, breachedCount: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentFilter = searchParams.get("filter") || "all";
  
  const updateQuery = (query: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (query) {
      params.set("query", query);
    } else {
      params.delete("query");
    }
    router.push(pathname + "?" + params.toString());
  };

  return (
    <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-slate-700/50 pb-5 mb-6 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/incidents?filter=all"
          className={`font-medium px-4 py-2 rounded-xl text-xs transition-all ${
            currentFilter === "all" 
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/20" 
              : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
          }`}
        >
          All (Recent)
        </Link>
        <Link
          href="/incidents?filter=breached"
          className={`font-medium px-4 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${
            currentFilter === "breached" 
              ? "bg-red-600/20 text-red-400 border border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.2)]" 
              : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-red-500" /> Breached ({breachedCount})
        </Link>
      </div>

      {/* Search & Navigation Link */}
      <div className="flex items-center gap-3 w-full md:w-auto">
        <div className="relative w-full md:w-64">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Search active..."
            defaultValue={searchParams.get("query") || ""}
            onChange={(e) => updateQuery(e.target.value)}
            className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs pl-9 pr-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-full placeholder-slate-500 transition-all"
          />
        </div>

        {/* Direct Link to Archive Page */}
        <Link
          href="/incidents/archive"
          className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
        >
          <span>Historical Archive</span>
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M9 5l7 7-7 7"
            />
          </svg>
        </Link>
      </div>
    </div>
  );
}


========== src/components/SimulateFailureButton.tsx ==========
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";


export function SimulateFailureButton() {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const handleSimulate = async () => {
    setIsPending(true);
    try {
      const res = await fetch("/api/debug/simulate-failure", { method: "POST" });
      if (res.ok) {
        router.refresh(); // Refresh the ledger immediately
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsPending(false);
    }
  };

  if (process.env.NODE_ENV === "production") return null;

  return (
    <button
      onClick={handleSimulate}
      disabled={isPending}
      className="mt-4 text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 px-4 py-2 rounded-lg hover:bg-rose-500/20 transition-all disabled:opacity-50 flex items-center gap-2"
    >
      <span>⚡</span> Simulate FAILED Transactions
    </button>
  );
}


========== src/components/ActivityInput.tsx ==========
"use client";

import { useState, useTransition } from "react";
import { postCommentAction } from "@/app/(dashboard)/incidents/actions";

export function ActivityInput({ ticketId, contextRole = "ADMIN" }: { ticketId: string, contextRole?: "ADMIN" | "DEVELOPER" | "MEMBER" }) {
  const [content, setContent] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handlePost = async () => {
    if (!content.trim()) return;

    startTransition(async () => {
      await postCommentAction(ticketId, content, isPublic, contextRole);
      setContent("");
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handlePost();
    }
  };

  return (
    <div className="mt-4 pt-3 border-t border-slate-700/60 flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <label className="flex items-center gap-2 cursor-pointer group">
          <input 
            type="checkbox" 
            checked={isPublic} 
            onChange={(e) => setIsPublic(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800 text-blue-500 focus:ring-blue-500/50 focus:ring-offset-0 focus:ring-1"
          />
          <span className={`text-[10px] uppercase font-bold tracking-wider transition-colors ${isPublic ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-400'}`}>
            {isPublic ? 'Public Reply to Member' : 'Internal Note Only'}
          </span>
        </label>
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isPending}
          placeholder={isPublic ? "Write a message to the member..." : "Add internal resolution note..."}
          className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500 flex-1 placeholder-slate-500 disabled:opacity-50"
        />
      <button 
        onClick={handlePost}
        disabled={isPending || !content.trim()}
        className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center min-w-[60px]"
      >
        {isPending ? (
          <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        ) : (
          "Post"
        )}
      </button>
      </div>
    </div>
  );
}


========== src/components/TransactionLedger.tsx ==========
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


========== src/components/UtilityEngine.tsx ==========
"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";

interface UtilityEngineProps {
  withdrawableBalance: number;
  userPhone: string;
}

export default function UtilityEngine({ withdrawableBalance, userPhone }: UtilityEngineProps) {
  const router = useRouter();
  
  // State to track which module is active
  const [activeModule, setActiveModule] = useState<"UTILITIES" | "AIRTIME" | "P2P">("UTILITIES");
  const [isProcessing, setIsProcessing] = useState(false);

  // Form States - Utilities
  const [billerCode, setBillerCode] = useState("KPLC_PREPAID");
  const [accountIdentifier, setAccountIdentifier] = useState("");
  const [utilityAmount, setUtilityAmount] = useState("");

  // Form States - Airtime
  const [phoneNumber, setPhoneNumber] = useState(userPhone);
  const [airtimeAmount, setAirtimeAmount] = useState("");

  // Form States - P2P
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientData, setRecipientData] = useState<{ id: string; name: string } | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [p2pAmount, setP2pAmount] = useState("");

  // --- BUSINESS LOGIC HANDLERS ---

  const handlePayBill = async () => {
    if (!accountIdentifier || !utilityAmount) return toast.error("Please fill all fields");
    if (Number(utilityAmount) > withdrawableBalance) return toast.error("Insufficient withdrawable funds");
    
    setIsProcessing(true);
    const toastId = toast.loading(`Connecting to ${billerCode}...`);

    try {
      const res = await fetch("/api/utilities/paybill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountIdentifier, amount: Number(utilityAmount), billerCode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (data.transaction.metadata.generatedToken) {
        toast.success(`Token Generated: ${data.transaction.metadata.generatedToken}`, { id: toastId, duration: 8000 });
      } else {
        toast.success("Bill payment successful!", { id: toastId });
      }
      
      setAccountIdentifier("");
      setUtilityAmount("");
      router.refresh(); // Refresh to update balances
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBuyAirtime = async () => {
    if (!phoneNumber || !airtimeAmount) return toast.error("Please fill all fields");
    if (Number(airtimeAmount) > withdrawableBalance) return toast.error("Insufficient withdrawable funds");
    
    setIsProcessing(true);
    const toastId = toast.loading("Processing airtime purchase via Africa's Talking...");

    try {
      const res = await fetch("/api/utilities/airtime", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber, amount: Number(airtimeAmount), provider: "AFRICASTALKING" })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast.success("Airtime dispatched successfully!", { id: toastId });
      setPhoneNumber("");
      setAirtimeAmount("");
      router.refresh(); // Refresh to update balances
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLookup = async () => {
    if (!recipientEmail) return toast.error("Enter a recipient email");
    setIsLookingUp(true);
    const toastId = toast.loading("Securely locating SACCO member...");

    try {
      const res = await fetch("/api/utilities/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: recipientEmail })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setRecipientData(data);
      toast.success(`Member Verified: ${data.name}`, { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
      setRecipientData(null);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSendP2P = async () => {
    if (!recipientData || !p2pAmount) return toast.error("Please lookup member and enter amount");
    if (Number(p2pAmount) > withdrawableBalance) return toast.error("Insufficient withdrawable funds");
    
    setIsProcessing(true);
    const toastId = toast.loading(`Executing secure ACID transfer to ${recipientData.name}...`);

    try {
      const res = await fetch("/api/utilities/p2p", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: recipientData.id, amount: Number(p2pAmount), notes: "SACCO P2P Transfer" })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast.success(`Successfully sent Ksh ${p2pAmount} to ${recipientData.name}!`, { id: toastId });
      setRecipientData(null);
      setRecipientEmail("");
      setP2pAmount("");
      router.refresh(); // Refresh to update balances
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      
      {/* 4.1 The Liquidity Header */}
      <div className="bg-gradient-to-r from-blue-900/40 to-indigo-900/40 backdrop-blur-xl border border-blue-500/30 rounded-3xl p-8 shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between">
        <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
          <svg className="w-32 h-32 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        </div>
        
        <div className="z-10 text-center md:text-left mb-4 md:mb-0">
          <p className="text-sm font-bold text-blue-300 uppercase tracking-widest mb-1">Available Spend Balance</p>
          <h2 className="text-4xl md:text-5xl font-black text-white tracking-tight transition-all">
            Ksh {withdrawableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </h2>
          <p className="text-xs text-blue-200/70 mt-2">Funds available for immediate utility & peer-to-peer spending.</p>
        </div>
      </div>

      {/* 4.2 The Module Grid (Interactive Selectors) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Utilities */}
        <div 
          onClick={() => setActiveModule("UTILITIES")}
          className={`relative p-5 rounded-2xl border transition-all cursor-pointer flex items-center gap-4 ${
            activeModule === "UTILITIES" 
              ? "bg-slate-800/80 border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.3)]" 
              : "bg-slate-900/40 border-slate-700/50 hover:bg-slate-800/50"
          }`}
        >
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${activeModule === "UTILITIES" ? "bg-blue-500/20 text-blue-400" : "bg-slate-800 text-slate-400"}`}>
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
          </div>
          <div>
            <h3 className={`font-bold ${activeModule === "UTILITIES" ? "text-white" : "text-slate-300"}`}>Pay Bills</h3>
            <p className="text-xs text-slate-500">KPLC, Water & PayTV</p>
          </div>
        </div>

        {/* Card 2: Airtime */}
        <div 
          onClick={() => setActiveModule("AIRTIME")}
          className={`relative p-5 rounded-2xl border transition-all cursor-pointer flex items-center gap-4 ${
            activeModule === "AIRTIME" 
              ? "bg-slate-800/80 border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]" 
              : "bg-slate-900/40 border-slate-700/50 hover:bg-slate-800/50"
          }`}
        >
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${activeModule === "AIRTIME" ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-800 text-slate-400"}`}>
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
          </div>
          <div>
            <h3 className={`font-bold ${activeModule === "AIRTIME" ? "text-white" : "text-slate-300"}`}>Buy Airtime</h3>
            <p className="text-xs text-slate-500">Safaricom & Airtel</p>
          </div>
        </div>

        {/* Card 3: P2P Send */}
        <div 
          onClick={() => setActiveModule("P2P")}
          className={`relative p-5 rounded-2xl border transition-all cursor-pointer flex items-center gap-4 ${
            activeModule === "P2P" 
              ? "bg-slate-800/80 border-purple-500 shadow-[0_0_15px_rgba(168,85,247,0.3)]" 
              : "bg-slate-900/40 border-slate-700/50 hover:bg-slate-800/50"
          }`}
        >
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${activeModule === "P2P" ? "bg-purple-500/20 text-purple-400" : "bg-slate-800 text-slate-400"}`}>
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
          </div>
          <div>
            <h3 className={`font-bold ${activeModule === "P2P" ? "text-white" : "text-slate-300"}`}>Send Money</h3>
            <p className="text-xs text-slate-500">SACCO P2P Transfer</p>
          </div>
        </div>
      </div>

      {/* The Dynamic Interaction Panel */}
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 md:p-8 shadow-xl min-h-[300px] flex items-center justify-center relative overflow-hidden">
        
        {activeModule === "UTILITIES" && (
            <div className="w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500">
                <h3 className="text-xl font-bold text-white mb-6">Pay Utility Bill</h3>
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Select Biller</label>
                        <select 
                          value={billerCode}
                          onChange={(e) => setBillerCode(e.target.value)}
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        >
                            <option value="KPLC_PREPAID">KPLC Prepaid (Tokens)</option>
                            <option value="KPLC_POSTPAID">KPLC Postpaid</option>
                            <option value="NAIROBI_WATER">Nairobi Water</option>
                        </select>
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Account / Meter Number</label>
                        <input 
                          type="text" 
                          value={accountIdentifier}
                          onChange={(e) => setAccountIdentifier(e.target.value)}
                          placeholder="e.g. 1423321156" 
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Amount (Ksh)</label>
                        <input 
                          type="number" 
                          value={utilityAmount}
                          onChange={(e) => setUtilityAmount(e.target.value)}
                          placeholder="0.00" 
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                        />
                    </div>
                    <button 
                      onClick={handlePayBill}
                      disabled={isProcessing || Number(utilityAmount) > withdrawableBalance}
                      className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isProcessing ? "Processing..." : "Proceed to Pay"}
                    </button>
                    {Number(utilityAmount) > withdrawableBalance && (
                      <p className="text-xs text-red-400 text-center mt-2 animate-pulse">Amount exceeds available liquidity.</p>
                    )}
                </div>
            </div>
        )}

        {activeModule === "AIRTIME" && (
            <div className="w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500">
                <h3 className="text-xl font-bold text-white mb-6">Purchase Airtime</h3>
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Phone Number</label>
                        <input 
                          type="tel" 
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="07XX XXX XXX" 
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-emerald-500 outline-none transition-all" 
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Amount (Ksh)</label>
                        <input 
                          type="number" 
                          value={airtimeAmount}
                          onChange={(e) => setAirtimeAmount(e.target.value)}
                          placeholder="0.00" 
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-emerald-500 outline-none transition-all" 
                        />
                    </div>
                    <button 
                      onClick={handleBuyAirtime}
                      disabled={isProcessing || Number(airtimeAmount) > withdrawableBalance}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isProcessing ? "Processing..." : "Buy Airtime"}
                    </button>
                    {Number(airtimeAmount) > withdrawableBalance && (
                      <p className="text-xs text-red-400 text-center mt-2 animate-pulse">Amount exceeds available liquidity.</p>
                    )}
                </div>
            </div>
        )}

        {activeModule === "P2P" && (
            <div className="w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500">
                <h3 className="text-xl font-bold text-white mb-6">Send Money (P2P)</h3>
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Recipient Email</label>
                        <div className="flex gap-2">
                            <input 
                              type="email" 
                              value={recipientEmail}
                              onChange={(e) => {
                                setRecipientEmail(e.target.value);
                                setRecipientData(null); // Reset if they start typing a new email
                              }}
                              placeholder="member@sacco.com" 
                              className="flex-1 bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-purple-500 outline-none transition-all" 
                            />
                            <button 
                              onClick={handleLookup}
                              disabled={isLookingUp || !recipientEmail}
                              className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-3 rounded-xl font-semibold transition-colors disabled:opacity-50"
                            >
                                {isLookingUp ? "..." : "Lookup"}
                            </button>
                        </div>
                        {recipientData && (
                           <div className="mt-2 p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg flex items-center gap-3 animate-in fade-in zoom-in duration-300">
                              <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 font-bold">
                                 {recipientData.name.charAt(0)}
                              </div>
                              <div>
                                <p className="text-sm font-bold text-white">{recipientData.name}</p>
                                <p className="text-[10px] text-purple-300 uppercase tracking-widest">Verified Member</p>
                              </div>
                           </div>
                        )}
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-400 uppercase">Amount (Ksh)</label>
                        <input 
                          type="number" 
                          value={p2pAmount}
                          onChange={(e) => setP2pAmount(e.target.value)}
                          placeholder="0.00" 
                          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-purple-500 outline-none transition-all" 
                        />
                    </div>
                    <button 
                      onClick={handleSendP2P}
                      disabled={isProcessing || !recipientData || Number(p2pAmount) > withdrawableBalance}
                      className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isProcessing ? "Transferring..." : "Send Secure Funds"}
                    </button>
                    {Number(p2pAmount) > withdrawableBalance && (
                      <p className="text-xs text-red-400 text-center mt-2 animate-pulse">Amount exceeds available liquidity.</p>
                    )}
                </div>
            </div>
        )}

      </div>

    </div>
  );
}


========== src/components/DevSidebar.tsx ==========
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

// The Developer Sidebar is a dedicated navigation shell specifically for
// users with the DEVELOPER role. It is visually identical to the Admin Sidebar
// but contains a completely different set of navigation links, tailored
// to an engineer's workflow — API health, webhook logs, key management, and docs.
export default function DevSidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();

  const userName = session?.user?.name || "Developer";
  // We generate initials dynamically so the badge always reflects the real
  // developer's name, not a hardcoded placeholder.
  const nameParts = userName.trim().split(/\s+/);
  const userInitials = nameParts.length > 1 
    ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
    : userName.substring(0, 2).toUpperCase();

  // Each nav item is a plain JavaScript object with three properties:
  //   name    — the human-readable label shown next to the icon
  //   href    — the URL this link points to
  //   icon    — an inline SVG element (no external icon library dependency)
  //
  // We intentionally use an array of objects instead of hardcoding <Link> tags
  // directly, because it lets us .map() over them in a single clean loop below,
  // and makes adding/removing links trivially easy in the future.
  const navItems = [
    {
      name: "API Overview",
      href: "/developer",
      icon: (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18"
            strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Webhook Logs",
      href: "/developer/webhook-logs",
      icon: (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            d="M4 6h16M4 10h16M4 14h16M4 18h16"
            strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "My Tickets",
      href: "/developer/incidents",
      icon: (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
          />
        </svg>
      ),
    },
  ];

  return (
    // The <aside> tag is a semantic HTML5 landmark element.
    // Using <aside> instead of <div> communicates to screen readers and search
    // engines that this section is a secondary navigation panel, not main content.
    //
    // "fixed" positions the sidebar relative to the browser viewport, not the
    // document flow. This is what makes it "float" while the main content scrolls.
    //
    // left-4 top-4 bottom-4 creates a 16px (1rem) gap on all three sides,
    // giving the glassmorphism pill its floating appearance.
    //
    // "backdrop-blur-xl" applies a frosted-glass CSS blur effect to whatever
    // is rendered behind this element — this is the core of the glassmorphism style.
    //
    // The violet color accent (violet-600 instead of blue-600) is the ONE
    // deliberate visual difference from the Admin Sidebar. This lets a developer
    // glance at the screen and instantly know they are in the Developer Portal.
    <aside className="fixed left-4 top-4 bottom-4 w-64 rounded-3xl z-30 flex flex-col justify-between p-5 bg-white/60 backdrop-blur-xl border border-white shadow-[0_8px_30px_rgb(0,0,0,0.06)]">
      <div>
        {/* Brand Header: Same logo, same name, but the version badge now reads
            "DEV PORTAL" in violet instead of "ITSM v4.8" in blue.
            This acts as an instant visual confirmation of which portal you're in. */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="w-8 h-8 flex-shrink-0 flex items-center justify-center">
            {/* The SVG logo is identical to the Admin Sidebar — same paths, same fills.
                Brand consistency is critical: both portals feel like they belong
                to the same product even though they serve completely different users. */}
            <svg className="w-8 h-8 rounded-lg shadow-sm" fill="none" viewBox="0 0 161 164" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 0 C53.13 0 106.26 0 161 0 C161 54.12 161 108.24 161 164 C107.87 164 54.74 164 0 164 C0 109.88 0 55.76 0 0 Z" fill="#232A32" />
              <path d="M0 0 C2.3 1.01 2.3 1.01 4.66 2.41 ... Z" fill="#216AD9" transform="translate(82,11)" />
              <path d="M0 0 C0 3.3 0 6.6 0 10 ... Z" fill="#216BD9" transform="translate(69,16)" />
              <path d="M0 0 C4.4 0.79 5.87 2.05 8.5 5.62 ... Z" fill="#216AD8" transform="translate(79.5,51.375)" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-slate-900 font-bold tracking-tight text-base leading-none">
              SACCO Connect
            </span>
            <div className="mt-1">
              {/* The violet badge is the single most important UI signal.
                  It visually separates this portal from the Admin portal
                  without changing a single layout property. */}
              <span className="text-[10px] text-violet-600 bg-violet-50 border border-violet-200/60 px-1.5 py-0.5 rounded font-medium">
                DEV PORTAL
              </span>
            </div>
          </div>
        </div>

        {/* Navigation: We .map() over navItems to render each link.
            The isActive logic uses pathname from usePathname() to check
            which URL the user is currently on, then applies a different
            CSS class to that link to highlight it visually. */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems.map((item) => {
            // isActive needs special handling for the root "/developer" link.
            // Without special handling, "/developer" would also be considered
            // "active" when you're on "/developer/api-keys" (because it starts
            // with "/developer"). So we check:
            //   - For the exact root "/developer" path: only active if pathname
            //     is EXACTLY "/developer", not any sub-route.
            //   - For all other paths: active if pathname matches exactly OR
            //     starts with the href (e.g., "/developer/webhook-logs/123").
            const isActive =
              item.href === "/developer"
                ? pathname === "/developer"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    // Active state: a violet gradient background (vs blue in Admin).
                    // This reinforces the Developer Portal's visual identity.
                    ? "bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-md shadow-violet-500/30"
                    : "text-slate-500 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                <span className={isActive ? "text-white" : "text-slate-400"}>
                  {item.icon}
                </span>
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Profile Badge at the bottom.
          This links to the shared /profile page (same as Admin) because
          account settings are universal — both Admins and Developers
          manage their timezone and notification preferences from the same page.
          
          The violet ring on :active state matches the portal's color theme. */}
      <Link
        href="/developer/profile"
        className={`p-3 rounded-2xl bg-white/50 border border-white/80 shadow-sm flex items-center gap-3 transition-all hover:bg-white/80 ${
          pathname === "/developer/profile" || pathname.startsWith("/developer/profile/")
            ? "ring-2 ring-violet-500/40"
            : ""
        }`}
      >
        {/* The avatar gradient is also violet, maintaining full visual consistency
            throughout the entire Developer Portal experience. */}
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-sm select-none">
          {userInitials}
        </div>
        <div className="overflow-hidden">
          <span className="text-xs font-semibold text-slate-900 block truncate">
            {userName}
          </span>
          {/* The role badge is hardcoded to "DEVELOPER" here instead of
              reading dynamically from the session. This is intentional:
              the DevSidebar is ONLY ever rendered inside the Developer Portal
              layout, so we already know with 100% certainty who is looking at it. */}
          <span className="text-[11px] text-slate-500 block truncate">
            DEVELOPER
          </span>
        </div>
        <div
          className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white ml-auto flex-shrink-0 shadow-xs"
          title="Connected"
        />
      </Link>
    </aside>
  );
}


========== src/components/SlaTimer.tsx ==========
"use client";

import { useState, useEffect } from "react";

export function SlaTimer({ 
  slaBreachAt, 
  resolvedAt 
}: { 
  slaBreachAt: Date | null;
  resolvedAt: Date | null;
}) {
  const [timeLeft, setTimeLeft] = useState<string>("Calculating...");
  const [isBreached, setIsBreached] = useState(false);

  useEffect(() => {
    if (resolvedAt) {
      setTimeLeft("Resolved");
      setIsBreached(false);
      return;
    }

    if (!slaBreachAt) {
      setTimeLeft("No SLA");
      return;
    }

    const calculateTime = () => {
      const now = new Date().getTime();
      const deadline = new Date(slaBreachAt).getTime();
      const difference = deadline - now;

      if (difference <= 0) {
        setIsBreached(true);
        setTimeLeft("00:00:00 (Breached)");
        return;
      }

      setIsBreached(false);
      const hours = Math.floor((difference / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((difference / 1000 / 60) % 60);
      const seconds = Math.floor((difference / 1000) % 60);

      setTimeLeft(
        `${hours.toString().padStart(2, "0")}:${minutes
          .toString()
          .padStart(2, "0")}:${seconds.toString().padStart(2, "0")} remaining`
      );
    };

    calculateTime(); // Run immediately so it doesn't flash "Calculating..."
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [slaBreachAt, resolvedAt]);

  return (
    <span className={`font-mono font-bold ${isBreached ? 'text-red-400 animate-pulse' : 'text-amber-400'}`}>
      {timeLeft}
    </span>
  );
}


========== src/components/QuickTransactionHub.tsx ==========
"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";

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
  const [activeModal, setActiveModal] = useState<"DEPOSIT" | "WITHDRAW" | "REPAY" | "TRANSFER" | "BUY_SHARES" | null>(null);
  const [amount, setAmount] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  // Quick action buttons array for semantic iteration
  const actions = [
    {
      id: "DEPOSIT",
      title: "Deposit via M-Pesa",
      subtitle: "Instant STK Push",
      icon: (
        <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
        </svg>
      ),
      color: "border-emerald-500/50 hover:border-emerald-400/80 bg-emerald-500/10",
    },
    {
      id: "WITHDRAW",
      title: "M-Pesa Withdrawal",
      subtitle: "To registered number",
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
      subtitle: "Clear outstanding debt",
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
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path>
        </svg>
      ),
      color: "border-fuchsia-500/50 hover:border-fuchsia-400/80 bg-fuchsia-500/10",
    },
  ];

  const handleTransaction = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      toast.error("Please enter a valid amount.");
      return;
    }

    // Business Logic Gate
    if (activeModal === "WITHDRAW" && withdrawableBalance !== undefined && Number(amount) > withdrawableBalance) {
      toast.error("Insufficient withdrawable balance. Move funds from BOSA to FOSA first.");
      return;
    }
    if (activeModal === "TRANSFER" && Number(amount) > depositsBalance) {
      toast.error("Insufficient savings. Action blocked by SACCO policy.");
      return;
    }

    setIsProcessing(true);
    
    const loadingToast = toast.loading(
      activeModal === "TRANSFER" ? "Processing Transfer..." : 
      activeModal === "BUY_SHARES" ? "Buying Shares..." :
      "Initiating M-Pesa Request..."
    );
    
    try {
      const res = await fetch(`/api/transactions/${activeModal?.toLowerCase()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount) }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Transaction failed");
      }
      
      toast.success(
        activeModal === "WITHDRAW" ? "Withdrawal processed. Check your M-Pesa." : 
        activeModal === "TRANSFER" ? "Transfer complete. FOSA updated." :
        activeModal === "BUY_SHARES" ? "Share Capital increased successfully!" :
        "Please check your phone for the M-Pesa STK PIN prompt.",
        { id: loadingToast }
      );
      
      setActiveModal(null);
      setAmount("");
      
      // Auto-refresh the page data in the background so the ledger updates
      router.refresh();
    } catch (error: any) {
      toast.error(error.message || "Transaction failed to initiate. Support notified.", { id: loadingToast });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-white font-bold text-base tracking-tight">Quick Transaction Hub</h3>
          <p className="text-xs text-slate-400 mt-0.5">Move money instantly with M-Pesa integrations</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {actions.map((action) => (
          <button
            key={action.id}
            onClick={() => setActiveModal(action.id as any)}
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

      {/* Transaction Modal (Glassmorphism Styled) */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-600 rounded-3xl p-6 w-full max-w-sm shadow-2xl relative">
            <button 
              onClick={() => { setActiveModal(null); setAmount(""); }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            
            <h3 className="text-lg font-bold text-white mb-1">
              {actions.find(a => a.id === activeModal)?.title}
            </h3>
            <p className="text-xs text-slate-400 mb-6">
              {activeModal === "WITHDRAW" 
                ? `Available for withdrawal: Ksh ${withdrawableBalance?.toLocaleString() || "0.00"}`
                : "Enter amount to process."}
            </p>
            
            <div className="relative mb-6">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-semibold">Ksh</span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 pl-14 pr-4 text-white font-bold placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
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
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Processing...
                </>
              ) : (
                "Confirm & Trigger M-Pesa"
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


========== src/components/DividendDashboard.tsx ==========
"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";

interface DividendDashboardProps {
  history: any[];
  wallet: any;
  latestRates: any;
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

  const handleUpdatePreference = async (newPref: string) => {
    setPreference(newPref);
    setIsUpdating(true);
    
    // Optimistic UI Toast
    const toastId = toast.loading("Updating your automated payout routing...");

    try {
      const res = await fetch("/api/dividends/preference", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preference: newPref })
      });

      if (!res.ok) throw new Error("Failed to update preference");
      
      toast.success("Allocation routing updated successfully!", { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
      setPreference(initialPreference); // rollback on fail
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      {/* Module 1: The Historical Tracker (Visual Dashboard) */}
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl">
        <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"></path></svg>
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
                  <div className="w-28 text-xs text-slate-400 font-medium text-right">Shares ({(yr.shareCapitalRate * 100).toFixed(1)}%)</div>
                  <div className="flex-1 bg-slate-800 rounded-full h-3 overflow-hidden">
                    <div 
                      className="bg-indigo-500 h-full rounded-full transition-all duration-1000" 
                      style={{ width: `${(yr.shareCapitalRate * 100) * 5}%` }} 
                    />
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <div className="w-28 text-xs text-slate-400 font-medium text-right">Deposits ({(yr.depositInterestRate * 100).toFixed(1)}%)</div>
                  <div className="flex-1 bg-slate-800 rounded-full h-3 overflow-hidden">
                    <div 
                      className="bg-emerald-500 h-full rounded-full transition-all duration-1000" 
                      style={{ width: `${(yr.depositInterestRate * 100) * 5}%` }} 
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
            <svg className="w-24 h-24 text-indigo-500" fill="currentColor" viewBox="0 0 20 20"><path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z"></path></svg>
          </div>
          <p className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-1">Projected Dividend</p>
          <p className="text-3xl font-extrabold text-indigo-400">Ksh {projectedShareDividend.toLocaleString()}</p>
          <p className="text-xs text-slate-500 mt-2 font-medium">Current Shares (Ksh {wallet.shareCapitalBalance.toLocaleString()}) × {(latestRates.shareCapitalRate * 100).toFixed(1)}%</p>
        </div>

        <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
             <svg className="w-24 h-24 text-emerald-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd"></path></svg>
          </div>
          <p className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-1">Projected Interest</p>
          <p className="text-3xl font-extrabold text-emerald-400">Ksh {projectedDepositInterest.toLocaleString()}</p>
          <p className="text-xs text-slate-500 mt-2 font-medium">Main Savings (Ksh {wallet.depositsBalance.toLocaleString()}) × {(latestRates.depositInterestRate * 100).toFixed(1)}%</p>
        </div>

        <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-600 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-center">
          <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
          <p className="text-sm font-bold text-slate-300 uppercase tracking-wide mb-1 relative z-10">Total Expected Payout</p>
          <p className="text-4xl font-black text-white relative z-10">Ksh {totalPayout.toLocaleString()}</p>
          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-bold uppercase tracking-wider w-max relative z-10">
            <span>FY {latestRates.financialYear} Forecast</span>
          </div>
        </div>
      </div>

      {/* Module 3: The Dividend Allocation Selector */}
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 md:p-8 shadow-xl">
        <div className="mb-8 text-center max-w-2xl mx-auto">
          <h2 className="text-2xl font-bold text-white mb-2">Automated Allocation Selector</h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            Decide exactly how your <strong className="text-white">Ksh {totalPayout.toLocaleString()}</strong> annual payout should be routed when the SACCO executes the end-of-year distribution.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
                  <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                </div>
              </div>
            )}
            <div className={`w-12 h-12 rounded-full mb-4 flex items-center justify-center transition-colors ${preference === "REINVEST_SHARES" ? "bg-indigo-500/20 text-indigo-400" : "bg-slate-700/50 text-slate-400"}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
            </div>
            <h4 className={`text-lg font-bold mb-1 transition-colors ${preference === "REINVEST_SHARES" ? "text-indigo-400" : "text-white"}`}>Option A</h4>
            <h5 className="font-semibold text-slate-200 mb-3">Reinvest into Shares</h5>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Capitalize your dividends to increase your core SACCO ownership equity.
            </p>
            <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-3">
              <p className="text-xs font-semibold text-indigo-300">Financial Effect:</p>
              <p className="text-[11px] text-indigo-200/70 mt-1 leading-relaxed">Next year, your 12% dividend will be calculated against a larger share base.</p>
            </div>
          </div>

          {/* Option B: M-Pesa Cash */}
          <div 
            onClick={() => handleUpdatePreference("PAYOUT_MPESA")}
            className={`relative p-6 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
              preference === "PAYOUT_MPESA" 
                ? "bg-green-500/10 border-green-500 shadow-[0_0_20px_rgba(34,197,94,0.2)]" 
                : "bg-slate-800/40 border-slate-700/50 hover:bg-slate-800/80 hover:border-slate-600"
            }`}
          >
            {preference === "PAYOUT_MPESA" && (
              <div className="absolute top-4 right-4">
                <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                  <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                </div>
              </div>
            )}
            <div className={`w-12 h-12 rounded-full mb-4 flex items-center justify-center transition-colors ${preference === "PAYOUT_MPESA" ? "bg-green-500/20 text-green-400" : "bg-slate-700/50 text-slate-400"}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
            </div>
            <h4 className={`text-lg font-bold mb-1 transition-colors ${preference === "PAYOUT_MPESA" ? "text-green-400" : "text-white"}`}>Option B</h4>
            <h5 className="font-semibold text-slate-200 mb-3">M-Pesa Wallet</h5>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Payout directly to your registered mobile phone number.
            </p>
            <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3">
              <p className="text-xs font-semibold text-green-300">Financial Effect:</p>
              <p className="text-[11px] text-green-200/70 mt-1 leading-relaxed">Immediate Ksh {totalPayout.toLocaleString()} cash liquidity sent directly to your M-Pesa via automated API.</p>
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
                  <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                </div>
              </div>
            )}
            <div className={`w-12 h-12 rounded-full mb-4 flex items-center justify-center transition-colors ${preference === "DEPOSIT_SAVINGS" ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-700/50 text-slate-400"}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            </div>
            <h4 className={`text-lg font-bold mb-1 transition-colors ${preference === "DEPOSIT_SAVINGS" ? "text-emerald-400" : "text-white"}`}>Option C</h4>
            <h5 className="font-semibold text-slate-200 mb-3">Main Savings</h5>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Move funds into your Non-Withdrawable Savings balance.
            </p>
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
              <p className="text-xs font-semibold text-emerald-300">Financial Effect:</p>
              <p className="text-[11px] text-emerald-200/70 mt-1 leading-relaxed">Triggers the 3x Multiplier Rule. Instantly boosts your loan borrowing power by +Ksh {(totalPayout * 3).toLocaleString()}.</p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}


========== src/components/Providers.tsx ==========
"use client";

import { SessionProvider } from "next-auth/react";
import { usePathname } from "next/navigation";

export default function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  
  let basePath = "/api/auth/admin"; 
  if (pathname.startsWith("/member/") || pathname === "/member") {
    basePath = "/api/auth/member";
  } else if (pathname.startsWith("/developer/") || pathname === "/developer") {
    basePath = "/api/auth/dev";
  }

  return (
    <SessionProvider key={basePath} basePath={basePath}>
      {children}
    </SessionProvider>
  );
}


========== src/components/ArchiveFilters.tsx ==========
"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";

interface Vendor {
  id: string;
  name: string;
}

export function ArchiveFilters({ vendors }: { vendors: Vendor[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // This powerful hook mathematically updates the URL based on user input
  const updateQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      
      // If they select "all" or clear the input, remove the parameter from the URL
      if (value === "all" || value.trim() === "") {
        params.delete(name);
      } else {
        params.set(name, value);
      }
      
      // Always reset to page 1 when a filter changes so they don't get stuck on an empty page
      params.delete("page");
      
      // Push the new URL instantly without fully reloading the page!
      router.push(pathname + "?" + params.toString());
    },
    [searchParams, pathname, router]
  );

  const resetFilters = () => {
    router.push(pathname); // Clear all search params
  };

  return (
    <section className="bg-slate-900/60 border border-slate-700/50 rounded-2xl p-4 shadow-inner flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
          <svg
            className="w-4 h-4 text-blue-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
            />
          </svg>
          Archive Query &amp; Search Matrix
        </span>
        <button
          onClick={resetFilters}
          type="button"
          className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors font-semibold"
        >
          Reset All Filters
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {/* Search Keyword */}
        <div className="flex flex-col gap-1.5 col-span-1 sm:col-span-2 lg:col-span-1">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Search Query
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Search summary..."
              defaultValue={searchParams.get("query")?.toString() || ""}
              onChange={(e) => updateQueryString("query", e.target.value)}
              className="w-full bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-all"
            />
          </div>
        </div>

        {/* Vendor Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Vendor / Gateway
          </label>
          <select 
            value={searchParams.get("vendorId") || "all"}
            onChange={(e) => updateQueryString("vendorId", e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all"
          >
            <option value="all">All Vendors</option>
            {vendors.map(vendor => (
              <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
            ))}
          </select>
        </div>

        {/* Severity Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Severity Level
          </label>
          <select 
            value={searchParams.get("severity") || "all"}
            onChange={(e) => updateQueryString("severity", e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all"
          >
            <option value="all">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </div>

        {/* Resolution Status Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Resolution Type
          </label>
          <select 
            value={searchParams.get("status") || "all"}
            onChange={(e) => updateQueryString("status", e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all"
          >
            <option value="all">All Statuses</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed / Archived</option>
          </select>
        </div>
      </div>
    </section>
  );
}


========== src/components/TicketNotFound.tsx ==========
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function TicketNotFound() {
  const router = useRouter();
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    // Animate the progress bar down to 0 over 3 seconds
    const interval = setInterval(() => {
      setProgress((prev) => Math.max(0, prev - (100 / (3000 / 50))));
    }, 50);

    // Redirect to the main dashboard after 3 seconds
    const timeout = setTimeout(() => {
      router.push("/incidents");
    }, 3000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] w-full font-mono">
      <div className="bg-slate-800/80 backdrop-blur-xl border border-red-500/30 p-8 rounded-3xl shadow-[0_0_40px_rgba(239,68,68,0.15)] flex flex-col items-center max-w-md text-center transform transition-all animate-in fade-in zoom-in duration-500">
        <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-6 border border-red-500/20">
          <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Incident Not Found</h2>
        <p className="text-sm text-slate-400 mb-8">
          The ticket you are looking for does not exist or has been permanently archived. Redirecting to the command center...
        </p>
        
        {/* Animated Progress Bar */}
        <div className="w-full bg-slate-700/50 rounded-full h-1.5 overflow-hidden">
          <div 
            className="bg-red-500 h-full rounded-full transition-all duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}


========== src/components/NewTicketModal.tsx ==========
"use client";

import { useState } from "react";

interface NewTicketModalProps {
    isOpen: boolean;
    onClose: () => void;
    vendors: { id: string; name: string }[];
}

export default function NewTicketModal({
    isOpen,
    onClose,
    vendors,
}: NewTicketModalProps) {
    const [severity, setSeverity] = useState<"LOW" | "MEDIUM" | "CRITICAL">("CRITICAL");
    const [summary, setSummary] = useState("");
    const [description, setDescription] = useState("");
    const [selectedVendor, setSelectedVendor] = useState(vendors[0]?.id || "");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");


    const handleSubmit = async () => {
        setIsSubmitting(true);
        setError("");
        try {
            const res = await fetch("/api/tickets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    vendorId: selectedVendor,
                    severity,
                    summary,
                    description,
                }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || "Failed to create ticket");
            }
            // Reset form and close modal on success
            setSeverity("CRITICAL");
            setSummary("");
            setDescription("");
            setSelectedVendor(vendors[0]?.id || "");
            onClose();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Something went wrong");
        } finally {
            setIsSubmitting(false);
        }
    };


    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50 flex items-center justify-center p-6">


            <div className="bg-slate-900/90 backdrop-blur-2xl border border-slate-700/60 rounded-3xl p-8 shadow-2xl max-w-xl w-full relative overflow-x-hidden overflow-y-auto max-h-[90%] my-auto font-mono no-scrollbar">



                {/* Glow orb */}
                <div className="bg-blue-600/10 blur-[80px] absolute -top-12 -right-12 w-64 h-64 pointer-events-none rounded-full" />

                {/* Modal Header */}
                <div className="flex items-center justify-between relative z-10">
                    <div>
                        <h2 className="text-white text-xl font-bold tracking-tight leading-snug">
                            Initialize Support Ticket
                        </h2>
                        <p className="text-slate-400 text-xs mt-1">
                            Route incident directly to verified vendor engineers with automated SLA tracking.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close modal"
                        className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition focus:outline-none"
                        type="button"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                        </svg>
                    </button>
                </div>

                {/* Form Body */}
                <form className="mt-6 space-y-4 relative z-10" onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Affected System / Integration
                        </label>
                        <select
                            value={selectedVendor}
                            onChange={(e) => setSelectedVendor(e.target.value)}
                            className="bg-slate-800/80 border border-slate-600/50 text-slate-200 rounded-xl p-3 w-full text-sm focus:outline-none focus:border-blue-500"
                        >
                            {vendors.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {v.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Severity Level
                        </label>
                        <div className="grid grid-cols-3 gap-3">
                            <button
                                type="button"
                                onClick={() => setSeverity("LOW")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-semibold text-center transition ${severity === "LOW"
                                    ? "border border-blue-500 bg-blue-500/20 text-blue-300"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400 hover:border-slate-500"
                                    }`}
                            >
                                LOW
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeverity("MEDIUM")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-semibold text-center transition ${severity === "MEDIUM"
                                    ? "border border-amber-500 bg-amber-500/20 text-amber-300"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400 hover:border-amber-500/40"
                                    }`}
                            >
                                MEDIUM
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeverity("CRITICAL")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5 transition ${severity === "CRITICAL"
                                    ? "border border-red-500 bg-red-500/20 text-red-300 ring-2 ring-red-500/30"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400"
                                    }`}
                            >
                                <span>●</span> CRITICAL
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Incident Summary
                        </label>
                        <input
                            type="text"
                            value={summary}
                            onChange={(e) => setSummary(e.target.value)}
                            className="bg-slate-800/80 border border-slate-600/50 text-slate-200 rounded-xl p-3 w-full text-sm placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                            placeholder="e.g., API Gateway timeout during bulk disbursement"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Error Logs / Description
                        </label>
                        <textarea
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="bg-slate-800/80 border border-slate-600/50 text-slate-200 rounded-xl p-3 w-full text-sm placeholder:text-slate-500 focus:outline-none focus:border-blue-500 h-24 resize-none font-mono"
                            placeholder="Paste stack trace or describe operational impact..."
                        />
                    </div>
                    {error && (
                        <p className="text-red-400 text-xs mt-2">{error}</p>
                    )}

                    <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 mt-6">
                        <button
                            type="button"
                            onClick={onClose}
                            className="bg-slate-800 text-slate-300 px-5 py-3 rounded-xl hover:bg-slate-700 transition text-sm font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-blue-600/30 flex items-center gap-2 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path d="M13 10V3L4 14h7v7l9-11h-7z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                            </svg>
                            {isSubmitting ? "Submitting..." : "Route & Start SLA Timer"}
                        </button>

                    </div>
                </form>
            </div>
        </div>
    );
}

========== src/components/MemberSidebar.tsx ==========
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

export default function MemberSidebar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  
  const userRole = (session?.user as any)?.role || "MEMBER";
  // Avoid flashing "Guest User" when NextAuth is still loading the session from the server
  const userName = status === "loading" ? "Loading..." : session?.user?.name || (session?.user as any)?.email?.split('@')[0] || "Guest User";
  
  const nameParts = userName.trim().split(/\s+/);
  const userInitials = status === "loading" 
    ? "..." 
    : nameParts.length > 1 
      ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
      : userName.substring(0, 2).toUpperCase();

  const navItems = [
    {
      name: "Dashboard",
      href: "/member",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Transactions",
      href: "/member/transactions",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
    },
    {
      name: "Loans",
      href: "/member/loans",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z"
          />
        </svg>
      ),
    },
    {
      name: "Dividends",
      href: "/member/dividends",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      name: "Utilities & Bills",
      href: "/member/utilities",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
    },
    {
      name: "My Requests",
      href: "/member/requests",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    }
  ];

  return (
    <aside className="fixed left-0 md:left-4 top-0 md:top-4 bottom-0 md:bottom-4 w-64 md:rounded-3xl z-30 flex flex-col justify-between p-5 bg-white/60 backdrop-blur-xl border-r md:border border-white shadow-[0_8px_30px_rgb(0,0,0,0.06)] transform transition-transform duration-300 -translate-x-full md:translate-x-0">
      <div>
        {/* Brand & Version Header */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="w-8 h-8 flex-shrink-0 flex items-center justify-center">
            <svg
              className="w-8 h-8 rounded-lg shadow-sm"
              fill="none"
              viewBox="0 0 161 164"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0 C53.13 0 106.26 0 161 0 C161 54.12 161 108.24 161 164 C107.87 164 54.74 164 0 164 C0 109.88 0 55.76 0 0 Z"
                fill="#232A32"
              />
              <path
                d="M0 0 C2.3 1.01 2.3 1.01 4.66 2.41 ... Z"
                fill="#216AD9"
                transform="translate(82,11)"
              />
              <path
                d="M0 0 C0 3.3 0 6.6 0 10 ... Z"
                fill="#216BD9"
                transform="translate(69,16)"
              />
              <path
                d="M0 0 C4.4 0.79 5.87 2.05 8.5 5.62 ... Z"
                fill="#216AD8"
                transform="translate(79.5,51.375)"
              />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-slate-900 font-bold tracking-tight text-base leading-none">
              SACCO Connect
            </span>
            <div className="mt-1">
              <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded font-medium">
                MEMBER PORTAL
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Link List */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems.map((item) => {
            const isActive =
              item.href === "/member"
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-500/30 font-medium"
                    : "text-slate-500 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                <span className={isActive ? "text-white" : "text-slate-400"}>
                  {item.icon}
                </span>
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Profile Badge */}
      <Link href="/member/profile" className="p-3 rounded-2xl bg-white/50 border border-white/80 shadow-sm flex items-center gap-3 transition-all hover:bg-white/80 hover:shadow-md cursor-pointer group">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm select-none group-hover:scale-105 transition-transform">
          {userInitials}
        </div>
        <div className="overflow-hidden flex-1">
          <span className="text-xs font-semibold text-slate-900 block truncate group-hover:text-blue-600 transition-colors">
            {userName}
          </span>
          <span className="text-[11px] text-slate-500 block truncate">
            {userRole}
          </span>
        </div>
        <div
          className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white ml-auto flex-shrink-0 shadow-xs"
          title="Connected"
        />
      </Link>
    </aside>
  );
}


========== src/components/MttrChart.tsx ==========
"use client";

import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

interface MttrChartProps {
  data: {
    day: string;
    mttr: number;
  }[];
}

export default function MttrChart({ data }: MttrChartProps) {
  return (
    <div className="flex-1 w-full mt-auto h-40 bg-slate-900/60 rounded-xl overflow-hidden border border-slate-700/50 p-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
          <XAxis 
            dataKey="day" 
            stroke="#64748b" 
            fontSize={10} 
            tickLine={false} 
            axisLine={false}
            tickMargin={10}
          />
          <YAxis 
            stroke="#64748b" 
            fontSize={10} 
            tickLine={false} 
            axisLine={false} 
            tickFormatter={(value) => `${value}m`}
          />
          <Tooltip 
            contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
            itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
            labelStyle={{ color: '#94a3b8', marginBottom: '4px' }}
            cursor={{ stroke: '#334155', strokeWidth: 1, strokeDasharray: '4 4' }}
            formatter={(value: any) => [`${value}m`, 'MTTR']}
          />
          <Line 
            type="monotone" 
            dataKey="mttr" 
            stroke="#10b981" 
            strokeWidth={3} 
            dot={{ r: 4, fill: '#10b981', strokeWidth: 0 }}
            activeDot={{ r: 6, fill: '#fff', stroke: '#10b981', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}


========== src/proxy.ts ==========
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

// This function intercepts EVERY request before the page loads
export default async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const cookiePrefix = process.env.NODE_ENV === "production" ? "__Secure-" : "";

  // 1. The "ADMIN" Firewall
  // Completely seals off the Operations Dashboard from Developers and Members
  const isAdminRoute = 
    path === "/" || 
    path.startsWith("/analytics") || 
    path.startsWith("/compliance") || 
    path.startsWith("/incidents") || 
    path.startsWith("/vendor-slas") || 
    path.startsWith("/profile");

  if (isAdminRoute) {
    const token = await getToken({ req, cookieName: `${cookiePrefix}sacco-admin-token`, secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026" });
    if (!token || token.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/login?error=unauthorized_admin", req.url));
    }
  }

  // 2. The "DEVELOPER" Portal Firewall
  if (path.startsWith("/developer")) {
    const token = await getToken({ req, cookieName: `${cookiePrefix}sacco-dev-token`, secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026" });
    if (!token || token.role !== "DEVELOPER") {
      return NextResponse.redirect(new URL("/login?error=unauthorized_dev", req.url));
    }
  }
  
  // 3. The "MEMBER" Portal Firewall
  if (path.startsWith("/member")) {
    const token = await getToken({ req, cookieName: `${cookiePrefix}sacco-member-token`, secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026" });
    if (!token || token.role !== "MEMBER") {
       return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  // If they pass all checks, allow the request to proceed to the page
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/analytics/:path*",
    "/compliance/:path*",
    "/incidents/:path*",
    "/vendor-slas/:path*",
    "/profile/:path*",
    "/developer/:path*",
    "/member/:path*"
  ],
};


========== src/lib/vendors/cbs.ts ==========
import { prisma } from "@/lib/prisma";

export async function cbsHealthProbe(): Promise<{ statusCode: number, latencyMs: number }> {
    const startTime = performance.now();
    let statusCode = 200;

    try {
        // Semi-real health check: verify the internal PostgreSQL database is actually reachable
        await prisma.$queryRaw`SELECT 1`;
    } catch (error) {
        console.error("❌ CBS Health Probe Failed:", error);
        statusCode = 503; // Service Unavailable
    }

    const endTime = performance.now();
    const latencyMs = Math.floor(endTime - startTime);

    return { statusCode, latencyMs };
}


========== src/lib/vendors/safaricom.ts ==========
export async function safaricomHealthProbe(): Promise<{ statusCode: number, latencyMs: number }> {
    const consumerKey = process.env.SAFARICOM_DARAJA_CONSUMER_KEY;
    const consumerSecret = process.env.SAFARICOM_DARAJA_CONSUMER_SECRET;

    if (!consumerKey || !consumerSecret) {
        console.warn("⚠️ Safaricom Daraja credentials missing. Simulating 503.");
        return { statusCode: 503, latencyMs: 0 };
    }

    const authString = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const authUrl = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials";

    const startTime = performance.now();
    let statusCode = 200;

    try {
        const response = await fetch(authUrl, {
            method: "GET",
            headers: {
                "Authorization": `Basic ${authString}`,
                "Accept": "application/json"
            },
            signal: AbortSignal.timeout(5000), // 5 second strict timeout
            cache: 'no-store'
        });

        statusCode = response.status;
    } catch (error) {
        console.error("❌ Safaricom Health Probe Failed:", error);
        statusCode = 504; // Gateway Timeout
    }

    const endTime = performance.now();
    const latencyMs = Math.floor(endTime - startTime);

    return { statusCode, latencyMs };
}

export async function getDarajaToken(): Promise<string> {
    const consumerKey = process.env.SAFARICOM_DARAJA_CONSUMER_KEY;
    const consumerSecret = process.env.SAFARICOM_DARAJA_CONSUMER_SECRET;

    if (!consumerKey || !consumerSecret) {
        throw new Error("Daraja credentials missing in .env");
    }

    const authString = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const authUrl = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials";

    const response = await fetch(authUrl, {
        method: "GET",
        headers: {
            "Authorization": `Basic ${authString}`,
            "Accept": "application/json"
        },
        cache: 'no-store'
    });

    if (!response.ok) {
        throw new Error(`Failed to generate token: ${response.statusText}`);
    }

    const data = await response.json();
    return data.access_token;
}

export async function triggerStkPush(phoneNumber: string, amount: number, transactionId: string) {
    const token = await getDarajaToken();
    const shortcode = process.env.SAFARICOM_DARAJA_SHORTCODE;
    const passkey = process.env.SAFARICOM_DARAJA_PASSKEY;
    const ngrokUrl = process.env.NGROK_URL;

    if (!shortcode || !passkey || !ngrokUrl) {
        throw new Error("Missing Shortcode, Passkey, or NGROK_URL in .env");
    }

    // Clean phone number
    let formattedPhone = phoneNumber.replace(/[^0-9]/g, "");
    if (formattedPhone.startsWith("0")) {
        formattedPhone = "254" + formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("+")) {
        formattedPhone = formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("7") || formattedPhone.startsWith("1")) {
        formattedPhone = "254" + formattedPhone;
    }

    // Create Daraja password
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    const payload = {
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.floor(amount), // Safaricom only takes integers
        PartyA: formattedPhone,
        PartyB: shortcode,
        PhoneNumber: formattedPhone,
        CallBackURL: `${ngrokUrl}/api/mpesa/callback`,
        AccountReference: transactionId.substring(0, 12),
        TransactionDesc: "SACCO Connect"
    };

    const response = await fetch("https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (!response.ok || data.errorMessage) {
        throw new Error(data.errorMessage || "STK Push failed");
    }

    return data;
}

export async function triggerB2CWithdrawal(phoneNumber: string, amount: number, transactionId: string) {
    const token = await getDarajaToken();
    const shortcode = process.env.SAFARICOM_DARAJA_SHORTCODE;
    const ngrokUrl = process.env.NGROK_URL;

    // The InitiatorName and SecurityCredential are required for B2C
    const initiatorName = process.env.SAFARICOM_DARAJA_INITIATOR || "testapi";
    const securityCredential = process.env.SAFARICOM_DARAJA_SECURITY_CREDENTIAL || "test_credential";

    if (!shortcode || !ngrokUrl) {
        throw new Error("Missing Shortcode or NGROK_URL in .env");
    }

    // Clean phone number
    let formattedPhone = phoneNumber.replace(/[^0-9]/g, "");
    if (formattedPhone.startsWith("0")) {
        formattedPhone = "254" + formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("+")) {
        formattedPhone = formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("7") || formattedPhone.startsWith("1")) {
        formattedPhone = "254" + formattedPhone;
    }

    const payload = {
        InitiatorName: initiatorName,
        SecurityCredential: securityCredential,
        CommandID: "BusinessPayment",
        Amount: Math.floor(amount),
        PartyA: shortcode,
        PartyB: formattedPhone,
        Remarks: "SACCO FOSA Withdrawal",
        QueueTimeOutURL: `${ngrokUrl}/api/webhooks/mpesa/b2c/timeout`,
        ResultURL: `${ngrokUrl}/api/webhooks/mpesa/b2c/result`,
        Occasion: transactionId.substring(0, 12)
    };

    const response = await fetch("https://sandbox.safaricom.co.ke/mpesa/b2c/v3/paymentrequest", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (!response.ok || data.errorMessage) {
        throw new Error(data.errorMessage || "B2C request failed");
    }

    return data;
}


========== src/lib/vendors/africastalking.ts ==========
export async function africastalkingHealthProbe(): Promise<{ statusCode: number, latencyMs: number }> {
    const apiKey = process.env.AFRICAS_TALKING_API_KEY;
    const username = process.env.AFRICAS_TALKING_USERNAME || "sandbox";

    if (!apiKey) {
        console.warn("⚠️ Africa's Talking API Key missing. Simulating 503.");
        return { statusCode: 503, latencyMs: 0 };
    }

    // We probe the Application Data endpoint to verify the AT infrastructure is responsive
    const targetUrl = `https://api.sandbox.africastalking.com/version1/user?username=${username}`;

    const startTime = performance.now();
    let statusCode = 200;

    try {
        const response = await fetch(targetUrl, {
            method: "GET",
            headers: {
                "apiKey": apiKey,
                "Accept": "application/json"
            },
            signal: AbortSignal.timeout(5000), // 5 second strict timeout
            cache: 'no-store'
        });

        statusCode = response.status;
    } catch (error) {
        console.error("❌ Africa's Talking Health Probe Failed:", error);
        statusCode = 504; // Gateway Timeout
    }

    const endTime = performance.now();
    const latencyMs = Math.floor(endTime - startTime);

    return { statusCode, latencyMs };
}

export async function sendSMS(to: string, message: string) {
    const apiKey = process.env.AFRICAS_TALKING_API_KEY;
    const username = process.env.AFRICAS_TALKING_USERNAME || "sandbox";

    if (!apiKey) {
        console.warn("⚠️ Africa's Talking API Key missing. Skipping SMS.");
        return;
    }

    const url = "https://api.sandbox.africastalking.com/version1/messaging";
    
    const params = new URLSearchParams({
        username,
        to,
        message
    });

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "apiKey": apiKey,
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json"
            },
            body: params.toString()
        });

        if (!response.ok) {
            console.error("Africa's Talking SMS failed:", await response.text());
        } else {
            console.log(`[SMS Sent] Successfully dispatched to ${to}`);
        }
    } catch (error) {
        console.error("Africa's Talking SMS threw an error:", error);
    }
}



========== src/lib/auth.ts ==========
import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

// Helper function to create role-specific NextAuth instances
const createAuthOptions = (targetRole: string, cookieName: string): NextAuthOptions => ({
  providers: [
    CredentialsProvider({
      name: "SACCO Secure Login",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "name@email.com" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing email or password");
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email }
        });

        if (!user) {
          throw new Error("Invalid email or password");
        }

        const isValidPassword = await bcrypt.compare(credentials.password, user.password);

        if (!isValidPassword) {
          throw new Error("Invalid email or password");
        }

        // Enforce role separation!
        if (user.role !== targetRole) {
          throw new Error(`Unauthorized: You do not have ${targetRole} privileges.`);
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phoneNumber: user.phoneNumber,
        };
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role;
        token.id = user.id;
        token.phoneNumber = (user as any).phoneNumber;
        token.name = user.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).id = token.id;
        (session.user as any).phoneNumber = token.phoneNumber;
        session.user.name = token.name;
      }
      return session;
    }
  },
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026",
  pages: {
    signIn: "/login",
  },
  cookies: {
    sessionToken: {
      name: cookieName,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      }
    }
  }
});

const cookiePrefix = process.env.NODE_ENV === "production" ? "__Secure-" : "";

// Export the 3 distinct configs
export const adminAuthOptions = createAuthOptions("ADMIN", `${cookiePrefix}sacco-admin-token`);
export const devAuthOptions = createAuthOptions("DEVELOPER", `${cookiePrefix}sacco-dev-token`);
export const memberAuthOptions = createAuthOptions("MEMBER", `${cookiePrefix}sacco-member-token`);

// Export a generic authOptions that just defaults to ADMIN, for backwards compatibility
// during the transition, though we will update all routes.
export const authOptions = adminAuthOptions;


========== src/lib/utils.ts ==========
export function formatKsh(num: number | undefined | null): string {
  if (num === undefined || num === null) return "Ksh 0.00";
  return `Ksh ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}


========== src/lib/prisma.ts ==========
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

========== src/lib/fetcher.ts ==========
export const fetcher = (url: string) => fetch(url).then((res) => res.json());


========== src/lib/ticket-routing.ts ==========
export const CATEGORY_SEVERITY_MAP: Record<string, string> = {
  "MPESA_FAILURE":          "CRITICAL",   // 1-hour SLA
  "TRANSACTION_DISPUTE":    "CRITICAL",   // 1-hour SLA
  "UTILITY_NOT_RECEIVED":   "HIGH",       // 4-hour SLA
  "AIRTIME_NOT_RECEIVED":   "HIGH",       // 4-hour SLA
  "LOAN_DELAY":             "MEDIUM",     // Business day SLA
  "ACCOUNT_ISSUE":          "MEDIUM",     // Business day SLA
  "GENERAL":                "LOW",        // Best effort
};

export function deriveSeverity(category: string | null | undefined): string {
  if (!category) return "MEDIUM";
  return CATEGORY_SEVERITY_MAP[category] || "MEDIUM";
}

export function deriveSlaDeadline(severity: string): Date {
  const now = new Date();
  const hours: Record<string, number> = { CRITICAL: 1, HIGH: 4, MEDIUM: 24, LOW: 72 };
  return new Date(now.getTime() + (hours[severity] || 24) * 60 * 60 * 1000);
}


========== src/app/(auth)/signup/page.tsx ==========
"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, phoneNumber }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create account");
      }

      router.push("/login?success=account_created");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-[#0d1321] text-[#dde2f6] min-h-screen flex flex-col items-center justify-center font-mono" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <main className="w-full flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-[#0d1321]">
        <div className="flex flex-col w-full max-w-7xl mx-auto overflow-hidden rounded-xl shadow-2xl bg-[#080e1c]">
          <div className="flex flex-col lg:flex-row w-full">
            
            {/* Left Side: 40% Width (Mesh Gradient & Brand Identity) */}
            <div className="relative w-full lg:w-[40%] bg-[#191f2e] flex flex-col justify-between p-8 lg:p-12 overflow-hidden min-h-[300px]">
              {/* Background Mesh & Circuit Pattern Simulation */}
              <div className="absolute inset-0 bg-gradient-to-br from-[#0A1128] via-[#1E293B] to-[#0d1321] opacity-90 z-0"></div>
              <div className="absolute inset-0 bg-[radial-gradient(#2563EB_1px,transparent_1px)] [background-size:16px_16px] opacity-10 z-0"></div>
              
              {/* Ambient Glow */}
              <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#2563eb]/20 rounded-full blur-3xl z-0 pointer-events-none"></div>
              
              {/* Top Branding */}
              <div className="relative z-10 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#242a39] flex items-center justify-center p-2 shadow-inner">
                  <img 
                    className="w-full h-full object-contain" 
                    alt="SACCO Connect Logo"
                    src="https://lh3.googleusercontent.com/aida/AEtjO1XyGXZQWbag-9Cgn-WEDHxrhNJlNILFM1I8Xe0OJaS1n6gse-zoVxNMDGh8no4RYBY4LAQO8ZnqCe57y-axpIHbmu1MvHwWOa0J2hqIUjDAziIxmT_l5A5ax93FaYEuiJq08efeof-AgyYAnEkfYFYYFwY-rlAYGsCHUhJXFoT-XSJK6vVM5y7euw0slWj-t4OYnrsTv_-GdfJOsEv4j-fIc3J7IjGTuMfduDU_aYmQ" 
                  />
                </div>
                <span className="text-[18px] leading-[24px] font-semibold tracking-wider">SACCO Connect</span>
              </div>
              
              {/* Center Content / Mission */}
              <div className="relative z-10 my-auto py-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#242a39]/80 text-[#b4c5ff] mb-6 text-[11px] leading-[14px] font-medium tracking-[0.05em] border border-[#434655]/30">
                  <span style={{ color: '#22c55e' }}>●</span> NEW DEPLOYMENT READY
                </div>
                <h1 className="text-[32px] leading-[40px] font-bold tracking-[-0.02em] mb-4 text-[#dde2f6]">
                  Initialize Your Control Plane
                </h1>
                <p className="text-[13px] leading-[20px] font-normal text-[#8d90a0] max-w-sm">
                  Join thousands of enterprise teams managing high-throughput telemetry and SLA compliance with zero downtime.
                </p>
              </div>
              
              {/* Bottom Security Badge */}
              <div className="relative z-10 pt-4 flex items-center gap-3 text-[#8d90a0] text-[11px] leading-[14px] font-medium tracking-[0.05em]">
                <svg className="w-4 h-4 text-[#b4c5ff]" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z" />
                </svg>
                <span>SECURE TLS 1.3 // ISO-27001 COMPLIANT</span>
              </div>
            </div>

            {/* Right Side: 60% Width (Signup Form) */}
            <div className="w-full lg:w-[60%] bg-[#080e1c] flex flex-col justify-center items-center p-6 sm:p-8 lg:p-16">
              <div className="w-full max-w-md mx-auto bg-[#191f2e]/80 border border-white/10 rounded-xl p-8 shadow-2xl" style={{ borderTop: '2px solid #3b82f6' }}>
                
                {/* Header */}
                <div className="mb-8">
                  <h2 className="text-[24px] leading-[32px] font-semibold tracking-[-0.01em] text-[#dde2f6] mb-2">Create an account</h2>
                  <p className="text-[13px] leading-[20px] font-normal text-[#8d90a0]">Set up your enterprise workspace and credentials.</p>
                </div>
                
                {error && (
                  <div className="mb-6 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                  </div>
                )}
                
                {/* Form */}
                <form className="space-y-4" onSubmit={handleSignup}>
                  
                  {/* Full Name */}
                  <div className="space-y-2">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Full Name</label>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                      </svg>
                      <input 
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10" 
                        placeholder="e.g. Jane Doe" 
                        type="text" 
                      />
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-2">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Phone Number</label>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path>
                      </svg>
                      <input 
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10" 
                        placeholder="+2547XXXXXXXX" 
                        type="tel" 
                      />
                    </div>
                  </div>



                  
                  {/* Email Address */}
                  <div className="space-y-2">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Email Address</label>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
                      </svg>
                      <input 
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10" 
                        placeholder="name@email.com" 
                        style={{ borderColor: '#2563EB', boxShadow: '0 0 0 2px rgba(37, 99, 235, 0.25)' }} 
                        type="email" 
                      />
                    </div>
                  </div>
                  
                  {/* Password */}
                  <div className="space-y-2">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Password</label>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
                      </svg>
                      <input 
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10 pr-16" 
                        placeholder="••••••••••••" 
                        type="password" 
                      />
                      <button className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#b4c5ff] hover:underline" type="button">SHOW</button>
                    </div>
                  </div>
                  
                  {/* Submit Button */}
                  <button 
                    disabled={isLoading}
                    className="w-full bg-[#2563eb] hover:bg-[#2563eb]/90 disabled:opacity-50 disabled:cursor-not-allowed text-[#eeefff] text-[13px] leading-[16px] font-medium py-3.5 px-4 rounded-lg shadow-lg shadow-[#2563eb]/20 transition-all flex items-center justify-center gap-2 mt-4" 
                    type="submit"
                  >
                    <span>{isLoading ? "Creating Account..." : "Create Account"}</span>
                    {!isLoading && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />
                      </svg>
                    )}
                  </button>
                  
                  <div className="pt-2 text-center">
                    <p className="text-[12px] leading-[16px] font-normal text-[#8d90a0]">
                      Already have an account? <Link href="/login" className="text-[#b4c5ff] hover:underline font-medium tracking-[0.05em]">Log In</Link>
                    </p>
                  </div>

                  <div className="relative flex py-2 items-center">
                    <div className="flex-grow border-t border-[#434655]/30"></div>
                    <span className="flex-shrink mx-4 text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#8d90a0]">OR</span>
                    <div className="flex-grow border-t border-[#434655]/30"></div>
                  </div>
                  
                  <button className="w-full bg-[#242a39] hover:bg-[#2f3544] text-[#dde2f6] text-[13px] leading-[16px] font-medium py-3.5 px-4 rounded-lg border border-[#434655]/30 transition-all flex items-center justify-center gap-2" type="button">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4h3.35v4h4v-4h2v-4h-9zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
                    </svg>
                    <span>Register with Enterprise SSO</span>
                  </button>
                </form>
                
                {/* Footer Note */}
                <div className="mt-8 pt-6 border-t border-[#434655]/20 text-center">
                  <p className="text-[12px] leading-[16px] font-normal text-[#8d90a0]">Protected by Enterprise SSO and Multi-Factor Authentication.</p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}


========== src/app/(auth)/login/page.tsx ==========
"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { signIn, getSession } from "next-auth/react";
import { toast, Toaster } from "react-hot-toast";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const errorParam = searchParams.get("error");
    if (errorParam) {
      // 1. Translate the middleware error into a beautiful UI message
      if (errorParam === "unauthorized_admin") {
        setError("Access Denied: You do not have Admin clearance to view that portal.");
      } else if (errorParam === "unauthorized_dev") {
        setError("Access Denied: You must be a Developer to enter that portal.");
      } else {
        setError("Authentication failed. Please try again.");
      }
      
      // 2. PROPERLY strip the error from the Next.js router state!
      // window.history.replaceState is a hack that leaves Next.js router out-of-sync,
      // causing the nextAuth signIn() method to STILL read the error and block login.
      router.replace("/login");
    }
  }, [searchParams, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      // 1. Fetch the user's role to determine which NextAuth instance to hit
      const roleRes = await fetch("/api/public/get-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!roleRes.ok) {
        throw new Error("Invalid email or password");
      }

      const { role } = await roleRes.json();

      // 2. Determine the base path for this role's NextAuth instance
      const basePath = 
        role === "ADMIN" ? "/api/auth/admin" : 
        role === "DEVELOPER" ? "/api/auth/dev" : 
        "/api/auth/member";

      // 3. Fetch CSRF token from that instance
      const csrfRes = await fetch(`${basePath}/csrf`);
      const { csrfToken } = await csrfRes.json();

      // 4. Authenticate directly against that instance
      const loginRes = await fetch(`${basePath}/callback/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          email,
          password,
          csrfToken,
          json: "true",
        }),
      });

      const data = await loginRes.json();

      if (!loginRes.ok || data.error) {
        throw new Error(data.error || "Authentication failed");
      }

      // 5. Navigate to the correct portal with a hard reload
      // This is REQUIRED because we are bypassing NextAuth's signIn() method.
      // If we use router.push(), the client-side SessionProvider won't know we logged in
      // and will continue showing "Guest User" until a manual refresh.
      if (role === "ADMIN") {
        window.location.href = "/";
      } else if (role === "DEVELOPER") {
        window.location.href = "/developer/incidents";
      } else if (role === "MEMBER") {
        window.location.href = "/member";
      } else {
        window.location.href = "/";
      }

    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-[#0d1321] text-[#dde2f6] min-h-screen flex flex-col items-center justify-center font-mono" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <Toaster 
        position="top-center" 
        toastOptions={{ 
          style: { 
            background: '#1e293b', 
            color: '#f8fafc', 
            border: '1px solid #334155',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '13px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
          } 
        }} 
      />
      <main className="w-full flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-[#0d1321]">
        <div className="flex flex-col w-full max-w-7xl mx-auto overflow-hidden rounded-xl shadow-2xl bg-[#080e1c]">
          <div className="flex flex-col lg:flex-row w-full">
            
            {/* Left Side: 40% Width (Mesh Gradient & Brand Identity) */}
            <div className="relative w-full lg:w-[40%] bg-[#191f2e] flex flex-col justify-between p-8 lg:p-12 overflow-hidden min-h-[300px]">
              {/* Background Mesh & Circuit Pattern Simulation */}
              <div className="absolute inset-0 bg-gradient-to-br from-[#0A1128] via-[#1E293B] to-[#0d1321] opacity-90 z-0"></div>
              <div className="absolute inset-0 bg-[radial-gradient(#2563EB_1px,transparent_1px)] [background-size:16px_16px] opacity-10 z-0"></div>
              
              {/* Ambient Glow */}
              <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#2563eb]/20 rounded-full blur-3xl z-0 pointer-events-none"></div>
              
              {/* Top Branding */}
              <div className="relative z-10 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#242a39] flex items-center justify-center p-2 shadow-inner">
                  <img 
                    className="w-full h-full object-contain" 
                    alt="SACCO Connect Logo"
                    src="https://lh3.googleusercontent.com/aida/AEtjO1XyGXZQWbag-9Cgn-WEDHxrhNJlNILFM1I8Xe0OJaS1n6gse-zoVxNMDGh8no4RYBY4LAQO8ZnqCe57y-axpIHbmu1MvHwWOa0J2hqIUjDAziIxmT_l5A5ax93FaYEuiJq08efeof-AgyYAnEkfYFYYFwY-rlAYGsCHUhJXFoT-XSJK6vVM5y7euw0slWj-t4OYnrsTv_-GdfJOsEv4j-fIc3J7IjGTuMfduDU_aYmQ" 
                  />
                </div>
                <span className="text-[18px] leading-[24px] font-semibold tracking-wider">SACCO Connect</span>
              </div>
              
              {/* Center Content / Mission */}
              <div className="relative z-10 my-auto py-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#242a39]/80 text-[#b4c5ff] mb-6 text-[11px] leading-[14px] font-medium tracking-[0.05em] border border-[#434655]/30">
                  <span style={{ color: '#22c55e' }}>●</span> ALL SYSTEMS OPERATIONAL
                </div>
                <h1 className="text-[32px] leading-[40px] font-bold tracking-[-0.02em] mb-4 text-[#dde2f6]">
                  Enterprise ITSM &amp; SLA Tracking
                </h1>
                <p className="text-[13px] leading-[20px] font-normal text-[#8d90a0] max-w-sm">
                  High-throughput telemetry, automated incident response, and rigorous SLA compliance monitoring for mission-critical operations.
                </p>
              </div>
              
              {/* Bottom Security Badge */}
              <div className="relative z-10 pt-4 flex items-center gap-3 text-[#8d90a0] text-[11px] leading-[14px] font-medium tracking-[0.05em]">
                <svg className="w-4 h-4 text-[#b4c5ff]" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z" />
                </svg>
                <span>SECURE TLS 1.3 // ISO-27001 COMPLIANT</span>
              </div>
            </div>

            {/* Right Side: 60% Width (Login Form) */}
            <div className="w-full lg:w-[60%] bg-[#080e1c] flex flex-col justify-center items-center p-6 sm:p-8 lg:p-16">
              <div className="w-full max-w-md mx-auto bg-[#191f2e]/80 border border-white/10 rounded-xl p-8 shadow-2xl" style={{ borderTop: '2px solid #10B981' }}>
                
                {/* Header */}
                <div className="mb-8">
                  <h2 className="text-[24px] leading-[32px] font-semibold tracking-[-0.01em] text-[#dde2f6] mb-2">Welcome back</h2>
                  <p className="text-[13px] leading-[20px] font-normal text-[#8d90a0]">Enter your credentials to access the enterprise console</p>
                </div>
                
                {error && (
                  <div className="mb-6 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                  </div>
                )}
                
                {/* Form */}
                <form className="space-y-5" onSubmit={handleLogin}>

                  
                  {/* Email Address */}
                  <div className="space-y-2">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Email Address</label>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
                      </svg>
                      <input 
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10" 
                        placeholder="name@company.com" 
                        style={{ borderColor: '#2563EB', boxShadow: '0 0 0 2px rgba(37, 99, 235, 0.25)' }} 
                        type="email" 
                      />
                    </div>
                  </div>
                  
                  {/* Password */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Password</label>
                      <a className="text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#b4c5ff] hover:underline" href="#">Forgot password?</a>
                    </div>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
                      </svg>
                      <input 
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10 pr-16" 
                        placeholder="••••••••••••" 
                        type="password" 
                      />
                      <button className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#b4c5ff] hover:underline" type="button">SHOW</button>
                    </div>
                  </div>
                  
                  {/* Submit Button */}
                  <button 
                    disabled={isLoading}
                    className="w-full bg-[#2563eb] hover:bg-[#2563eb]/90 disabled:opacity-50 disabled:cursor-not-allowed text-[#eeefff] text-[13px] leading-[16px] font-medium py-3.5 px-4 rounded-lg shadow-lg shadow-[#2563eb]/20 transition-all flex items-center justify-center gap-2 mt-2" 
                    type="submit"
                  >
                    <span>{isLoading ? "Signing in..." : "Sign In"}</span>
                    {!isLoading && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />
                      </svg>
                    )}
                  </button>
                  
                  <div className="pt-2 text-center">
                    <p className="text-[12px] leading-[16px] font-normal text-[#8d90a0]">
                      Don&apos;t have an account? <Link href="/signup" className="text-[#b4c5ff] hover:underline font-medium tracking-[0.05em]">Sign Up</Link>
                    </p>
                  </div>
                  
                  <div className="relative flex py-2 items-center">
                    <div className="flex-grow border-t border-[#434655]/30"></div>
                    <span className="flex-shrink mx-4 text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#8d90a0]">OR</span>
                    <div className="flex-grow border-t border-[#434655]/30"></div>
                  </div>
                  
                  <button className="w-full bg-[#242a39] hover:bg-[#2f3544] text-[#dde2f6] text-[13px] leading-[16px] font-medium py-3.5 px-4 rounded-lg border border-[#434655]/30 transition-all flex items-center justify-center gap-2" type="button">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4h3.35v4h4v-4h2v-4h-9zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
                    </svg>
                    <span>Sign in with Enterprise SSO</span>
                  </button>
                </form>
                
                {/* Footer Note */}
                <div className="mt-8 pt-6 border-t border-[#434655]/20 text-center">
                  <p className="text-[12px] leading-[16px] font-normal text-[#8d90a0]">Protected by Enterprise SSO and Multi-Factor Authentication.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0d1321]" />}>
      <LoginContent />
    </Suspense>
  );
}

========== src/app/layout.tsx ==========
import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "SACCO Connect | ITSM Command Center",
  description: "Enterprise SLA-driven IT ticketing for financial institutions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
        />
      </head>
      <body className={`${jetbrainsMono.className} bg-[#0d1321] text-[#dde2f6] antialiased min-h-screen`}>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

========== src/app/api/member/requests/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deriveSeverity, deriveSlaDeadline } from "@/lib/ticket-routing";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tickets = await (prisma as any).ticket.findMany({
      where: { 
        memberId: session.user.id,
        source: "MEMBER_APP"
      },
      orderBy: { createdAt: "desc" }
    });

    return NextResponse.json(tickets);
  } catch (error: any) {
    console.error("GET Member Tickets Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { category, summary, description, escalatedTransactionIds } = await req.json();

    if (!summary || !description) {
      return NextResponse.json({ error: "Summary and Description are required" }, { status: 400 });
    }

    const severity = deriveSeverity(category);
    const slaBreachAt = deriveSlaDeadline(severity);

    const ticket = await (prisma as any).ticket.create({
      data: {
        memberId: session.user.id,
        source: "MEMBER_APP",
        category,
        severity,
        slaBreachAt,
        summary,
        description,
        metadata: escalatedTransactionIds && escalatedTransactionIds.length > 0 
          ? { escalatedTransactionIds } 
          : undefined,
      }
    });

    return NextResponse.json({ success: true, ticket });
  } catch (error: any) {
    console.error("POST Member Ticket Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/member/export/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // We simulate a slightly heavy database compilation process
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // 1. Fetch User Profile
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      }
    });

    // 2. Fetch Wallet Data
    const wallet = await (prisma as any).memberWallet.findUnique({
      where: { userId },
    });

    // 3. Fetch Transaction History
    const transactions = await (prisma as any).transaction.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' }
    });

    // 4. Fetch Active & Closed Loan Accounts
    const loans = await (prisma as any).loanAccount.findMany({
      where: { userId },
    });

    // 5. Fetch Guarantor Requests (Where member acted as a guarantor)
    const guarantorActivities = await (prisma as any).guarantorRequest.findMany({
      where: { guarantorId: userId },
      include: {
        loanApplication: {
          select: { requestedAmount: true, purpose: true, status: true }
        }
      }
    });

    // 6. Compile the grand payload compliant with DPA 2019
    const dataPayload = {
      complianceMeta: {
        generatedAt: new Date().toISOString(),
        actReference: "Kenya Data Protection Act (2019) - Data Portability Request",
        dataSubjectId: userId,
      },
      personalInformation: profile,
      financialData: {
        walletBalance: wallet,
        transactionLedger: transactions,
        loanHistory: loans,
        guarantorCommitments: guarantorActivities,
      }
    };

    // Return as a downloadable JSON blob
    return new NextResponse(JSON.stringify(dataPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="sacco_data_export.json"`,
      },
    });

  } catch (error: any) {
    console.error(`DPA Data Export Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/internal/cbs-health/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const startTime = performance.now();
        
        // Semi-real health check: verify the internal PostgreSQL database is actually reachable
        await prisma.$queryRaw`SELECT 1`;
        
        const endTime = performance.now();
        const latencyMs = Math.floor(endTime - startTime);

        // Return the exact same JSON signature that the Postman Mock used to return
        return NextResponse.json({
            status: "UP",
            database: "CONNECTED",
            latency: `${latencyMs}ms`
        }, { status: 200 });
        
    } catch (error) {
        return NextResponse.json({
            status: "DOWN",
            database: "DISCONNECTED",
            error: "Failed to connect to core banking database"
        }, { status: 503 });
    }
}


========== src/app/api/webhooks/africastalking/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
    try {
        // 1. Africa's Talking sends data as form-urlencoded, NOT JSON.
        // So we grab the raw text string, then use URLSearchParams to parse it.
        const bodyText = await request.text();
        const formData = new URLSearchParams(bodyText);

        // Convert it to a normal JavaScript object so we can easily read/save it
        const payload = Object.fromEntries(formData.entries());
        console.log("📞 Received Africa's Talking Webhook:", payload);

        // 2. Find the USSD Gateway vendor in our database
        const vendor = await prisma.vendor.findUnique({
            where: { slug: "ussd-gateway" } // This matches your seed.ts data for USSD
        });

        if (!vendor) {
            return NextResponse.json({ error: "USSD Gateway vendor not found in DB" }, { status: 404 });
        }

        // 3. Make it SMART! Check if this is just a normal USSD menu hop, or an actual failure.
        // If there is no errorMessage and status is not Failed, it is a healthy session!
        if (!payload.errorMessage && payload.status !== "Failed") {
            console.log("✅ USSD Session hop successful. No errors to log.");
            return NextResponse.json({ success: true, message: "Session active" }, { status: 200 });
        }

        // 4. Create a Ticket automatically (It failed!)
        // AT usually sends an 'errorMessage' or 'text' depending on the failure
        const errorMessage = payload.errorMessage || "USSD Session dropped unexpectedly";

        const phoneNumber = payload.phoneNumber || "Unknown Number";

        // --- NEW SLA LOGIC ---
        // USSD failures are MEDIUM severity, so we give a 24-Hour SLA deadline
        const slaDeadline = new Date();
        slaDeadline.setHours(slaDeadline.getHours() + 24);
        // ---------------------

        const ticket = await prisma.ticket.create({
            data: {
                vendorId: vendor.id,
                severity: "MEDIUM",
                summary: `USSD Error on ${phoneNumber}: ${errorMessage}`,
                description: `Raw Payload Received from Africa's Talking:\n\n${JSON.stringify(payload, null, 2)}`,
                status: "OPEN",
                slaBreachAt: slaDeadline
            }
        });

        // 5. Log the raw webhook payload into the Escalation Tracker
        await prisma.webhookLog.create({
            data: {
                vendorId: vendor.id,
                eventType: "AT_USSD_CALLBACK",
                targetEndpoint: "/api/webhooks/africastalking",
                payload: payload,
                errorMessage: errorMessage,
                statusCode: payload.status || "DROPPED",
            }
        });

        // 5. Respond to Africa's Talking with a 200 OK
        return NextResponse.json({ success: true, ticketId: ticket.id }, { status: 200 });

    } catch (error) {
        console.error("❌ Webhook Error:", error);
        return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
    }
}


========== src/app/api/webhooks/mpesa/b2c/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();

    // Safaricom B2C callbacks are wrapped in a "Result" object
    const result = data.Result;
    if (!result) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const resultCode = result.ResultCode;
    const resultDesc = result.ResultDesc;

    // In a production environment, you would match this using a stored OriginatorConversationID,
    // ConversationID, or a custom URL parameter you attached to the ResultURL (e.g., ?txId=123).
    // For this prototype, we will look for the most recent PENDING withdrawal.
    const pendingTx = await (prisma as any).transaction.findFirst({
      where: { type: "WITHDRAWAL", status: "PENDING" },
      orderBy: { createdAt: "desc" }
    });

    if (!pendingTx) {
      console.warn("B2C Webhook received, but no PENDING withdrawal found.");
      return NextResponse.json({ success: true }); // Always return 200 to Safaricom
    }

    if (resultCode === 0) {
      // SUCCESS: The money was successfully sent to the user's M-Pesa
      
      // Extract Receipt and Working Account Funds from ResultParameters
      let receiptNumber = "UNKNOWN";
      let workingFunds = 0;
      
      if (result.ResultParameters && result.ResultParameters.ResultParameter) {
        for (const param of result.ResultParameters.ResultParameter) {
          if (param.Key === "TransactionReceipt") receiptNumber = param.Value;
          if (param.Key === "B2CWorkingAccountAvailableFunds") workingFunds = param.Value;
        }
      }

      await (prisma as any).transaction.update({
        where: { id: pendingTx.id },
        data: {
          status: "COMPLETED",
          mpesaReceiptNumber: receiptNumber,
          metadata: {
            ...pendingTx.metadata,
            darajaResultDesc: resultDesc,
            b2cWorkingFundsRemaining: workingFunds
          }
        }
      });

    } else {
      // FAILURE: The transaction failed (e.g., user is blocked, invalid number, no funds in Paybill)
      // We MUST reverse the transaction and refund the member's SACCO FOSA balance!
      
      console.error(`B2C Failed [${resultCode}]: ${resultDesc}`);

      await (prisma as any).$transaction([
        // 1. Mark transaction as FAILED
        (prisma as any).transaction.update({
          where: { id: pendingTx.id },
          data: {
            status: "FAILED",
            metadata: {
              ...pendingTx.metadata,
              darajaResultDesc: resultDesc,
              errorCode: resultCode
            }
          }
        }),
        
        // 2. Refund the FOSA withdrawableBalance
        (prisma as any).memberWallet.update({
          where: { userId: pendingTx.userId },
          data: { withdrawableBalance: { increment: pendingTx.amount } }
        })
      ]);
    }

    // Always acknowledge Safaricom immediately
    return NextResponse.json({ success: true });
    
  } catch (error) {
    console.error("B2C Webhook Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/webhooks/mpesa/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Mocking Safaricom Daraja API Webhook Callback
// Safaricom sends POST requests to this endpoint when a B2C or STK Push completes.
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();

    // The Daraja payload structure (Mocked)
    const { 
      transactionId, 
      resultCode, // 0 = Success, others = Failure
      resultDesc, 
      mpesaReceiptNumber 
    } = payload;

    if (!transactionId || resultCode === undefined) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // 1. Fetch the pending transaction
    const transaction = await (prisma as any).transaction.findUnique({
      where: { id: transactionId },
    });

    if (!transaction) {
      // If we get a callback for an unknown transaction, log it as an anomaly webhook log
      await (prisma as any).webhookLog.create({
        data: {
          vendorId: "vendor_safaricom_mock_id", // Assuming Safaricom has a specific vendor ID in our DB
          eventType: "ORPHANED_CALLBACK",
          targetEndpoint: "/api/webhooks/mpesa",
          payload,
          errorMessage: `Received callback for unknown transaction ID: ${transactionId}`,
        }
      });
      return NextResponse.json({ success: true, message: "Acknowledged, but transaction not found." });
    }

    if (transaction.status !== "PENDING") {
      return NextResponse.json({ success: true, message: "Transaction already processed." });
    }

    // 2. Process based on Result Code
    if (resultCode === 0) {
      // SUCCESS Path
      await (prisma as any).$transaction(async (tx: any) => {
        // Mark transaction as COMPLETED
        await tx.transaction.update({
          where: { id: transactionId },
          data: { status: "COMPLETED", mpesaReceiptNumber: mpesaReceiptNumber || `MSG${Date.now()}` }
        });

        // Update the member's wallet balance
        const wallet = await tx.memberWallet.findUnique({ where: { userId: transaction.userId } });
        
        if (transaction.type === "DEPOSIT") {
          await tx.memberWallet.update({
            where: { id: wallet.id },
            data: { depositsBalance: wallet.depositsBalance + transaction.amount }
          });
        } else if (transaction.type === "WITHDRAW") {
          await tx.memberWallet.update({
            where: { id: wallet.id },
            data: { depositsBalance: wallet.depositsBalance - transaction.amount }
          });
        } else if (transaction.type === "REPAY" && transaction.loanAccountId) {
          // Reduce loan balance
          const loan = await tx.loanAccount.findUnique({ where: { id: transaction.loanAccountId } });
          const newBalance = Math.max(0, loan.outstandingBalance - transaction.amount);
          
          await tx.loanAccount.update({
            where: { id: loan.id },
            data: { 
              outstandingBalance: newBalance,
              status: newBalance === 0 ? "CLOSED" : loan.status 
            }
          });
        }
      });

    } else {
      // FAILURE Path (Exception Feed Trigger)
      await (prisma as any).transaction.update({
        where: { id: transactionId },
        data: { status: "FAILED" }
      });

      // --- THE ITSM INCIDENT GENERATOR (CHUNK 4 & SLA EXCEPTION) ---
      // If the failure is a systemic issue (e.g. 503 Service Unavailable or M-Pesa Timeout)
      // we do NOT just silently fail. We automatically open an IT Support Ticket.
      if (resultCode === 503 || resultCode === 1032) {
        
        // Find the Vendor record for Safaricom to link the ticket
        const safaricomVendor = await (prisma as any).vendor.findFirst({
          where: { name: "Safaricom" }
        });

        if (safaricomVendor) {
          // 1. Create a raw webhook log
          await (prisma as any).webhookLog.create({
            data: {
              vendorId: safaricomVendor.id,
              eventType: "TRANSACTION_FAILED",
              targetEndpoint: "/api/webhooks/mpesa",
              payload,
              errorMessage: resultDesc,
              statusCode: String(resultCode)
            }
          });

          // 2. Open a CRITICAL IT Support Ticket automatically!
          await (prisma as any).ticket.create({
            data: {
              vendorId: safaricomVendor.id,
              severity: "CRITICAL",
              summary: `Automated Incident: M-Pesa API Failure (${resultDesc})`,
              description: `A member transaction (ID: ${transactionId}) just failed due to vendor downtime or timeout. Result Code: ${resultCode}. Immediate investigation required as SLAs may be breached.`,
              status: "OPEN",
              isSecurityIncident: false,
            }
          });
        }
      }
    }

    return NextResponse.json({ success: true, message: "Callback processed successfully." });

  } catch (error: any) {
    console.error(`M-Pesa Webhook Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/webhooks/fintech-cbs/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
    try {
        const payload = await request.json();

        // 1. Find the Fintech CBS vendor
        const vendor = await prisma.vendor.findUnique({
            where: { slug: "fintech-cbs" }
        });

        if (!vendor) return NextResponse.json({ error: "CBS vendor not found" }, { status: 404 });

        // 2. Check if the Core Banking System reported a success
        if (payload.status === "SUCCESS") {
            return NextResponse.json({ success: true, message: "Transaction successful" }, { status: 200 });
        }

        // 3. It failed! Log it.
        const errorMessage = payload.errorDetails || "Unknown Core Banking Error";

        // --- NEW SLA LOGIC & TICKET CREATION ---
        // CBS failures are CRITICAL, so we demand a strict 1-Hour SLA deadline
        const slaDeadline = new Date();
        slaDeadline.setHours(slaDeadline.getHours() + 1);

        const ticket = await prisma.ticket.create({
            data: {
                vendorId: vendor.id,
                severity: "CRITICAL",
                summary: `CBS Core Error: ${errorMessage}`,
                description: `Raw Payload Received:\n\n${JSON.stringify(payload, null, 2)}`,
                status: "OPEN",
                slaBreachAt: slaDeadline
            }
        });
        // ---------------------------------------

        await prisma.webhookLog.create({
            data: {
                vendorId: vendor.id,
                eventType: "CORE_BANKING_CALLBACK",
                targetEndpoint: "/api/webhooks/fintech-cbs",
                payload: payload,
                errorMessage: errorMessage,
                statusCode: payload.status || "500",
            }
        });

        return NextResponse.json({ success: true, ticketId: ticket.id }, { status: 200 });
    } catch (error) {
        return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
    }
}


========== src/app/api/webhooks/safaricom/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
    try {
        // 1. Parse the incoming webhook payload from Safaricom
        const payload = await request.json();
        console.log("🔔 Received Safaricom Webhook Payload:", payload);

        // 2. Find the Safaricom vendor in our database
        const vendor = await prisma.vendor.findUnique({
            where: { slug: "safaricom-mpesa" } // This matches your seed.ts data
        });

        if (!vendor) {
            return NextResponse.json({ error: "Safaricom vendor not found in DB" }, { status: 404 });
        }

        // 3. Check if the transaction was actually successful!
        // In Safaricom Daraja, a ResultCode of 0 always means perfect success.
        if (payload.ResultCode === 0) {
            console.log("✅ Webhook Success! No errors to log.");
            // We return 200 OK so Safaricom knows we got the success message, but we DON'T log a failure.
            return NextResponse.json({ success: true, message: "Transaction processed successfully" }, { status: 200 });
        }

        // 4. If we reach here, it means ResultCode was NOT 0. It is a failure!
        // Safaricom Daraja usually sends errors with a 'ResultDesc' field
        const errorMessage = payload.ResultDesc || payload.errorMessage || "Unknown Daraja Error";

        // --- NEW SLA LOGIC ---
        // Safaricom failures are CRITICAL, so we demand a strict 1-Hour SLA deadline
        const slaDeadline = new Date();
        slaDeadline.setHours(slaDeadline.getHours() + 1);
        // ---------------------

        const ticket = await prisma.ticket.create({
            data: {
                vendorId: vendor.id,
                severity: "CRITICAL",
                summary: `Safaricom API Error: ${errorMessage}`,
                description: `Raw Payload Received:\n\n${JSON.stringify(payload, null, 2)}`,
                status: "OPEN",

                // Save the calculated deadline into the database!
                slaBreachAt: slaDeadline
            }
        });


        // 5. Log the failure into our database so the Telemetry Dashboard can see it
        await prisma.webhookLog.create({
            data: {
                vendorId: vendor.id,
                eventType: "DARAJA_CALLBACK",
                targetEndpoint: "/api/webhooks/safaricom",
                payload: payload,
                errorMessage: errorMessage,
                statusCode: payload.ResultCode ? String(payload.ResultCode) : "500",
            }
        });

        // 6. Respond to Safaricom with a 200 OK so they know we successfully received the failure notification
        return NextResponse.json({ success: true, ticketId: ticket.id }, { status: 200 });


    } catch (error) {
        console.error("❌ Webhook Error:", error);
        return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
    }
}


========== src/app/api/cron/telemetry/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { safaricomHealthProbe } from "@/lib/vendors/safaricom";
import { africastalkingHealthProbe } from "@/lib/vendors/africastalking";
import { cbsHealthProbe } from "@/lib/vendors/cbs";

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const vendors = await prisma.vendor.findMany({
            where: {
                status: { in: ["OPERATIONAL", "DEGRADED"] }
            },
            include: { slaContract: true }
        });

        console.log(`📡 Running Telemetry Pings for ${vendors.length} vendors...`);

        // The Vendor Adapter Strategy Map
        const probeStrategy: Record<string, () => Promise<{ statusCode: number, latencyMs: number }>> = {
            "safaricom-mpesa": safaricomHealthProbe,
            "ussd-gateway": africastalkingHealthProbe,
            "fintech-cbs": cbsHealthProbe
        };

        const pingResults = [];

        for (const vendor of vendors) {
            if (!vendor.slaContract) continue;

            const probeFn = probeStrategy[vendor.slug];
            
            if (!probeFn) {
                console.log(`⚠️ Skipping ${vendor.name} - No probe strategy configured for slug '${vendor.slug}'`);
                continue;
            }

            console.log(`🌐 Pinging ${vendor.name}...`);
            let { statusCode, latencyMs: actualLatency } = await probeFn();

            // 3. CHECK SLA BREACH
            const isDegraded = statusCode >= 500 || actualLatency > vendor.slaContract.maxLatencyMs;
            if (isDegraded && statusCode === 200) {
                statusCode = 504; // Override for the database log so the graph looks red
            }

            // 4. AUTO-TICKETING LOGIC (The "Smart" Feature)
            if (isDegraded) {
                // Check if a ticket is already open for this vendor
                const existingTicket = await prisma.ticket.findFirst({
                    where: { vendorId: vendor.id, status: "OPEN" }
                });

                if (!existingTicket) {
                    console.log(`🚨 Generating CRITICAL ticket for ${vendor.name}!`);

                    // --- SLA INJECTION ---
                    // Telemetry alarms are always CRITICAL (4-hour SLA window)
                    const slaBreachAt = new Date(Date.now() + 4 * 60 * 60 * 1000);

                    await prisma.ticket.create({
                        data: {
                            vendorId: vendor.id,
                            summary: `Automated Alert: ${vendor.name} is DEGRADED. Ping was ${actualLatency}ms (Limit: ${vendor.slaContract.maxLatencyMs}ms).`,
                            description: `This ticket was automatically generated by the Telemetry Engine due to an SLA breach detection. The SDK Health Probe returned status ${statusCode}.`,
                            severity: "CRITICAL",
                            status: "OPEN",
                            slaBreachAt: slaBreachAt
                        }
                    });
                }
            }


            // Save the ping to the Telemetry Log
            await prisma.telemetryLog.create({
                data: {
                    vendorId: vendor.id,
                    latencyMs: actualLatency,
                    statusCode: statusCode,
                    isDegraded: isDegraded
                }
            });

            // Update the Vendor's overall status if necessary
            const newStatus = isDegraded ? "DEGRADED" : "OPERATIONAL";
            if (vendor.status !== newStatus) {
                await prisma.vendor.update({
                    where: { id: vendor.id },
                    data: { status: newStatus }
                });
            }

            pingResults.push({ vendor: vendor.slug, latency: actualLatency, status: newStatus });
        }

        return NextResponse.json({ success: true, results: pingResults }, { status: 200 });

    } catch (error) {
        console.error("❌ Telemetry Cron Error:", error);
        return NextResponse.json({ error: "Failed to run telemetry" }, { status: 500 });
    }
}


========== src/app/api/debug/simulate-failure/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Prevent execution in production
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Forbidden in production" }, { status: 403 });
  }

  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Insert two failed transactions for the current member
    const tx1 = await prisma.transaction.create({
      data: {
        userId: session.user.id,
        amount: 5000,
        type: "DEPOSIT",
        status: "FAILED",
        metadata: { failureReason: "M-Pesa timeout — ResultCode 2001" },
      }
    });

    const tx2 = await prisma.transaction.create({
      data: {
        userId: session.user.id,
        amount: 12500,
        type: "LOAN_REPAYMENT",
        status: "FAILED",
        metadata: { failureReason: "Insufficient float at Agent Till" },
      }
    });

    return NextResponse.json({ success: true, transactions: [tx1.id, tx2.id] });
  } catch (error: any) {
    console.error("Simulation Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/debug/route.ts ==========
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession(devAuthOptions);

  const allTickets = await prisma.ticket.findMany({
    select: { id: true, assigneeId: true, status: true, vendorId: true }
  });
  
  const allUsers = await prisma.user.findMany({
    where: { role: 'DEVELOPER' },
    select: { id: true, name: true, role: true }
  });

  return NextResponse.json({ allTickets, allUsers, session });
}


========== src/app/api/transactions/[type]/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { triggerStkPush } from "@/lib/vendors/safaricom";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ type: string }> }
) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { amount } = await req.json();
    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }

    // Retrieve the user's actual registered phone number
    const userPhoneRaw = (session.user as any).phoneNumber;
    if (!userPhoneRaw) {
      return NextResponse.json({ error: "Please update your profile with a valid phone number" }, { status: 400 });
    }
    
    const displayPhone = userPhoneRaw.replace("+", ""); // e.g. 2547XXXXXXXX

    // DARAJA SANDBOX LIMITATION: The real Daraja sandbox ONLY responds to this exact test number.
    // If we send the user's real phone, the sandbox ignores it. 
    // So we use the test number for the API, but log the real number in metadata.
    const darajaSandboxPhone = "254708374149";

    const unwrappedParams = await params;
    const typeStr = unwrappedParams.type.toUpperCase();
    
    if (!["DEPOSIT", "WITHDRAW", "REPAY"].includes(typeStr)) {
      return NextResponse.json({ error: "Invalid transaction type" }, { status: 400 });
    }

    // Right now we only implemented STK Push which is for DEPOSIT and REPAY.
    // WITHDRAW requires B2C API which is slightly different. We'll handle B2C later.
    // PHASE 1: Security & Validation Layer for B2C Withdrawals
    if (typeStr === "WITHDRAW") {
      const wallet = await (prisma as any).memberWallet.findUnique({
        where: { userId: session.user.id }
      });

      if (!wallet) {
        return NextResponse.json({ error: "Wallet not found" }, { status: 404 });
      }

      if (Number(amount) > wallet.withdrawableBalance) {
        return NextResponse.json({ error: "Insufficient withdrawable funds. Move funds from BOSA to FOSA first." }, { status: 400 });
      }

      // PHASE 2: Database ACID Transaction
      // We use a Prisma $transaction to guarantee that we never deduct funds 
      // without successfully creating the ledger entry, and vice versa.
      const mockReceipt = `B2C_${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
      
      const [walletUpdate, transaction] = await (prisma as any).$transaction([
        // 1. Deduct Funds: Decrement the withdrawableBalance safely
        (prisma as any).memberWallet.update({
          where: { userId: session.user.id },
          data: { withdrawableBalance: { decrement: Number(amount) } }
        }),
        // 2. Create Ledger Entry: Insert new Transaction record
        // Note: For prototype bypass, we instantly mark as COMPLETED instead of PENDING
        (prisma as any).transaction.create({
          data: {
            userId: session.user.id,
            amount: Number(amount),
            type: "WITHDRAWAL",
            status: "COMPLETED", 
            mpesaReceiptNumber: mockReceipt,
            metadata: { phoneNumber: displayPhone, notes: "B2C M-Pesa Disbursement" }
          }
        })
      ]);

      try {
        const { sendSMS } = await import("@/lib/vendors/africastalking");
        await sendSMS(userPhoneRaw, `Confirmed. Ksh ${amount} has been withdrawn from your SACCO Connect FOSA to your M-Pesa account.`);
      } catch (smsError) {
        console.error("Failed to send SMS receipt:", smsError);
      }

      return NextResponse.json({ 
        success: true, 
        transactionId: transaction.id,
        message: `Successfully disbursed Ksh ${amount} to your phone via M-Pesa B2C.`
      });
    }

    const transactionType = typeStr === "REPAY" ? "LOAN_REPAYMENT" : typeStr;

    // 1. Create PENDING transaction
    const transaction = await (prisma as any).transaction.create({
      data: {
        userId: session.user.id,
        amount: Number(amount),
        type: transactionType,
        status: "PENDING",
        metadata: { phoneNumber: displayPhone } // Show the user's REAL phone on the UI
      }
    });

    // 2. Trigger real Safaricom STK Push (to the required Sandbox number)
    try {
        const stkResult = await triggerStkPush(darajaSandboxPhone, Number(amount), transaction.id);
        
        // 3. Save the CheckoutRequestID to the transaction so the webhook can find it
        await (prisma as any).transaction.update({
            where: { id: transaction.id },
            data: {
                metadata: {
                    phoneNumber: displayPhone,
                    checkoutRequestId: stkResult.CheckoutRequestID
                }
            }
        });

        // --- THE DARAJA BYPASS HACK (For ACS470A Prototype) ---
        // Instantly mark as completed and credit wallet instead of waiting for unreliable webhooks
        await (prisma as any).transaction.update({
            where: { id: transaction.id },
            data: { status: "COMPLETED", mpesaReceiptNumber: `MOCK_${Math.random().toString(36).substring(2, 10).toUpperCase()}` }
        });

        let newBalance = 0;
        if (transactionType === "DEPOSIT") {
            const updatedWallet = await (prisma as any).memberWallet.update({
                where: { userId: session.user.id },
                data: { depositsBalance: { increment: Number(amount) } }
            });
            newBalance = updatedWallet.depositsBalance;
        } else if (transactionType === "LOAN_REPAYMENT") {
            // Find the most recent active or defaulted loan for the user
            const activeLoan = await (prisma as any).loanAccount.findFirst({
                where: { 
                  userId: session.user.id, 
                  status: { in: ["ACTIVE", "DEFAULTED"] } 
                },
                orderBy: { createdAt: "desc" }
            });
            
            if (activeLoan) {
                const newOutstanding = Math.max(0, activeLoan.outstandingBalance - Number(amount));
                await (prisma as any).loanAccount.update({
                    where: { id: activeLoan.id },
                    data: {
                        outstandingBalance: newOutstanding,
                        status: newOutstanding === 0 ? "CLEARED" : activeLoan.status
                    }
                });
                newBalance = newOutstanding;
            }
        }
        
        // Trigger Africa's Talking SMS (to their REAL phone)
        try {
            const { sendSMS } = await import("@/lib/vendors/africastalking");
            await sendSMS(userPhoneRaw, `Confirmed. Ksh ${amount} has been deposited to your SACCO Connect Account. New Balance is Ksh ${newBalance}. (Prototype Mock)`);
        } catch (smsError) {
            console.error("Failed to send SMS receipt:", smsError);
        }
        // ------------------------------------------------------
    } catch (stkError: any) {
        // If Daraja fails instantly (e.g., bad token, invalid amount), mark as failed
        await (prisma as any).transaction.update({
            where: { id: transaction.id },
            data: { status: "FAILED" }
        });
        throw new Error(`Daraja API Error: ${stkError.message}`);
    }

    return NextResponse.json({ 
      success: true, 
      transactionId: transaction.id,
      message: `Successfully initiated ${typeStr} request. Check your phone.`
    });

  } catch (error: any) {
    console.error(`Transaction API Error:`, error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/transactions/transfer/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    const { amount } = await req.json();

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid transfer amount" }, { status: 400 });
    }

    // ACID-compliant transaction to move money from BOSA to FOSA
    const transferResult = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      
      if (!wallet || wallet.depositsBalance < amount) {
        throw new Error("Insufficient BOSA Savings for this transfer");
      }

      // Deduct from BOSA (depositsBalance), Add to FOSA (withdrawableBalance)
      const updatedWallet = await tx.memberWallet.update({
        where: { userId },
        data: { 
          depositsBalance: { decrement: amount },
          withdrawableBalance: { increment: amount }
        }
      });

      // Create Ledger Entry
      const transaction = await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "INTERNAL_TRANSFER",
          status: "COMPLETED",
          metadata: { note: "BOSA to FOSA Transfer" }
        }
      });

      return transaction;
    });

    return NextResponse.json({ success: true, transaction: transferResult });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}


========== src/app/api/transactions/buy_shares/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    const { amount } = await req.json();

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }

    // ACID-compliant transaction to move money from FOSA to Share Capital
    const transferResult = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient FOSA Liquidity to buy shares. Please deposit via M-Pesa to FOSA first or transfer from BOSA.");
      }

      // Deduct from FOSA (withdrawableBalance), Add to Shares (shareCapitalBalance)
      const updatedWallet = await tx.memberWallet.update({
        where: { userId },
        data: { 
          withdrawableBalance: { decrement: amount },
          shareCapitalBalance: { increment: amount }
        }
      });

      // Create Ledger Entry
      const transaction = await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "INTERNAL_TRANSFER",
          status: "COMPLETED",
          metadata: { note: "Bought Share Capital via FOSA" }
        }
      });

      return transaction;
    });

    return NextResponse.json({ success: true, transaction: transferResult });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}


========== src/app/api/mpesa/callback/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    
    // Safaricom Callback Structure Check
    if (!body.Body || !body.Body.stkCallback) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const callback = body.Body.stkCallback;
    const checkoutRequestId = callback.CheckoutRequestID;
    const resultCode = callback.ResultCode;

    // We don't have a direct field for checkoutRequestId, so we fetch all transactions
    // (In a real app, you'd index a specific field, but this is a prototype)
    const allTransactions = await (prisma as any).transaction.findMany();
    
    const transaction = allTransactions.find((tx: any) => 
      tx.metadata && tx.metadata.checkoutRequestId === checkoutRequestId
    );

    if (!transaction) {
      console.warn(`[M-PESA WEBHOOK] Transaction for CheckoutRequestID ${checkoutRequestId} not found.`);
      return NextResponse.json({ success: true }); // Always return 200 to Safaricom to prevent retries
    }

    // --- IDEMPOTENCY LOCK ---
    // If we already manually bypassed and credited this transaction in the deposit route,
    // we MUST ignore this delayed webhook to prevent double-crediting!
    if (transaction.status === "COMPLETED") {
      console.log(`[M-PESA WEBHOOK] Transaction ${transaction.id} already COMPLETED via prototype bypass. Ignoring delayed webhook.`);
      return NextResponse.json({ success: true });
    }

    if (resultCode !== 0) {
      console.log(`[M-PESA WEBHOOK] Transaction ${transaction.id} failed. Code: ${resultCode}. Desc: ${callback.ResultDesc}`);
      // Mark as Failed
      await (prisma as any).transaction.update({
        where: { id: transaction.id },
        data: { status: "FAILED" }
      });
      return NextResponse.json({ success: true });
    }

    // Success! Extract the M-Pesa Receipt Number
    const items = callback.CallbackMetadata.Item;
    const receiptItem = items.find((item: any) => item.Name === "MpesaReceiptNumber");
    const receiptNumber = receiptItem ? receiptItem.Value : "UNKNOWN";

    console.log(`[M-PESA WEBHOOK] Transaction ${transaction.id} successful. Receipt: ${receiptNumber}`);

    // Update Transaction to COMPLETED
    await (prisma as any).transaction.update({
      where: { id: transaction.id },
      data: { 
        status: "COMPLETED",
        mpesaReceiptNumber: receiptNumber 
      }
    });

    // Credit the Member's Wallet if it's a Deposit or Loan Repayment
    // (For Loan Repayment, we should technically reduce the loan balance, but we'll 
    // keep it simple for the deposit prototype)
    if (transaction.type === "DEPOSIT" || transaction.type === "LOAN_REPAYMENT") {
      await (prisma as any).memberWallet.update({
        where: { userId: transaction.userId },
        data: {
          depositsBalance: { increment: transaction.amount }
        }
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[M-PESA WEBHOOK] Error processing callback:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/dividends/history/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    let history = await (prisma as any).dividendHistory.findMany({
      orderBy: { financialYear: "asc" }
    });

    // Seed the database automatically if this is the first time running (for the demo)
    if (history.length === 0) {
      await (prisma as any).dividendHistory.createMany({
        data: [
          { financialYear: 2023, shareCapitalRate: 0.10, depositInterestRate: 0.07 },
          { financialYear: 2024, shareCapitalRate: 0.12, depositInterestRate: 0.08 },
          { financialYear: 2025, shareCapitalRate: 0.115, depositInterestRate: 0.082 },
        ]
      });
      history = await (prisma as any).dividendHistory.findMany({
        orderBy: { financialYear: "asc" }
      });
    }

    return NextResponse.json({ history });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}


========== src/app/api/dividends/preference/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { preference } = body;

    // Strict validation to prevent bad database states
    if (!["REINVEST_SHARES", "PAYOUT_MPESA", "DEPOSIT_SAVINGS"].includes(preference)) {
      return NextResponse.json({ error: "Invalid preference allocation selected" }, { status: 400 });
    }

    const updatedWallet = await (prisma as any).memberWallet.update({
      where: { userId: session.user.id },
      data: { dividendPreference: preference }
    });

    return NextResponse.json({ 
      success: true, 
      preference: updatedWallet.dividendPreference 
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}


========== src/app/api/dividends/projector/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const wallet = await (prisma as any).memberWallet.findUnique({
      where: { userId: session.user.id }
    });

    if (!wallet) return NextResponse.json({ error: "Wallet not found" }, { status: 404 });

    // Fetch the latest year's rates to use as the baseline for projection
    const latestHistory = await (prisma as any).dividendHistory.findFirst({
      orderBy: { financialYear: "desc" }
    });

    if (!latestHistory) {
        return NextResponse.json({ error: "No dividend rates declared yet" }, { status: 404 });
    }

    // Mathematical Engine: Calculate exact earnings based on member's live balances
    const projectedShareDividend = wallet.shareCapitalBalance * latestHistory.shareCapitalRate;
    const projectedDepositInterest = wallet.depositsBalance * latestHistory.depositInterestRate;
    const totalPayout = projectedShareDividend + projectedDepositInterest;

    return NextResponse.json({ 
      wallet,
      latestRates: latestHistory,
      projectedShareDividend,
      projectedDepositInterest,
      totalPayout,
      currentPreference: wallet.dividendPreference
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}


========== src/app/api/auth/member/[...nextauth]/route.ts ==========
import NextAuth from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

const handler = NextAuth(memberAuthOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}


========== src/app/api/auth/[...nextauth]/route.ts ==========
import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

// NextAuth creates all the necessary endpoints under the hood:
// - POST /api/auth/signin
// - POST /api/auth/signout
// - GET /api/auth/session
// - GET /api/auth/providers

const handler = NextAuth(authOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}


========== src/app/api/auth/signup/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export async function POST(request: Request) {
  try {
    const { name, email, password, phoneNumber } = await request.json();

    if (!name || !email || !password || !phoneNumber) {
      return NextResponse.json({ error: "Name, email, password and phone number are required" }, { status: 400 });
    }

    if (!phoneNumber.startsWith("+254") || phoneNumber.length !== 13) {
      return NextResponse.json({ error: "Phone number must start with +254 and be 13 characters long" }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return NextResponse.json({ error: "User already exists with this email" }, { status: 409 });
    }

    // Hash the password with bcrypt
    const hashedPassword = await bcrypt.hash(password, 10);

    // Creating the user in the DB as a MEMBER and provisioning their wallet
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        phoneNumber,
        role: "MEMBER",
        memberWallet: {
          create: {}
        }
      }
    });

    // Don't return the hashed password in the response
    return NextResponse.json(
      { 
        success: true, 
        user: { 
          id: newUser.id, 
          name: newUser.name, 
          email: newUser.email, 
          role: newUser.role 
        } 
      }, 
      { status: 201 }
    );
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}


========== src/app/api/auth/admin/[...nextauth]/route.ts ==========
import NextAuth from "next-auth";
import { adminAuthOptions } from "@/lib/auth";

const handler = NextAuth(adminAuthOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}


========== src/app/api/auth/dev/[...nextauth]/route.ts ==========
import NextAuth from "next-auth";
import { devAuthOptions } from "@/lib/auth";

const handler = NextAuth(devAuthOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}


========== src/app/api/auth/login/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const { email } = await request.json();

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email }
    });

    if (!user) {
      return NextResponse.json({ error: "Invalid credentials. User not found." }, { status: 401 });
    }

    // Since this is a prototype, we just verify the user exists in the DB.
    // In production, you would compare the hashed password here.

    return NextResponse.json({ success: true, user }, { status: 200 });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}


========== src/app/api/admin/vendors/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const category = searchParams.get('category');
        const query = searchParams.get('query');

        const whereClause: any = {};
        if (category) {
            whereClause.category = category;
        }
        if (query) {
            whereClause.OR = [
                { name: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
                { category: { contains: query, mode: "insensitive" } },
            ];
        }

        const vendors = await prisma.vendor.findMany({
            where: whereClause,
            include: {
                slaContract: true,
                telemetryLogs: {
                    orderBy: { timestamp: "desc" },
                    take: 1,
                },
                webhookLogs: {
                    orderBy: { timestamp: "desc" },
                },
                tickets: {
                    orderBy: { createdAt: "desc" }
                }
            },
        });

        const categoryCounts = await prisma.vendor.groupBy({
            by: ["category"],
            _count: true,
        });

        return NextResponse.json({ vendors, categoryCounts }, { status: 200 });
    } catch (error) {
        console.error("❌ Failed to fetch vendors:", error);
        return NextResponse.json({ error: "Failed to fetch vendors" }, { status: 500 });
    }
}


========== src/app/api/admin/system-config/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as any)?.role;

    // Strict RBAC: Only Admins can view the global configuration
    if (role !== "ADMIN") {
      return NextResponse.json({ error: "Access Denied: Requires ADMIN clearance" }, { status: 403 });
    }

    // Attempt to fetch the singleton row
    let config = await (prisma as any).systemConfiguration.findUnique({
      where: { id: "global_sacco_config" }
    });

    // Lazy Initialization: If the database is brand new and the row doesn't exist, create it.
    if (!config) {
      config = await (prisma as any).systemConfiguration.create({
        data: {
          id: "global_sacco_config",
          updatedBy: "SYSTEM_INITIALIZATION",
        }
      });
    }

    // Note: In a true production environment, you might omit or mask the API keys here 
    // to prevent them from sitting in plain text in the browser's Network tab. 
    // For this dashboard, we will return them so the admin can see if they are configured.
    return NextResponse.json(config);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as any)?.role;

    // Strict RBAC: Only Admins can modify the global configuration
    if (role !== "ADMIN") {
      return NextResponse.json({ error: "Access Denied: Requires ADMIN clearance" }, { status: 403 });
    }

    const adminId = session?.user?.id || "UNKNOWN_ADMIN";
    const body = await req.json();

    // Destructure specifically to prevent injection of unallowed fields
    const {
      forceCriticalSms,
      forceCriticalEmail,
      forceHighEmail,
      apiRateLimitPerMinute,
      maintenanceMode,
      africasTalkingUsername,
      africasTalkingApiKey,
      sendGridApiKey
    } = body;

    // Perform an Upsert just in case the GET route was never called and the row doesn't exist
    const updatedConfig = await (prisma as any).systemConfiguration.upsert({
      where: { id: "global_sacco_config" },
      update: {
        forceCriticalSms,
        forceCriticalEmail,
        forceHighEmail,
        apiRateLimitPerMinute: apiRateLimitPerMinute ? Number(apiRateLimitPerMinute) : undefined,
        maintenanceMode,
        africasTalkingUsername,
        africasTalkingApiKey,
        sendGridApiKey,
        updatedBy: adminId // Automatically audit log the Admin who made the change
      },
      create: {
        id: "global_sacco_config",
        forceCriticalSms: forceCriticalSms ?? true,
        forceCriticalEmail: forceCriticalEmail ?? true,
        forceHighEmail: forceHighEmail ?? false,
        apiRateLimitPerMinute: apiRateLimitPerMinute ? Number(apiRateLimitPerMinute) : 100,
        maintenanceMode: maintenanceMode ?? false,
        africasTalkingUsername,
        africasTalkingApiKey,
        sendGridApiKey,
        updatedBy: adminId
      }
    });

    return NextResponse.json({ success: true, config: updatedConfig });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}


========== src/app/api/admin/developers/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const developers = await prisma.user.findMany({
      where: { role: "DEVELOPER" },
      select: {
        id: true,
        name: true,
        email: true
      },
      orderBy: { name: "asc" }
    });

    return NextResponse.json(developers);
  } catch (error: any) {
    console.error("GET Admin Developers Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { name, email, password } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Name, email, and password are required" }, { status: 400 });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 });
    }

    // Hash the password
    const bcrypt = require("bcryptjs");
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create the developer
    const newDeveloper = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: "DEVELOPER"
      }
    });

    return NextResponse.json({
      success: true,
      developer: {
        id: newDeveloper.id,
        name: newDeveloper.name,
        email: newDeveloper.email
      }
    });
  } catch (error: any) {
    console.error("POST Admin Developers Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/admin/members/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const members = await (prisma as any).user.findMany({
      where: { role: "MEMBER" },
      include: {
        memberWallet: true,
        _count: {
          select: {
            transactions: true,
            memberTickets: true,
            loanAccounts: true,
          }
        }
      },
      orderBy: { name: "asc" }
    });

    return NextResponse.json(members);
  } catch (error: any) {
    console.error("GET Admin Members Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/admin/members/[id]/escalate/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { transactionIds, assigneeId, notes } = await req.json();

    if (!transactionIds || !Array.isArray(transactionIds) || transactionIds.length === 0) {
      return NextResponse.json({ error: "No transactions selected" }, { status: 400 });
    }
    if (!assigneeId) {
      return NextResponse.json({ error: "Assignee is required" }, { status: 400 });
    }
    if (!notes) {
      return NextResponse.json({ error: "Notes are required" }, { status: 400 });
    }

    // Verify transactions belong to this member
    const txns = await prisma.transaction.findMany({
      where: {
        id: { in: transactionIds },
        userId: id
      }
    });

    if (txns.length !== transactionIds.length) {
      return NextResponse.json({ error: "Invalid transaction selection" }, { status: 400 });
    }

    // Determine member details
    const member = await prisma.user.findUnique({
      where: { id: id },
      select: { name: true }
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const ticket = await prisma.ticket.create({
      data: {
        source: "SYSTEM",
        category: "TRANSACTION_DISPUTE",
        severity: "CRITICAL", // Derived from transaction dispute category
        memberId: id,
        assigneeId: assigneeId,
        summary: `Transaction Investigation: ${transactionIds.length} flagged transactions for ${member.name}`,
        description: notes,
        metadata: {
          escalatedTransactionIds: transactionIds,
          escalatedBy: session.user.id
        }
      }
    });

    return NextResponse.json({ success: true, ticket });
  } catch (error: any) {
    console.error("POST Admin Escalate Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/admin/members/[id]/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const member = await (prisma as any).user.findUnique({
      where: { id: id },
      include: {
        memberWallet: true,
        transactions: { orderBy: { timestamp: "desc" } },
        loanAccounts: { orderBy: { createdAt: "desc" } },
        memberTickets: { orderBy: { createdAt: "desc" } },
      }
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    return NextResponse.json(member);
  } catch (error: any) {
    console.error("GET Admin Member 360 Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/admin/members/[id]/refund/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { transactionId, reason } = await req.json();

    if (!transactionId || !reason) {
      return NextResponse.json({ error: "Transaction ID and Reason are required" }, { status: 400 });
    }

    // Lookup original transaction
    const originalTx = await (prisma as any).transaction.findUnique({
      where: { id: transactionId }
    });

    if (!originalTx || originalTx.userId !== id) {
      return NextResponse.json({ error: "Transaction not found or does not belong to this member" }, { status: 404 });
    }

    const currentMetadata = originalTx.metadata ? (typeof originalTx.metadata === 'string' ? JSON.parse(originalTx.metadata) : originalTx.metadata) : {};

    if (currentMetadata.refunded) {
      return NextResponse.json({ error: "This transaction has already been refunded" }, { status: 400 });
    }

    if (originalTx.status === "PENDING") {
      return NextResponse.json({ error: "Cannot refund a pending transaction" }, { status: 400 });
    }

    // Execute atomic refund
    const [refundTx, updatedWallet, updatedOriginalTx] = await (prisma as any).$transaction([
      // 1. Create the refund transaction
      (prisma as any).transaction.create({
        data: {
          userId: id,
          amount: originalTx.amount,
          type: "INTERNAL_TRANSFER", // Using existing enum or we can add REFUND later. INTERNAL_TRANSFER is fine for now.
          status: "COMPLETED",
          metadata: {
            refundOf: transactionId,
            reason: reason,
            refundedBy: session.user.id,
            isRefund: true
          }
        }
      }),
      // 2. Add money back to FOSA
      (prisma as any).memberWallet.update({
        where: { userId: id },
        data: {
          withdrawableBalance: { increment: originalTx.amount }
        }
      }),
      // 3. Mark original transaction as refunded
      (prisma as any).transaction.update({
        where: { id: transactionId },
        data: {
          metadata: {
            ...currentMetadata,
            refunded: true,
            refundTransactionId: "TO_BE_LINKED" // we can't self-reference in one transaction array easily, so we just flag it
          }
        }
      })
    ]);
    
    // Update the link
    await (prisma as any).transaction.update({
      where: { id: transactionId },
      data: {
        metadata: {
          ...currentMetadata,
          refunded: true,
          refundTransactionId: refundTx.id
        }
      }
    });

    return NextResponse.json({ success: true, refundTx });
  } catch (error: any) {
    console.error("POST Admin Refund Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/admin/incidents/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const filter = searchParams.get('filter') || 'all';
        const query = searchParams.get('query')?.toLowerCase() || '';

        // Note: For a true scalable system, we would push the search & filter logic here,
        // but for now we return the full array and let the client component filter it
        // just like it previously did on the server.
        const tickets = await prisma.ticket.findMany({
            include: {
                vendor: true,
                assignee: true,
                member: true
            },
            orderBy: { createdAt: "desc" }
        });

        // SELF-HEALING: Ensure DB consistency based on assignments
        // This dynamically corrects tickets that are unassigned but IN_PROGRESS,
        // or assigned but still OPEN, syncing the DB on read.
        for (const t of tickets) {
            if (!t.assigneeId && t.status === "IN_PROGRESS") {
                await prisma.ticket.update({ where: { id: t.id }, data: { status: "OPEN" } });
                t.status = "OPEN";
            } else if (t.assigneeId && t.status === "OPEN") {
                await prisma.ticket.update({ where: { id: t.id }, data: { status: "IN_PROGRESS" } });
                t.status = "IN_PROGRESS";
            }
        }

        return NextResponse.json(tickets, { status: 200 });
    } catch (error) {
        console.error("❌ Failed to fetch incidents:", error);
        return NextResponse.json({ error: "Failed to fetch incidents" }, { status: 500 });
    }
}


========== src/app/api/user/preferences/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    
    // In a real app with NextAuth, you would extract the user ID from the session:
    // const session = await getServerSession();
    // const userId = session.user.id;
    
    // For this MVP, we will hardcode the update to "Alice Admin"
    // Fetch Alice's ID first:
    const adminUser = await prisma.user.findFirst({
      where: { name: "Alice Admin" }
    });

    if (!adminUser) {
      return NextResponse.json({ error: "Admin user not found in database." }, { status: 404 });
    }

    // Update the database with the payload sent from the frontend
    const updatedUser = await prisma.user.update({
      where: { id: adminUser.id },
      data: {
        alertInAppCritical: body.alertInAppCritical,
        alertEmailCritical: body.alertEmailCritical,
        alertInAppHigh: body.alertInAppHigh,
        alertEmailHigh: body.alertEmailHigh,
        alertInAppMedium: body.alertInAppMedium,
        alertEmailMedium: body.alertEmailMedium,
        alertInAppLow: body.alertInAppLow,
        alertEmailLow: body.alertEmailLow,
      }
    });

    return NextResponse.json({ 
      success: true, 
      message: "Preferences saved successfully",
      user: updatedUser 
    });
    
  } catch (error) {
    console.error("Failed to save user preferences:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  // A helper route to fetch Alice's current preferences on page load
  try {
    const adminUser = await prisma.user.findFirst({
      where: { name: "Alice Admin" }
    });

    if (!adminUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(adminUser);
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/utilities/p2p/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const senderId = session.user.id;

    const { recipientId, amount, notes } = await req.json();

    if (!recipientId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid transfer parameters" }, { status: 400 });
    }

    if (senderId === recipientId) {
       return NextResponse.json({ error: "Cannot transfer to self" }, { status: 400 });
    }

    // Execute an ACID-compliant Interactive Transaction
    // If any step in this block fails or throws an error, Prisma rolls back everything.
    const transferResult = await (prisma as any).$transaction(async (tx: any) => {
      
      // 1. Fetch sender's wallet
      const senderWallet = await tx.memberWallet.findUnique({
        where: { userId: senderId }
      });

      if (!senderWallet || senderWallet.withdrawableBalance < amount) {
        throw new Error("Insufficient withdrawable funds");
      }

      // 2. Fetch recipient's wallet
      const recipientWallet = await tx.memberWallet.findUnique({
        where: { userId: recipientId }
      });

      if (!recipientWallet) {
        throw new Error("Recipient wallet not found");
      }

      // 3. Deduct from Sender
      await tx.memberWallet.update({
        where: { userId: senderId },
        data: { withdrawableBalance: senderWallet.withdrawableBalance - amount }
      });

      // 4. Add to Recipient
      await tx.memberWallet.update({
        where: { userId: recipientId },
        data: { withdrawableBalance: recipientWallet.withdrawableBalance + amount }
      });

      // 5. Create Sender Ledger Entry (Debit/OUT)
      const senderTx = await tx.transaction.create({
        data: {
          userId: senderId,
          amount: amount,
          type: "P2P_TRANSFER_OUT",
          status: "COMPLETED",
          metadata: { recipientId, notes }
        }
      });

      // 6. Create Recipient Ledger Entry (Credit/IN)
      await tx.transaction.create({
        data: {
          userId: recipientId,
          amount: amount,
          type: "P2P_TRANSFER_IN",
          status: "COMPLETED",
          // We link the recipient's transaction back to the sender's transaction ID for auditing
          metadata: { senderId, notes, linkedTxId: senderTx.id } 
        }
      });

      return senderTx;
    });

    // 7. Trigger Dual SMS Notifications
    try {
        const { sendSMS } = await import("@/lib/vendors/africastalking");
        
        const sender = await (prisma as any).user.findUnique({ where: { id: senderId }, include: { memberWallet: true } });
        const recipient = await (prisma as any).user.findUnique({ where: { id: recipientId }, include: { memberWallet: true } });

        if (sender && sender.phoneNumber) {
            const senderPhone = sender.phoneNumber.startsWith("+") ? sender.phoneNumber : `+${sender.phoneNumber}`;
            const msg = `Confirmed. You sent Ksh ${amount} to ${recipient.name}. New Balance: Ksh ${sender.memberWallet.withdrawableBalance}.`;
            await sendSMS(senderPhone, msg);
        }

        if (recipient && recipient.phoneNumber) {
            const recipientPhone = recipient.phoneNumber.startsWith("+") ? recipient.phoneNumber : `+${recipient.phoneNumber}`;
            const msg = `You have received Ksh ${amount} from ${sender.name} via SACCO Connect. New Balance: Ksh ${recipient.memberWallet.withdrawableBalance}.`;
            await sendSMS(recipientPhone, msg);
        }
    } catch (smsError) {
        console.error("P2P SMS Error:", smsError);
    }

    return NextResponse.json({ success: true, transaction: transferResult });

  } catch (error: any) {
    // Return a 400 with the exact error thrown inside the transaction (e.g., "Insufficient withdrawable funds")
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}


========== src/app/api/utilities/lookup/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { identifier } = await req.json();

    if (!identifier) {
      return NextResponse.json({ error: "Identifier is required" }, { status: 400 });
    }

    // Secure Lookup: Find the user by their email.
    // We only select safe, non-sensitive fields to return to the frontend.
    const recipient = await (prisma as any).user.findUnique({
      where: { email: identifier },
      select: { id: true, name: true, email: true }
    });

    if (!recipient) {
      return NextResponse.json({ error: "Recipient not found in the SACCO registry" }, { status: 404 });
    }

    // Business Logic: Prevent sending money to yourself
    if (recipient.id === session.user.id) {
      return NextResponse.json({ error: "You cannot transfer funds to yourself" }, { status: 400 });
    }

    return NextResponse.json({
      id: recipient.id,
      name: recipient.name,
      email: recipient.email
    });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}


========== src/app/api/utilities/paybill/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    // billerCode: "KPLC_PREPAID", accountIdentifier: meterNumber
    const { accountIdentifier, amount, billerCode } = await req.json(); 

    if (!accountIdentifier || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid paybill parameters" }, { status: 400 });
    }

    // 1. Database-Level Locking & Deduction (ACID)
    const transactionRecord = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient withdrawable funds for bill payment");
      }

      // Lock and deduct funds
      await tx.memberWallet.update({
        where: { userId },
        data: { withdrawableBalance: wallet.withdrawableBalance - amount }
      });

      // Write pending ledger entry
      return await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "UTILITY_PAYMENT",
          status: "PENDING", // Crucial for long-running utility operations
          metadata: { accountIdentifier, billerCode }
        }
      });
    });

    // 2. External Vendor Integration (Simulated PayBill API)
    // KPLC token generation can take several seconds via external banking aggregators.
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Simulate generation of KPLC token
    const mockGeneratedToken = billerCode === "KPLC_PREPAID" ? 
      `${Math.floor(Math.random() * 9999)}-${Math.floor(Math.random() * 9999)}-${Math.floor(Math.random() * 9999)}-${Math.floor(Math.random() * 9999)}` 
      : null;

    // 3. Update transaction upon Vendor Success
    // We update the metadata column with the freshly generated token
    const finalTx = await (prisma as any).transaction.update({
        where: { id: transactionRecord.id },
        data: {
            status: "COMPLETED",
            metadata: {
                accountIdentifier,
                billerCode,
                generatedToken: mockGeneratedToken,
                clearedAt: new Date().toISOString()
            }
        }
    });

    // 4. Trigger SMS Notification
    const userPhone = (session.user as any).phoneNumber;
    if (userPhone) {
        try {
            const { sendSMS } = await import("@/lib/vendors/africastalking");
            const wallet = await (prisma as any).memberWallet.findUnique({ where: { userId } });
            const formattedPhone = userPhone.startsWith("+") ? userPhone : `+${userPhone}`;
            let smsMessage = `SACCO Connect: Your ${billerCode.replace("_", " ")} bill of Ksh ${amount} has been paid.`;
            if (mockGeneratedToken) {
              smsMessage += ` Token: ${mockGeneratedToken}.`;
            }
            smsMessage += ` Balance: Ksh ${wallet.withdrawableBalance}.`;
            await sendSMS(formattedPhone, smsMessage);
        } catch (smsError) {
            console.error("SMS Error:", smsError);
        }
    }

    return NextResponse.json({ success: true, transaction: finalTx });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}


========== src/app/api/utilities/airtime/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    const { phoneNumber, amount, provider } = await req.json();

    if (!phoneNumber || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid airtime parameters" }, { status: 400 });
    }

    // 1. Database-Level Locking & Deduction (ACID)
    // We must deduct the user's balance FIRST before calling Africa's Talking.
    const transactionRecord = await (prisma as any).$transaction(async (tx: any) => {
      const wallet = await tx.memberWallet.findUnique({ where: { userId } });
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient withdrawable funds for airtime purchase");
      }

      // Deduct funds
      await tx.memberWallet.update({
        where: { userId },
        data: { withdrawableBalance: wallet.withdrawableBalance - amount }
      });

      // Write pending ledger entry
      return await tx.transaction.create({
        data: {
          userId,
          amount,
          type: "AIRTIME_PURCHASE",
          status: "PENDING", 
          metadata: { phoneNumber, provider }
        }
      });
    });

    // 2. External Vendor Integration (Africa's Talking REAL API)
    const apiKey = process.env.AFRICAS_TALKING_API_KEY;
    const username = process.env.AFRICAS_TALKING_USERNAME || "sandbox";

    if (!apiKey) {
      throw new Error("Africa's Talking API Key missing. Please configure .env.local");
    }

    const formattedPhone = phoneNumber.startsWith("+") ? phoneNumber : `+${phoneNumber}`;

    const atResponse = await fetch("https://api.sandbox.africastalking.com/version1/airtime/send", {
      method: "POST",
      headers: {
        "apiKey": apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json"
      },
      body: new URLSearchParams({
        username,
        recipients: JSON.stringify([{ phoneNumber: formattedPhone, amount: `KES ${amount}` }])
      })
    });

    if (!atResponse.ok) {
      const errorText = await atResponse.text();
      throw new Error(`Africa's Talking failed to send airtime: ${errorText}`);
    }

    const atData = await atResponse.json();
    const responseInfo = atData.responses && atData.responses[0] ? atData.responses[0] : {};

    const mockVendorResponse = {
        status: responseInfo.status || "Success",
        requestId: responseInfo.requestId || `ATK-${Math.random().toString(36).substring(7).toUpperCase()}`
    };

    // 3. Mark as Completed upon Vendor Success
    // Only after Africa's Talking replies with a 200 OK do we officially complete the transaction.
    const finalTx = await (prisma as any).transaction.update({
        where: { id: transactionRecord.id },
        data: {
            status: "COMPLETED",
            metadata: {
                phoneNumber,
                provider,
                vendorRequestId: mockVendorResponse.requestId,
                vendorStatus: mockVendorResponse.status
            }
        }
    });

    return NextResponse.json({ success: true, transaction: finalTx });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}


========== src/app/api/loans/apply/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { amount, purpose, durationMonths, guarantorEmail } = await req.json();

    if (!amount || amount <= 0 || !purpose || !guarantorEmail) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // 1. Verify guarantor exists
    const guarantor = await prisma.user.findUnique({
      where: { email: guarantorEmail }
    });

    if (!guarantor) {
      return NextResponse.json({ error: "Guarantor not found in the SACCO registry." }, { status: 404 });
    }

    if (guarantor.id === session.user.id) {
      return NextResponse.json({ error: "You cannot guarantee your own loan." }, { status: 400 });
    }

    // 2. Business Logic Gate: Borrowing Limit Re-check (Server Side Validation)
    const wallet = await (prisma as any).memberWallet.findUnique({
      where: { userId: session.user.id }
    });

    const loans = await (prisma as any).loanAccount.findMany({
      where: { userId: session.user.id, status: "ACTIVE" }
    });

    const totalLoanBalance = loans.reduce((sum: number, loan: any) => sum + loan.outstandingBalance, 0);
    const maxBorrowingPower = (wallet?.depositsBalance || 0) * 3 - totalLoanBalance;

    if (amount > maxBorrowingPower) {
      return NextResponse.json({ 
        error: "Server Error: Requested amount exceeds your SACCO-defined borrowing power." 
      }, { status: 403 });
    }

    // 3. Create Loan Application
    const application = await (prisma as any).loanApplication.create({
      data: {
        userId: session.user.id,
        requestedAmount: Number(amount),
        purpose,
        durationMonths: Number(durationMonths),
        status: "PENDING"
      }
    });

    // 4. Create Guarantor Request
    await (prisma as any).guarantorRequest.create({
      data: {
        loanApplicationId: application.id,
        guarantorId: guarantor.id,
        guaranteedAmount: Number(amount), // Assuming full guarantee for simplicity
        status: "PENDING"
      }
    });

    return NextResponse.json({ 
      success: true, 
      message: "Loan application submitted. Waiting for guarantor approval."
    });

  } catch (error: any) {
    console.error(`Loan Application API Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/loans/default/[id]/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const unwrappedParams = await params;
    const loanId = unwrappedParams.id;

    // Simulate defaulting a loan for demo purposes
    await (prisma as any).loanAccount.update({
      where: { id: loanId },
      data: { status: "DEFAULTED" }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/loans/my-guarantees/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Find all APPROVED GuarantorRequests where I am the guarantor
    const guarantees = await (prisma as any).guarantorRequest.findMany({
      where: { 
        guarantorId: session.user.id,
        status: "APPROVED" 
      },
      include: {
        loanApplication: {
          include: { user: true }
        }
      }
    });

    // Now find the matching LoanAccounts for those applications
    // Since we don't have loanApplicationId in LoanAccount, we match by userId 
    // and take their most recent loan. (A bit hacky but works for demo)
    const activeGuarantees = [];

    // Group guarantees by borrower to prevent duplicating the same loan
    const guaranteesByBorrower = new Map();
    for (const g of guarantees) {
      const borrowerId = g.loanApplication.userId;
      if (!guaranteesByBorrower.has(borrowerId)) {
        guaranteesByBorrower.set(borrowerId, []);
      }
      guaranteesByBorrower.get(borrowerId).push(g);
    }

    for (const [borrowerId, borrowerGuarantees] of guaranteesByBorrower.entries()) {
      // Fetch all active/defaulted loans for this borrower, oldest first
      const borrowerLoans = await (prisma as any).loanAccount.findMany({
        where: { 
          userId: borrowerId,
          status: { in: ["ACTIVE", "DEFAULTED"] }
        },
        orderBy: { createdAt: "asc" }
      });

      // Match them up sequentially so we don't show the same loan 3 times!
      for (let i = 0; i < borrowerLoans.length && i < borrowerGuarantees.length; i++) {
        const loanAccount = borrowerLoans[i];
        const g = borrowerGuarantees[i];
        
        activeGuarantees.push({
          guaranteeId: g.id,
          borrowerName: g.loanApplication.user.name,
          borrowerEmail: g.loanApplication.user.email,
          loanAccountId: loanAccount.id,
          principalAmount: loanAccount.principalAmount,
          outstandingBalance: loanAccount.outstandingBalance,
          status: loanAccount.status,
          guaranteedAmount: g.guaranteedAmount
        });
      }
    }

    return NextResponse.json({ activeGuarantees });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/loans/guarantors/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const requests = await (prisma as any).guarantorRequest.findMany({
      where: { 
        guarantorId: session.user.id,
        status: "PENDING"
      },
      include: {
        loanApplication: {
          include: {
            user: {
              select: { name: true, email: true }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return NextResponse.json({ requests });

  } catch (error: any) {
    console.error(`Guarantor GET API Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/loans/guarantors/[id]/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { action } = await req.json(); // "APPROVE" or "REJECT"

    if (!["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    // NEXT.JS 15 FIX: Unwrap the params promise
    const unwrappedParams = await params;
    const reqId = unwrappedParams.id;

    // 1. Fetch the request to ensure it exists and belongs to this user
    const guarantorReq = await (prisma as any).guarantorRequest.findUnique({
      where: { id: reqId }
    });

    if (!guarantorReq || guarantorReq.guarantorId !== session.user.id) {
      return NextResponse.json({ error: "Request not found or unauthorized" }, { status: 404 });
    }

    // 2. Business Logic Gate: Guarantor Integrity Check
    // If the member approving the loan is currently in DEFAULT on their own loan, block approval.
    if (action === "APPROVE") {
      const myLoans = await (prisma as any).loanAccount.findMany({
        where: { userId: session.user.id, status: "DEFAULTED" }
      });

      if (myLoans.length > 0) {
        return NextResponse.json({ 
          error: "Approval Blocked: You have a defaulted loan account. Per SACCO policy, you cannot act as a guarantor until your own debt is cleared." 
        }, { status: 403 });
      }
    }

    // 3. Update Request Status
    const updatedReq = await (prisma as any).guarantorRequest.update({
      where: { id: reqId },
      data: { status: action === "APPROVE" ? "APPROVED" : "REJECTED" },
      include: { loanApplication: true }
    });

    // 4. In a full system, if APPROVED, we would check if ALL required guarantors have approved.
    // For this prototype, a single approval fully activates the loan.
    if (action === "APPROVE") {
      // Update LoanApplication
      await (prisma as any).loanApplication.update({
        where: { id: updatedReq.loanApplicationId },
        data: { status: "APPROVED" }
      });
      
      // Calculate Flat Rate Interest for the demo
      const principal = updatedReq.loanApplication.requestedAmount;
      const months = updatedReq.loanApplication.durationMonths;
      const totalInterest = principal * 0.12 * (months / 12);
      const totalPayable = principal + totalInterest;

      // Create ACTIVE Loan Account
      await (prisma as any).loanAccount.create({
        data: {
          userId: updatedReq.loanApplication.userId,
          principalAmount: principal,
          outstandingBalance: totalPayable,
          status: "ACTIVE"
        }
      });

      // Disburse funds to borrower's FOSA
      await (prisma as any).memberWallet.update({
        where: { userId: updatedReq.loanApplication.userId },
        data: { withdrawableBalance: { increment: principal } }
      });
    }

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error(`Guarantor Action API Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/loans/repay-guarantee/[id]/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { amount } = await req.json();
    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }

    const unwrappedParams = await params;
    const loanId = unwrappedParams.id;

    // ACID-compliant transaction to deduct from Guarantor's FOSA and pay off the loan
    await (prisma as any).$transaction(async (tx: any) => {
      // 1. Get guarantor's wallet
      const wallet = await tx.memberWallet.findUnique({ where: { userId: session.user.id } });
      if (!wallet || wallet.withdrawableBalance < amount) {
        throw new Error("Insufficient FOSA Liquidity. Please deposit via M-Pesa to FOSA first.");
      }

      // 2. Get the defaulted loan
      const loan = await tx.loanAccount.findUnique({ where: { id: loanId } });
      if (!loan || loan.status !== "DEFAULTED") {
        throw new Error("Loan is not in a DEFAULTED state or does not exist.");
      }

      // 3. Deduct from Guarantor FOSA
      await tx.memberWallet.update({
        where: { userId: session.user.id },
        data: { withdrawableBalance: { decrement: amount } }
      });

      // 4. Reduce loan outstanding balance
      const newOutstanding = Math.max(0, loan.outstandingBalance - amount);
      await tx.loanAccount.update({
        where: { id: loanId },
        data: {
          outstandingBalance: newOutstanding,
          status: newOutstanding === 0 ? "CLEARED" : loan.status
        }
      });

      // 5. Create Ledger Entry for Guarantor
      await tx.transaction.create({
        data: {
          userId: session.user.id,
          amount,
          type: "INTERNAL_TRANSFER",
          status: "COMPLETED",
          metadata: { note: `Guarantor Repayment for Defaulted Loan ${loanId}` }
        }
      });
    });

    return NextResponse.json({ success: true, message: "Guarantor payment successful" });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}


========== src/app/api/loans/my-loans/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const myLoans = await (prisma as any).loanAccount.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" }
    });

    return NextResponse.json({ loans: myLoans });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/dev/escalated-transactions/[ticketId]/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params;
  try {
    const session = await getServerSession(devAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "DEVELOPER") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    // Verify the ticket exists and belongs to this developer
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId }
    });

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    if (ticket.assigneeId !== session.user.id) {
      return NextResponse.json({ error: "Unauthorized: Ticket assigned to another developer" }, { status: 403 });
    }

    // Extract escalated transaction IDs from metadata
    const metadata = ticket.metadata ? (typeof ticket.metadata === 'string' ? JSON.parse(ticket.metadata) : ticket.metadata) : null;
    const escalatedTransactionIds = (metadata as any)?.escalatedTransactionIds;

    if (!escalatedTransactionIds || !Array.isArray(escalatedTransactionIds) || escalatedTransactionIds.length === 0) {
      return NextResponse.json({ transactions: [] });
    }

    // Fetch ONLY the escalated transactions
    const transactions = await prisma.transaction.findMany({
      where: {
        id: { in: escalatedTransactionIds }
      },
      orderBy: { timestamp: "desc" }
    });

    return NextResponse.json({ transactions });
  } catch (error: any) {
    console.error("GET Dev Escalated Transactions Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}


========== src/app/api/export/compliance-pdf/route.ts ==========
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";

export async function POST(req: NextRequest) {
  try {
    // ==========================================
    // STEP 2: ZERO-TRUST ACCESS CONTROL
    // ==========================================
    // In a real production app, we would parse the session token (e.g., NextAuth or JWT).
    // For this simulation, we expect the frontend to pass the User ID in the Authorization header.
    const authHeader = req.headers.get("authorization");
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Unauthorized: Missing authentication token." },
        { status: 401 }
      );
    }

    const userId = authHeader.split(" ")[1];

    // Verify the user exists and check their Role
    const user = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: User does not exist in the system." },
        { status: 401 }
      );
    }

    // Role-based Access Control (RBAC) - Reject if not Admin (acting as Compliance Officer)
    if (user.role !== "ADMIN") {
      // Step 6: Log the unauthorized attempt
      await prisma.ticketActivity.create({
        data: {
          ticketId: "system-audit", // In a real app, this would tie to a System Audit Log table
          userId: user.id,
          type: "SYSTEM_ALERT",
          content: `SECURITY BREACH ATTEMPT: User ${user.email} attempted to generate legal PDF without sufficient privileges.`
        }
      }).catch(() => {}); // Catch safely if ticketId constraint fails

      return NextResponse.json(
        { error: "Forbidden: You do not possess the required Compliance Officer or System Admin clearance." },
        { status: 403 }
      );
    }

    // ==========================================
    // STEP 3: DATA AGGREGATION
    // ==========================================
    // Pull the exact data that the PDF will need to render.
    
    // 1. Fetch Telemetry
    const telemetry = await prisma.systemTelemetry.findMany();
    const config = telemetry.reduce((acc: any, curr: any) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {});

    // 2. Fetch All Compliance Reports (Ordered by date)
    const reports = await prisma.complianceReport.findMany({
      include: { framework: true },
      orderBy: { auditDate: "desc" }
    });

    // 3. Fetch Math Variables to calculate the Audit Readiness Score
    const securityIncidents = await prisma.ticket.findMany({ where: { isSecurityIncident: true } });
    const financialMetrics = await prisma.financialMetric.findMany({ where: { metricType: "LIQUIDITY_RATIO" } });
    
    let totalDeductions = 0;
    const now = new Date().getTime();
    securityIncidents.forEach(incident => {
      const hours = (now - new Date(incident.createdAt).getTime()) / (1000 * 60 * 60);
      if (!incident.cbkReportedAt && hours > 24) totalDeductions += 2.5;
      if (incident.containsPII && !incident.dpaNotifiedAt && hours > 72) totalDeductions += 5.0;
    });
    financialMetrics.forEach(metric => {
      if (metric.isBelowTarget) totalDeductions += 10.0;
    });
    const auditReadiness = Math.max(0, 100.0 - totalDeductions);

    // ==========================================
    // STEP 4: PDF DOCUMENT GENERATION (pdf-lib)
    // ==========================================
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    
    let page = pdfDoc.addPage([595.28, 841.89]); // A4 Size
    let { width, height } = page.getSize();
    let currentY = height - 50;

    const drawText = (text: string, x: number, y: number, size: number, isBold = false, color = rgb(0,0,0)) => {
      page.drawText(text, { x, y, size, font: isBold ? fontBold : font, color });
    };

    // --- WATERMARK (CONFIDENTIAL) ---
    page.drawText("CONFIDENTIAL", {
      x: 100,
      y: 300,
      size: 60,
      font: fontBold,
      color: rgb(0.9, 0.9, 0.9),
      rotate: degrees(45),
    });

    // --- SECTION 1: EXECUTIVE SUMMARY ---
    drawText("SACCO Connect ITSM", 40, currentY, 22, true);
    currentY -= 20;
    drawText("Q3 2026 Regulatory Compliance Report", 40, currentY, 14, false, rgb(0.4, 0.4, 0.4));
    currentY -= 20;
    drawText(`Generated By: ${user.name} (${user.email})`, 40, currentY, 10);
    currentY -= 15;
    drawText(`Timestamp: ${new Date().toISOString()}`, 40, currentY, 10);
    
    currentY -= 30;
    // Score Highlight Box
    page.drawRectangle({
      x: 40, y: currentY - 10, width: 515, height: 25,
      color: auditReadiness >= 85 ? rgb(0.9, 1, 0.9) : rgb(1, 0.9, 0.9)
    });
    drawText(`LIVE AUDIT READINESS SCORE: ${auditReadiness.toFixed(1)}%`, 50, currentY - 2, 12, true);

    // --- SECTION 2: INFRASTRUCTURE TELEMETRY ---
    currentY -= 50;
    drawText("Infrastructure Declaration:", 40, currentY, 12, true);
    currentY -= 15;
    drawText(`Data Localization: ${config["DATA_LOCALIZATION"] || "N/A"}`, 40, currentY, 10);
    currentY -= 15;
    drawText(`Encryption Standard: ${config["ENCRYPTION_STANDARD"] || "N/A"}`, 40, currentY, 10);
    currentY -= 15;
    drawText(`Retention Policy: ${config["RETENTION_POLICY"] || "N/A"}`, 40, currentY, 10);

    // --- SECTION 3: THE AUDIT LEDGER TABLE ---
    currentY -= 40;
    drawText("Formal Audit Ledger (System Generated):", 40, currentY, 12, true);
    currentY -= 20;

    // Table Headers
    const headers = ["Report ID", "Framework", "Status", "Audit Date"];
    const colX = [40, 160, 320, 440];
    
    headers.forEach((header, i) => drawText(header, colX[i], currentY, 10, true));
    currentY -= 10;
    page.drawLine({ start: { x: 40, y: currentY }, end: { x: 555, y: currentY }, thickness: 1, color: rgb(0.7,0.7,0.7) });
    currentY -= 15;

    // Table Rows
    for (const r of reports) {
      if (currentY < 50) {
        // Pagination logic: add new page if we run out of space
        page = pdfDoc.addPage([595.28, 841.89]);
        currentY = height - 50;
        headers.forEach((header, i) => drawText(header, colX[i], currentY, 10, true));
        currentY -= 10;
        page.drawLine({ start: { x: 40, y: currentY }, end: { x: 555, y: currentY }, thickness: 1, color: rgb(0.7,0.7,0.7) });
        currentY -= 15;
      }
      
      drawText(r.reportCode.substring(0, 15), colX[0], currentY, 9);
      drawText(r.framework.abbreviation, colX[1], currentY, 9);
      drawText(r.status, colX[2], currentY, 9);
      drawText(new Date(r.auditDate).toLocaleDateString(), colX[3], currentY, 9);
      currentY -= 15;
    }

    // --- LEGAL PROOFING ---
    const pages = pdfDoc.getPages();
    pages.forEach((p, idx) => {
      p.drawText(`Doc Hash: a3f9b2c8... | Page ${idx + 1} of ${pages.length}`, {
        x: 40, y: 20, size: 8, font: font, color: rgb(0.5, 0.5, 0.5)
      });
    });

    // ==========================================
    // STEP 6: THE INVISIBLE AUDIT LOG
    // ==========================================
    await prisma.ticketActivity.create({
      data: {
        ticketId: "system-audit", // Mock ID for simulation
        userId: user.id,
        type: "SYSTEM_ALERT",
        content: `LEGAL PDF GENERATED: User ${user.name} successfully exported the Q3 Compliance PDF.`
      }
    }).catch(() => {});

    // Convert PDF to Uint8Array to stream to client
    const pdfBytes = await pdfDoc.save();

    return new NextResponse(pdfBytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="SACCO_Compliance_Report_${Date.now()}.pdf"`,
      },
    });

  } catch (error) {
    console.error("PDF Export Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error during PDF generation." },
      { status: 500 }
    );
  }
}


========== src/app/api/tickets/route.ts ==========
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { vendorId, severity, summary, description } = body;

        // Basic validation
        if (!vendorId || !severity || !summary) {
            return NextResponse.json(
                { error: "vendorId, severity, and summary are required" },
                { status: 400 }
            );
        }

        // --- DYNAMIC SLA CALCULATION ---
        // Enterprise rule: CRITICAL = 4 hrs, MEDIUM = 12 hrs, LOW = 24 hrs
        let hoursToBreach = 24;
        if (severity === "CRITICAL") hoursToBreach = 4;
        if (severity === "MEDIUM") hoursToBreach = 12;
        
        const slaBreachAt = new Date(Date.now() + hoursToBreach * 60 * 60 * 1000);
        // -------------------------------

        const ticket = await prisma.ticket.create({
            data: {
                vendorId,
                severity,
                summary,
                description: description || "",
                slaBreachAt, // Injecting the calculated timer!
            },
        });

        return NextResponse.json(ticket, { status: 201 });
    } catch (error) {
        console.error("Failed to create ticket:", error);
        return NextResponse.json(
            { error: "Failed to create ticket" },
            { status: 500 }
        );
    }
}


========== src/app/api/public/get-role/route.ts ==========
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const { email } = await req.json();
    if (!email) {
      return NextResponse.json({ error: "Email required" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { role: true }
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ role: user.role });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}


========== src/app/(member)/member/requests/page.tsx ==========
"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { toast } from "react-hot-toast";
import { format } from "date-fns";

export default function MemberRequestsPage() {
  const { data: tickets = [], error, isLoading, mutate } = useSWR("/api/member/requests", fetcher);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    category: "",
    summary: "",
    description: ""
  });

  const CATEGORIES = [
    { label: "Select an issue category...", value: "" },
    { label: "M-Pesa / Financial Failure", value: "MPESA_FAILURE" },
    { label: "Transaction Dispute", value: "TRANSACTION_DISPUTE" },
    { label: "KPLC Tokens Not Received", value: "UTILITY_NOT_RECEIVED" },
    { label: "Airtime Not Received", value: "AIRTIME_NOT_RECEIVED" },
    { label: "Loan Approval Delay", value: "LOAN_DELAY" },
    { label: "Account / Profile Issue", value: "ACCOUNT_ISSUE" },
    { label: "General Inquiry", value: "GENERAL" }
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.category || !formData.summary || !formData.description) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Submitting your request...");

    try {
      const res = await fetch("/api/member/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });

      if (!res.ok) {
        throw new Error("Failed to submit request");
      }

      toast.success("Request submitted successfully", { id: toastId });
      setFormData({ category: "", summary: "", description: "" });
      setIsModalOpen(false);
      mutate(); // Refresh the list
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "OPEN":
        return <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold tracking-wider">OPEN</span>;
      case "IN_PROGRESS":
        return <span className="px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-bold tracking-wider animate-pulse">IN PROGRESS</span>;
      case "RESOLVED":
        return <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold tracking-wider">RESOLVED</span>;
      case "CLOSED":
        return <span className="px-2.5 py-1 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-[10px] font-bold tracking-wider">CLOSED</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-[10px] font-bold tracking-wider">{status}</span>;
    }
  };

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto space-y-6">
      
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Support Requests</h1>
          <p className="text-sm text-slate-400 mt-1">
            Track your open issues or raise a new request to the IT Service Desk.
          </p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 px-5 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex items-center gap-2 whitespace-nowrap"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          Raise New Request
        </button>
      </div>

      {/* Main Content Area */}
      <div className="bg-slate-800/50 backdrop-blur-xl border border-slate-600/30 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        
        {/* Ambient Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-[80px] -z-10 pointer-events-none" />
        
        {isLoading ? (
          <div className="py-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
             <svg className="animate-spin h-8 w-8 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
             </svg>
            Loading your requests...
          </div>
        ) : error ? (
          <div className="py-12 text-center text-red-400">
            Failed to load requests. Please try again later.
          </div>
        ) : !Array.isArray(tickets) || tickets.length === 0 ? (
          <div className="py-16 text-center flex flex-col items-center">
            <div className="w-16 h-16 bg-slate-800/80 rounded-full flex items-center justify-center mb-4 border border-slate-700/50 text-slate-500">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-white mb-1">No requests found</h3>
            <p className="text-sm text-slate-400 max-w-sm">
              You haven't raised any support tickets yet. If you experience an issue, use the button above to report it.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-700/50 text-slate-400 text-xs uppercase tracking-wider font-semibold">
                  <th className="pb-4 pl-4 font-semibold w-1/4">Issue Category</th>
                  <th className="pb-4 font-semibold w-1/3">Summary</th>
                  <th className="pb-4 font-semibold text-center">Status</th>
                  <th className="pb-4 pr-4 font-semibold text-right">Date Raised</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {tickets.map((ticket: any) => (
                  <tr 
                    key={ticket.id} 
                    className="hover:bg-slate-800/40 transition-colors group cursor-pointer"
                    onClick={() => window.location.href = `/member/requests/${ticket.id}`}
                  >
                    <td className="py-4 pl-4 text-sm">
                       <span className="text-slate-300 font-medium bg-slate-800/80 border border-slate-700/50 px-2.5 py-1 rounded-lg inline-block">
                         {CATEGORIES.find(c => c.value === ticket.category)?.label || ticket.category || "General"}
                       </span>
                    </td>
                    <td className="py-4">
                      <div className="text-slate-200 font-medium truncate max-w-sm group-hover:text-blue-300 transition-colors">
                        {ticket.summary}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-sm mt-0.5">
                        {ticket.description}
                      </div>
                    </td>
                    <td className="py-4 text-center align-middle">
                      {getStatusBadge(ticket.status)}
                    </td>
                    <td className="py-4 pr-4 text-right text-xs text-slate-400 tabular-nums">
                      {format(new Date(ticket.createdAt), "MMM d, yyyy • HH:mm")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Request Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-600 rounded-3xl w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col">
            
            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/80">
              <div>
                <h3 className="text-xl font-bold text-white">Raise New Request</h3>
                <p className="text-xs text-slate-400 mt-1">Provide details so our IT Service Desk can assist you.</p>
              </div>
              <button 
                onClick={() => !isSubmitting && setIsModalOpen(false)}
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
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value})}
                  required
                  disabled={isSubmitting}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 px-4 text-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all appearance-none"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat.label} value={cat.value}>{cat.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Brief Summary</label>
                <input 
                  type="text"
                  placeholder="e.g., Bought KPLC tokens but no SMS received"
                  value={formData.summary}
                  onChange={e => setFormData({...formData, summary: e.target.value})}
                  required
                  disabled={isSubmitting}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 px-4 text-white font-medium placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Detailed Description</label>
                <textarea 
                  placeholder="Provide any relevant details, account numbers, or exact times to help us investigate faster..."
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                  required
                  disabled={isSubmitting}
                  rows={4}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 px-4 text-white font-medium placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all resize-none"
                />
              </div>

              <div className="mt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl font-semibold text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !formData.category || !formData.summary || !formData.description}
                  className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-400 text-white font-bold py-2.5 px-6 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex justify-center items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Submitting...
                    </>
                  ) : "Submit Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}


========== src/app/(member)/member/requests/actions.ts ==========
"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function postMemberReplyAction(ticketId: string, content: string) {
  if (!content || content.trim() === "") return;

  const session = await getServerSession(memberAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      type: "COMMENT",
      content,
      isPublic: true, // Always true for members
      userId: session.user.id
    }
  });

  // Revalidate both the member view and the developer view
  revalidatePath(`/member/requests/${ticketId}`);
  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/developer/incidents/${ticketId}`);
}


========== src/app/(member)/member/requests/[id]/page.tsx ==========
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import { MemberActivityInput } from "@/components/MemberActivityInput";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = 'force-dynamic';

export default async function MemberRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  
  const session = await getServerSession(memberAuthOptions);
  if (!session?.user) {
    redirect("/login");
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      activities: {
        where: { isPublic: true },
        orderBy: { createdAt: 'asc' },
        include: { user: true }
      },
      assignee: true
    }
  });

  if (!ticket || ticket.memberId !== session.user.id) {
    redirect("/member/requests");
  }

  const isResolved = ticket.status === "RESOLVED" || ticket.status === "CLOSED";

  // Fetch linked transactions if they exist
  const metadata = ticket.metadata ? (typeof ticket.metadata === 'string' ? JSON.parse(ticket.metadata) : ticket.metadata) : null;
  const escalatedTxnIds = (metadata as any)?.escalatedTransactionIds || [];
  let linkedTransactions: any[] = [];
  if (escalatedTxnIds.length > 0) {
    linkedTransactions = await prisma.transaction.findMany({
      where: { id: { in: escalatedTxnIds } },
      orderBy: { timestamp: 'desc' }
    });
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "OPEN":
        return <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-bold tracking-wider">OPEN</span>;
      case "IN_PROGRESS":
        return <span className="px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold tracking-wider animate-pulse">IN PROGRESS</span>;
      case "RESOLVED":
        return <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold tracking-wider">RESOLVED</span>;
      case "CLOSED":
        return <span className="px-3 py-1 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-xs font-bold tracking-wider">CLOSED</span>;
      default:
        return <span className="px-3 py-1 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-xs font-bold tracking-wider">{status}</span>;
    }
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto space-y-6">
      <AutoRefresh intervalMs={3000} />
      
      {/* Header & Back Button */}
      <div className="flex flex-col gap-4">
        <Link 
          href="/member/requests"
          className="text-slate-400 hover:text-white transition-colors flex items-center gap-2 text-sm w-fit"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          Back to Requests
        </Link>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-white tracking-tight">{ticket.summary}</h1>
          {getStatusBadge(ticket.status)}
        </div>
        <p className="text-slate-400 text-sm">
          Submitted on {format(new Date(ticket.createdAt), "MMMM d, yyyy 'at' h:mm a")}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Details */}
        <div className="col-span-1 lg:col-span-1 space-y-6">
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/50 rounded-2xl p-6 shadow-lg">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Request Details</h3>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Category</p>
                <p className="text-sm text-slate-200 mt-1">{ticket.category || "General"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Description</p>
                <p className="text-sm text-slate-300 mt-1 whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Assigned Agent</p>
                <p className="text-sm text-slate-200 mt-1">{ticket.assignee ? ticket.assignee.name : "Pending Assignment"}</p>
              </div>
            </div>
          </div>

          {/* Linked Transactions Panel */}
          {linkedTransactions.length > 0 && (
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/50 rounded-2xl p-6 shadow-lg">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
                <svg className="w-4 h-4 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                Linked Evidence
              </h3>
              <div className="space-y-3">
                {linkedTransactions.map(tx => (
                  <div key={tx.id} className="bg-slate-900/60 border border-slate-700 rounded-xl p-3 flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-slate-300">{tx.type.replace(/_/g, " ")}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded text-rose-400 bg-rose-500/10 border border-rose-500/20">{tx.status}</span>
                    </div>
                    <span className="text-sm font-bold text-white">KSh {tx.amount.toLocaleString()}</span>
                    <span className="text-[10px] font-mono text-slate-500 mt-1">ID: {tx.id.split('-')[0].toUpperCase()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Conversation */}
        <div className="col-span-1 lg:col-span-2">
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/50 rounded-2xl p-6 shadow-lg h-full flex flex-col min-h-[500px]">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-6 flex items-center gap-2">
              <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" />
              </svg>
              Conversation
            </h3>
            
            <div className="flex-1 space-y-6 overflow-y-auto mb-6 pr-2 scrollbar-thin scrollbar-thumb-slate-600">
              {ticket.activities.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-3 opacity-60">
                  <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                  <p className="text-sm">No messages yet. Support will reply here.</p>
                </div>
              ) : (
                ticket.activities.map(activity => {
                  const isMe = activity.userId === session.user.id;
                  
                  return (
                    <div key={activity.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-center gap-2 mb-1.5 px-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {isMe ? "You" : (activity.user?.name || "Support Team")}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {format(new Date(activity.createdAt), "h:mm a")}
                        </span>
                      </div>
                      <div 
                        className={`px-4 py-3 rounded-2xl max-w-[85%] text-sm shadow-sm leading-relaxed ${
                          isMe 
                            ? "bg-blue-600 text-white rounded-br-sm" 
                            : "bg-slate-700/80 border border-slate-600/50 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        {activity.content}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Input Area */}
            {!isResolved ? (
              <MemberActivityInput ticketId={ticket.id} />
            ) : (
              <div className="mt-4 pt-4 border-t border-slate-700/60 text-center">
                <span className="inline-block bg-emerald-500/10 text-emerald-400 px-4 py-2 rounded-lg text-sm font-medium border border-emerald-500/20">
                  This request has been resolved.
                </span>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}


========== src/app/(member)/member/transactions/page.tsx ==========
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


========== src/app/(member)/member/dividends/page.tsx ==========
export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import DividendDashboard from "@/components/DividendDashboard";

export default async function DividendsPage() {
  const session = await getServerSession(memberAuthOptions);
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;

  // 1. Fetch Wallet
  const wallet = await (prisma as any).memberWallet.findUnique({
    where: { userId }
  });

  if (!wallet) redirect("/member");

  // 2. Fetch History (ensure it exists)
  let history = await (prisma as any).dividendHistory.findMany({
    orderBy: { financialYear: "asc" }
  });

  if (history.length === 0) {
    await (prisma as any).dividendHistory.createMany({
      data: [
        { financialYear: 2023, shareCapitalRate: 0.10, depositInterestRate: 0.07 },
        { financialYear: 2024, shareCapitalRate: 0.12, depositInterestRate: 0.08 },
        { financialYear: 2025, shareCapitalRate: 0.115, depositInterestRate: 0.082 },
      ]
    });
    history = await (prisma as any).dividendHistory.findMany({
      orderBy: { financialYear: "asc" }
    });
  }

  const latestHistory = history[history.length - 1];

  const projectedShareDividend = wallet.shareCapitalBalance * latestHistory.shareCapitalRate;
  const projectedDepositInterest = wallet.depositsBalance * latestHistory.depositInterestRate;
  const totalPayout = projectedShareDividend + projectedDepositInterest;

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            Member Equity
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight flex items-center justify-center gap-3">
            Dividend & Reinvestment Engine
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Track SACCO financial performance and manage your annual payout allocations.
          </p>
        </div>

        <DividendDashboard 
          history={history}
          wallet={wallet}
          latestRates={latestHistory}
          projectedShareDividend={projectedShareDividend}
          projectedDepositInterest={projectedDepositInterest}
          totalPayout={totalPayout}
          initialPreference={wallet.dividendPreference}
        />
      </div>
    </>
  );
}


========== src/app/(member)/member/utilities/page.tsx ==========
export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import UtilityEngine from "@/components/UtilityEngine";

export default async function UtilitiesPage() {
  const session = await getServerSession(memberAuthOptions);
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;

  // 1. Fetch Wallet to get the FOSA Withdrawable Balance
  const wallet = await (prisma as any).memberWallet.findUnique({
    where: { userId }
  });

  if (!wallet) redirect("/member");

  return (
    <>
      <div className="w-full flex flex-col">
        {/* Header Section */}
        <div className="flex flex-col items-center justify-center space-y-3 mb-10 text-center relative z-10 w-full mt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
            FOSA Liquidity Account
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight">
            Utilities & Payments
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Spend directly from your withdrawable SACCO balance. Pay bills, buy airtime, or send money instantly.
          </p>
        </div>

        {/* The Interactive Client Component Engine */}
        <UtilityEngine 
          withdrawableBalance={wallet.withdrawableBalance} 
          userPhone={(session.user as any)?.phoneNumber || ""}
        />
      </div>
    </>
  );
}


========== src/app/(member)/member/loans/page.tsx ==========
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


========== src/app/(member)/member/page.tsx ==========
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


========== src/app/(member)/member/profile/page.tsx ==========
"use client";

import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function MemberProfilePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    await signOut({ callbackUrl: "/login" });
  };

  if (status === "loading") {
    return <div className="p-8 text-white">Loading profile...</div>;
  }

  if (!session?.user) {
    return <div className="p-8 text-red-400">Please log in to view this page.</div>;
  }

  const user = session.user as any;

  return (
    <div className="w-full max-w-2xl mx-auto py-8">
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-8 shadow-xl">
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-700/50">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-3xl shadow-lg select-none">
            {user.name?.substring(0, 2).toUpperCase() || "GU"}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">{user.name || "Guest User"}</h1>
            <p className="text-slate-400 font-medium">{user.role}</p>
          </div>
        </div>

        <div className="space-y-6 mb-10">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Email Address</label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium">
              {user.email}
            </div>
          </div>
          
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Registered Phone Number</label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium">
              {user.phoneNumber || "Not provided"}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleSignOut}
            disabled={isLoggingOut}
            className="flex items-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-bold py-3 px-6 rounded-xl transition-colors border border-red-500/20 hover:border-red-500/40 disabled:opacity-50"
          >
            {isLoggingOut ? (
              "Signing out..."
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
                Sign Out
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}


========== src/app/(member)/layout.tsx ==========
import MemberSidebar from "@/components/MemberSidebar";
import { Toaster } from "react-hot-toast";

export default function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 font-mono relative overflow-x-hidden text-slate-800 antialiased selection:bg-blue-500 selection:text-white">
      {/* Toast Notification Provider */}
      <Toaster 
        position="top-right" 
        toastOptions={{ 
          style: { 
            background: '#1e293b', 
            color: '#f8fafc', 
            border: '1px solid #334155',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '13px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
          } 
        }} 
      />

      {/* Ambient Background Blur Orbs */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-blue-400/20 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-[600px] h-[600px] rounded-full bg-emerald-400/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-[650px] h-[650px] rounded-full bg-indigo-400/10 blur-[140px] pointer-events-none" />
      </div>

      {/* Floating Shell Components */}
      <MemberSidebar />

      {/* Main Canvas Area */}
      <main className="mt-20 md:mt-8 ml-[288px] mr-4 mb-4 relative z-10 flex flex-col min-h-[calc(100vh-2.5rem)]">
        <div className="w-full flex-1 bg-slate-900/40 backdrop-blur-xl border border-slate-700/40 rounded-3xl p-6 shadow-2xl relative overflow-hidden flex flex-col">
          {/* Ambient Glowing Blur Orb for Glass Refraction */}
          <div className="absolute w-96 h-96 bg-blue-600/10 blur-[100px] pointer-events-none rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          
          <div className="relative z-10 w-full flex-1 flex flex-col">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}


========== src/app/unauthorized/page.tsx ==========
import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-[#0d1321] text-[#dde2f6] flex flex-col items-center justify-center font-mono" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <div className="max-w-md w-full bg-[#080e1c] p-8 rounded-xl border border-red-500/20 shadow-2xl text-center">
        <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold mb-4 tracking-wider">SECURITY CLEARANCE DENIED</h1>
        <p className="text-[#8d90a0] mb-8 text-[13px] leading-relaxed">
          Your current Role-Based Access Control (RBAC) level does not permit entry into this zone. This incident has been logged.
        </p>
        <Link 
          href="/"
          className="inline-flex items-center gap-2 bg-[#242a39] hover:bg-[#2f3544] text-[#dde2f6] px-6 py-3 rounded-lg border border-[#434655]/30 transition-all font-semibold tracking-wider text-[12px]"
        >
          <span>Return to Dashboard</span>
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
             <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
          </svg>
        </Link>
      </div>
    </div>
  );
}


========== src/app/globals.css ==========
@import "tailwindcss";

:root {
  --background: #ffffff;
  --foreground: #171717;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}

@media (prefers-color-scheme: dark) {
  :root {
    --background: #0a0a0a;
    --foreground: #ededed;
  }
}

body {
  background: var(--background);
  color: var(--foreground);
  font-family: Arial, Helvetica, sans-serif;
}

.no-scrollbar::-webkit-scrollbar {
  display: none;
}

.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

========== src/app/(developer)/layout.tsx ==========
import DevSidebar from "@/components/DevSidebar";
import { Toaster } from "react-hot-toast";

// The Developer Portal Layout is the master shell that wraps every single
// page inside the /(developer)/ route group. It is the structural twin of
// the Admin DashboardLayout, but it mounts DevSidebar instead of Sidebar.
// This one component swap is what gives the entire Developer Portal
// its separate identity while sharing the exact same visual language.
export default function DeveloperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The outermost div is the full-screen canvas.
    // "min-h-screen" guarantees it stretches to at least the full viewport height,
    // even if the page content is very short.
    //
    // "bg-slate-50" is a very light warm gray — the same base background as the
    // Admin Portal. Both portals feel like they live in the same design system.
    //
    // "font-mono" sets JetBrains Mono as the default font for all text inside
    // this layout, flowing down to every child page via CSS inheritance.
    //
    // "overflow-x-hidden" prevents horizontal scrollbars from appearing if any
    // child element accidentally bleeds out of the viewport.
    //
    // "antialiased" enables subpixel font smoothing — this is what makes text
    // look crisp and premium on high-resolution screens (like MacBook Retinas).
    //
    // "selection:bg-violet-500 selection:text-white" customizes the text highlight
    // color. In the Admin Portal, selected text has a blue highlight. Here, it's
    // violet — reinforcing the Developer Portal identity even in micro-details.
    <div className="min-h-screen bg-slate-50 font-mono relative overflow-x-hidden text-slate-800 antialiased selection:bg-violet-500 selection:text-white">

      {/* ── Toast Notification Provider ─────────────────────────────────────────
          The <Toaster /> component from react-hot-toast sets up an invisible
          portal that listens for toast() function calls anywhere in the app.
          
          "position='top-right'" anchors all toast notifications to the
          top-right corner of the screen, which is a UX convention that avoids
          covering the main content area.
          
          The toastOptions style overrides the default white toast with a dark
          slate background and white text — matching our dark terminal aesthetic
          instead of the library's bright white default.
      ─────────────────────────────────────────────────────────────────────── */}
      <Toaster
        position="top-right"
        toastOptions={{ 
          style: { 
            background: '#1e293b', 
            color: '#f8fafc', 
            border: '1px solid #334155',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '13px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
          } 
        }} 
      />

      {/* ── Ambient Background Blur Orbs ─────────────────────────────────────────
          These three divs create the subtle, ambient glowing orbs visible in
          the background of every portal page. They use a technique called
          "CSS blur orbs" — a div with a background color and an enormous
          blur radius creates a soft, atmospheric glow effect.
          
          "fixed inset-0" anchors this container to the viewport so the orbs
          stay in the same position as the user scrolls — they are part of the
          "environment", not the content.
          
          "pointer-events-none" is critical: it makes the orb divs completely
          invisible to mouse events. Without this, the orbs would intercept
          all clicks in their (enormous) area and make buttons unclickable.
          
          "z-0" pushes the orbs behind all content (z-index: 0).
          
          The violet/purple orbs replace the blue/emerald/indigo orbs from the
          Admin Portal. This is the ambient color shift that makes the Developer
          Portal feel "cooler" and more technical at a subliminal level.
      ─────────────────────────────────────────────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-violet-400/20 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-[600px] h-[600px] rounded-full bg-purple-400/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-[650px] h-[650px] rounded-full bg-indigo-400/10 blur-[140px] pointer-events-none" />
      </div>

      {/* ── DevSidebar ───────────────────────────────────────────────────────────
          This is the single most important architectural decision in this file.
          
          In the Admin Portal layout, this line reads: <Sidebar />
          Here, it reads: <DevSidebar />
          
          That one component swap is what separates the two portals entirely.
          The DevSidebar is "fixed" positioned inside its own CSS, so it floats
          on the left side of the screen independently of this layout's flex/grid.
          This means it renders correctly no matter how deep a developer navigates.
      ─────────────────────────────────────────────────────────────────────── */}
      <DevSidebar />

      {/* ── Main Content Canvas ──────────────────────────────────────────────────
          The <main> tag is a semantic HTML5 landmark element.
          Screen readers and accessibility tools use it to identify the primary
          content region of the page — it should appear exactly once per page.
          
          "mt-14" — margin-top of 56px. Unlike the Admin Portal which has a
          Header bar (requiring mt-28), the Developer Portal has NO top Header.
          Developers are engineers; they don't need the "New Ticket" button or
          the vendor quick-search bar. The slimmer top margin reclaims that space.
          
          "ml-[288px]" — a custom margin-left of 288px. This is precisely the
          width of the DevSidebar (256px / w-64) plus its left gap (16px / left-4)
          plus 16px of breathing room. Without this margin, the main content
          would render hidden behind the sidebar.
          
          "mr-4 mb-4" — 16px margins on the right and bottom, matching the
          sidebar's own right and bottom gaps to create a consistent floating
          frame effect around all content.
          
          "relative z-10" — positions the main content above the z-0 ambient
          orbs, ensuring the orbs stay decorative background elements and never
          overlap interactive content.
          
          {children} is the React "slot" pattern. Whatever page Next.js is
          rendering (e.g., /developer/page.tsx, /developer/api-keys/page.tsx)
          gets injected here at runtime. The layout acts as a persistent frame;
          only the children swap out as the developer navigates between pages.
      ─────────────────────────────────────────────────────────────────────── */}
      {/* ── Main Content Area ──────────────────────────────────────────────────
          The outer <div> establishes the page positioning (same margins as before).
          Inside it, the "Widget Canvas" is the dark frosted glass slab that
          all content sits on top of — exactly like the analytics page.
          
          The inner content (children) then renders INSIDE this glass container,
          and each individual widget card uses a second, slightly more opaque
          glass layer on top, creating the layered depth effect you see in the
          analytics page.
      ─────────────────────────────────────────────────────────────────────── */}
      <div className="mt-14 ml-[288px] mr-4 mb-4 relative z-10">

        {/* ── The Dark Glassmorphism Widget Canvas ────────────────────────────
            This is the exact same outer container from analytics/page.tsx.
            
            "bg-slate-800/50"   — dark slate at 50% opacity, revealing the
                                  violet orbs glowing through from behind.
            "backdrop-blur-2xl" — applies a very strong CSS blur to everything
                                  behind this element. This is what creates the
                                  "frosted glass" effect — the background is not
                                  hidden, it's blurred through the panel.
            "border border-slate-500/40" — a thin, semi-transparent border that
                                  catches the ambient light and creates the
                                  "glassy edge" highlight you see on the screen.
            "rounded-3xl"       — very rounded corners (24px) for a premium,
                                  modern card shape.
            "shadow-[...]"      — a custom deep shadow for elevation.
            "inset 0 1px 0 rgba(255,255,255,0.1)" — the critical secret:
                                  this inset box-shadow adds a 1px bright line
                                  along the TOP EDGE of the panel, simulating
                                  light reflecting off glass from above.
        ─────────────────────────────────────────────────────────────────── */}
        <div
          className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden min-h-[calc(100vh-5rem)]"
          style={{
            boxShadow:
              "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
          }}
        >
          {/* Inner Ambient Glow Orbs — these sit INSIDE the canvas and add
              depth to the dark glass surface itself. The violet orbs match
              the Developer Portal's identity color. */}
          <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-violet-600/10 blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-purple-500/10 blur-[90px] pointer-events-none" />

          {/* "relative z-10" ensures all page content renders ABOVE the
              inner glow orbs, which are positioned absolutely at z-0. */}
          <div className="relative z-10">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}


========== src/app/(developer)/developer/webhook-logs/page.tsx ==========
import { prisma } from "@/lib/prisma";
import Link from "next/link";

// ─── Type Helper ──────────────────────────────────────────────────────────────
// We define a local type that describes the exact shape of data returned by our
// Prisma query below. TypeScript uses this to catch errors at compile time —
// if we ever try to access a property that doesn't exist (like log.vendorName
// instead of log.vendor.name), the editor will underline it in red immediately,
// before you even run the app. This is the core value of TypeScript.
type WebhookLogWithVendor = {
  id: string;
  timestamp: Date;
  eventType: string;
  targetEndpoint: string;
  payload: any;
  errorMessage: string;
  statusCode: string | null;
  resolved: boolean;
  vendor: { id: string; name: string };
};

// ─── Helper: HTTP Status Color ─────────────────────────────────────────────────
// This helper maps an HTTP status code string to a Tailwind color class.
// 2xx = success (green), 4xx = client error (amber), 5xx = server error (red),
// null/unknown = neutral grey.
function getStatusColor(code: string | null): string {
  if (!code) return "bg-slate-700 text-slate-300";
  const num = parseInt(code);
  if (num >= 200 && num < 300) return "bg-emerald-500/20 text-emerald-400";
  if (num >= 400 && num < 500) return "bg-amber-500/20 text-amber-400";
  if (num >= 500) return "bg-red-500/20 text-red-400";
  return "bg-slate-700 text-slate-300";
}

function getIntegrationStatus(logs: { statusCode: number }[]) {
  if (logs.length === 0) return { label: "NO DATA" };
  const recent = logs.slice(0, 10);
  const failures = recent.filter((l) => l.statusCode >= 400).length;
  const failureRate = failures / recent.length;

  if (failureRate === 0)  return { label: "OPERATIONAL" };
  if (failureRate < 0.3) return { label: "DEGRADED" };
  return                        { label: "OUTAGE" };
}

// ─── The Page (Server Component) ──────────────────────────────────────────────
// This page accepts a special "searchParams" prop from Next.js.
// When a developer visits /developer/webhook-logs?vendor=abc123&resolved=false,
// Next.js automatically parses the URL query string and passes it into the page
// as { vendor: "abc123", resolved: "false" } — ready to use with zero parsing
// code on our end.
export default async function WebhookLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ vendor?: string; resolved?: string }>;
}) {
  // ── Parse Filter State From URL ──────────────────────────────────────────────
  // We read the filter values directly from the URL's query parameters.
  // This is called "URL-driven state" — instead of storing filter selections
  // in React useState(), we store them in the URL.
  //
  // Why is this better?
  // 1. Shareability: Bob can copy the URL and paste it to a colleague.
  //    The colleague gets the exact same filtered view instantly.
  // 2. Persistence: If Bob refreshes the page, the filter is still active.
  //    With useState(), a refresh would always reset the filter.
  // 3. No JavaScript required: the filter applies on the server at render time,
  //    not via a client-side useEffect().
  const unwrappedSearchParams = await searchParams;
  const vendorFilter = unwrappedSearchParams.vendor || undefined;
  const resolvedFilter =
    unwrappedSearchParams.resolved === "true"
      ? true
      : unwrappedSearchParams.resolved === "false"
      ? false
      : undefined;

  // ── Parallel Data Fetching ──────────────────────────────────────────────────
  const [webhookLogs, vendors, selectedVendorTelemetry] = await Promise.all([
    prisma.webhookLog.findMany({
      where: {
        // The "vendorId" filter is conditionally applied.
        // If vendorFilter is undefined (no filter selected), Prisma omits the
        // WHERE clause entirely, returning ALL vendors' logs.
        // If it has a value, Prisma adds: WHERE "vendorId" = 'abc123'
        vendorId: vendorFilter,
        // Same conditional logic for the resolved/open filter.
        resolved: resolvedFilter,
      },
      include: {
        // We JOIN the Vendor table to get the name alongside each log.
        // Without `include`, we'd only get the vendorId (a UUID like "abc-123..."),
        // which is meaningless to a human reading the logs table.
        vendor: { select: { id: true, name: true } },
      },
      // Most recent events first — this is the expected behavior for any log
      // viewer. A developer wants to see what just happened, not what happened
      // 6 months ago.
      orderBy: { timestamp: "desc" },
      // Safety limit: prevent the database from returning 10,000+ rows to
      // the browser at once. In a real production app, this would be replaced
      // with proper cursor-based pagination.
      take: 100,
    }),

    // A separate query for all vendors, used to populate the filter dropdown.
    // We only select the minimum fields needed (id and name), not the full
    // vendor object with all its relations — this is called a "projection"
    // and it keeps the query fast.
    prisma.vendor.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),

    vendorFilter 
      ? prisma.vendor.findUnique({
          where: { id: vendorFilter },
          include: {
            telemetryLogs: {
              orderBy: { timestamp: "desc" },
              take: 10,
              select: { statusCode: true }
            }
          }
        })
      : Promise.resolve(null)
  ]);

  const vendorStatus = selectedVendorTelemetry 
    ? getIntegrationStatus(selectedVendorTelemetry.telemetryLogs)
    : null;

  // ── Aggregate Summary Stats ───────────────────────────────────────────────
  const totalLogs = webhookLogs.length;
  const openCount = webhookLogs.filter((l) => !l.resolved).length;
  const resolvedCount = webhookLogs.filter((l) => l.resolved).length;
  const uniqueEventTypes = new Set(webhookLogs.map((l) => l.eventType)).size;

  return (
    <div className="p-6 space-y-6">

      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div>
        {/* Breadcrumb navigation: clickable "API Overview" links back to the
            developer home page. This is a common UX pattern for deep pages. */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-2 font-medium tracking-wider">
          <Link href="/developer" className="hover:text-violet-400 transition-colors">
            API Overview
          </Link>
          <span>/</span>
          <span className="text-slate-300">Webhook Logs</span>
        </div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Webhook Event Logs</h1>
        <p className="text-sm text-slate-400 mt-1">
          Inspect every incoming webhook payload, filter by vendor or status, and track resolution.
        </p>
      </div>

      {/* ── Summary KPI Strip ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Events", value: totalLogs, color: "text-white" },
          { label: "Open Failures", value: openCount, color: openCount > 0 ? "text-red-400" : "text-emerald-400" },
          { label: "Resolved", value: resolvedCount, color: "text-emerald-400" },
          { label: "Unique Event Types", value: uniqueEventTypes, color: "text-violet-400" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-medium">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* ── Filter Bar ───────────────────────────────────────────────────────────
          This is a Server-Side Filter Panel. There is zero JavaScript involved.
          Each option is a plain HTML <a> tag (or Next.js <Link>) that navigates
          to the same page URL with different query parameters.

          When the developer clicks "Safaricom M-Pesa", the browser navigates
          to /developer/webhook-logs?vendor=<safaricom-id>. Next.js re-renders
          the page on the server with the filter applied. Clean, simple, fast.
      ──────────────────────────────────────────────────────────────────────── */}
      <div
        className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 flex flex-wrap gap-3 items-center"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
      >
        <span className="text-xs text-slate-400 font-semibold uppercase tracking-widest mr-2">Filter by:</span>

        {/* ── Vendor Filter Pills ── */}
        <div className="flex flex-wrap gap-2">
          {/* "All Vendors" resets the filter by removing the vendor param from the URL.
              We check if vendorFilter is undefined to know if this pill is "active". */}
          <Link
            href="/developer/webhook-logs"
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              !vendorFilter
                ? "bg-violet-600 text-white shadow-md shadow-violet-500/30"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            All Vendors
          </Link>
          {vendors.map((v) => (
            // Each vendor pill links to the same page with ?vendor=<id> appended.
            // We preserve the resolved filter when switching vendors by including
            // the resolved param if it's currently active.
            <Link
              key={v.id}
              href={`/developer/webhook-logs?vendor=${v.id}${resolvedFilter !== undefined ? `&resolved=${resolvedFilter}` : ""}`}
              className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
                vendorFilter === v.id
                  ? "bg-violet-600 text-white shadow-md shadow-violet-500/30"
                  : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
              }`}
            >
              {v.name}
            </Link>
          ))}
        </div>

        {/* Divider */}
        <div className="w-px h-5 bg-slate-600/40 mx-1 hidden md:block" />

        {/* ── Status Filter Pills ── */}
        <div className="flex gap-2">
          <Link
            href={`/developer/webhook-logs${vendorFilter ? `?vendor=${vendorFilter}` : ""}`}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              resolvedFilter === undefined
                ? "bg-slate-500 text-white"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            All Status
          </Link>
          <Link
            href={`/developer/webhook-logs?${vendorFilter ? `vendor=${vendorFilter}&` : ""}resolved=false`}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              resolvedFilter === false
                ? "bg-red-500/80 text-white"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            Open Only
          </Link>
          <Link
            href={`/developer/webhook-logs?${vendorFilter ? `vendor=${vendorFilter}&` : ""}resolved=true`}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              resolvedFilter === true
                ? "bg-emerald-500/80 text-white"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            Resolved Only
          </Link>
        </div>
      </div>

      {vendorStatus && (vendorStatus.label === "OUTAGE" || vendorStatus.label === "DEGRADED") && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
            <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h3 className="text-red-400 font-bold text-sm tracking-wide uppercase">Integration {vendorStatus.label} Detected</h3>
            <p className="text-slate-300 text-sm mt-1 leading-relaxed">
              Active telemetry monitoring indicates that <strong>{selectedVendorTelemetry?.name}</strong> is currently experiencing an outage. 
              Because the vendor is down, they are not sending incoming webhooks to SACCO Connect. 
              <br/><br/>
              <em>You will not see any new webhook logs here until the vendor's service is restored and they resume sending payloads.</em>
            </p>
          </div>
        </div>
      )}

      {/* ── Logs Table ─────────────────────────────────────────────────────────── */}
      <div
        className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
      >
        {webhookLogs.length === 0 ? (
          // Empty state: shown when no logs match the current filter.
          // This is much better UX than showing an empty table with column headers
          // and no rows — the developer immediately knows "nothing matched" and why.
          <div className="p-16 text-center">
            <svg className="w-10 h-10 text-slate-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-slate-400 text-sm">No webhook events match the current filters.</p>
            <Link href="/developer/webhook-logs" className="text-violet-400 text-xs mt-2 inline-block hover:underline">
              Clear all filters
            </Link>
          </div>
        ) : (
          // The `overflow-x-auto` on a wrapper allows the table to scroll
          // horizontally on small screens instead of breaking the layout.
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-700/60 text-[10px] text-slate-400 uppercase tracking-widest">
                  <th className="text-left px-5 py-3.5 font-semibold">Timestamp</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Vendor</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Event Type</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Endpoint</th>
                  <th className="text-left px-5 py-3.5 font-semibold">HTTP</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {(webhookLogs as WebhookLogWithVendor[]).map((log, i) => (
                  <tr
                    key={log.id}
                    className={`border-b border-slate-700/30 transition-colors hover:bg-violet-500/5 ${
                      i % 2 === 0 ? "bg-slate-900/20" : ""
                    }`}
                  >
                    <td className="px-5 py-3.5 text-slate-400 text-xs whitespace-nowrap font-mono">
                      {/* We split the timestamp into date and time components
                          so the date and time are visually distinguishable
                          even in a cramped table cell. */}
                      <span className="block text-slate-300">{new Date(log.timestamp).toLocaleDateString()}</span>
                      <span className="block text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                    </td>

                    <td className="px-5 py-3.5">
                      <span className="text-xs font-semibold text-slate-200 bg-slate-700/50 px-2 py-1 rounded-lg">
                        {log.vendor.name}
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      {/* `<code>` is a semantic HTML element that signals to
                          browsers and screen readers: "this is a code identifier,
                          not prose text." It also renders in monospace by default. */}
                      <code className="text-xs bg-slate-900/60 text-violet-300 px-2 py-1 rounded font-mono border border-slate-700/50">
                        {log.eventType}
                      </code>
                    </td>

                    <td className="px-5 py-3.5 text-slate-400 font-mono text-xs truncate max-w-[200px]">
                      {log.targetEndpoint}
                    </td>

                    <td className="px-5 py-3.5">
                      {/* The HTTP status code badge uses our helper function
                          to dynamically choose a color based on the code range. */}
                      <span className={`text-[11px] font-bold px-2 py-1 rounded-md font-mono ${getStatusColor(log.statusCode)}`}>
                        {log.statusCode ?? "???"}
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                          log.resolved
                            ? "bg-emerald-500/20 text-emerald-400"
                            : "bg-red-500/20 text-red-400"
                        }`}
                      >
                        {log.resolved ? "RESOLVED" : "OPEN"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Table Footer: Result count */}
        {webhookLogs.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-700/40 flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Showing <span className="text-slate-300 font-semibold">{webhookLogs.length}</span> events
              {totalLogs === 100 && (
                <span className="ml-1 text-amber-400">(limit reached — refine your filter to see more)</span>
              )}
            </p>
            <Link
              href="/developer"
              className="text-xs text-slate-400 hover:text-violet-400 transition-colors font-medium"
            >
              ← Back to Overview
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}


========== src/app/(developer)/developer/incidents/page.tsx ==========
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";

// ─── The Page (Server Component) ──────────────────────────────────────────────
export const dynamic = 'force-dynamic'; // Completely disable caching to guarantee real-time data sync

export default async function DeveloperIncidentsPage() {
  // 1. Authenticate & Authorize
  // We use NextAuth's getServerSession to get the currently logged-in user.
  // Because this is a Server Component, this happens securely on the server
  // before any HTML is sent to the browser.
  const session = await getServerSession(devAuthOptions);

  // Fallback protection: If there's no session, or somehow an Admin got past
  // the middleware, bounce them to login/unauthorized.
  if (!session?.user) {
    redirect("/login");
  }

  // 2. Fetch the Developer's Specific Workload
  // We don't fetch ALL tickets like the Admin dashboard does.
  // We specifically query Postgres for tickets where `assigneeId` matches
  // the ID of the developer who is currently logged in.
  // This is the core principle of Multi-Tenant or RBAC data isolation.
  const assignedTickets = await prisma.ticket.findMany({
    where: {
      assignee: { email: session.user?.email as string },
      // We only want to show tickets that are not fully closed.
      // If it's OPEN, IN_PROGRESS, or even RESOLVED (but not yet formally CLOSED by admin), show it.
      status: { not: "CLOSED" }
    },
    include: {
      // We JOIN the Vendor table so we can display the vendor name (e.g., "Safaricom")
      vendor: { select: { name: true, category: true } }
    },
    // Show the most recently updated tickets at the top
    orderBy: { updatedAt: "desc" }
  });

  // Calculate some quick stats for the UI
  const criticalCount = assignedTickets.filter((t) => t.severity === "CRITICAL").length;
  const openCount = assignedTickets.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS").length;

  return (
    <div className="p-6 space-y-6 w-full">
      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-400 font-medium tracking-widest uppercase mb-1">
            Dev Portal / Active Workload
          </p>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            My Assigned Tickets
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Incidents escalated to you by the IT Operations team.
          </p>
        </div>
      </div>

      {/* ── Developer KPI Strip ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: "Active Tickets", value: openCount, color: "text-white" },
          { label: "Critical Priority", value: criticalCount, color: criticalCount > 0 ? "text-red-400" : "text-emerald-400" },
          { label: "Pending Verification", value: assignedTickets.length - openCount, color: "text-amber-400" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 shadow-lg"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-medium">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* ── The Ticket Kanban / List ─────────────────────────────────────────── */}
      <div
        className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden shadow-lg"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
      >
        {assignedTickets.length === 0 ? (
          <div className="p-16 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-slate-200 font-semibold mb-1">Inbox Zero</p>
            <p className="text-slate-400 text-sm">You have no active incidents assigned to you.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-700/50">
            {assignedTickets.map((ticket) => (
              <Link
                key={ticket.id}
                // When they click, route them to the Developer's twin details page (Phase 2!)
                href={`/developer/incidents/${ticket.id}`}
                className="flex items-center justify-between p-5 hover:bg-violet-500/10 transition-colors group"
              >
                <div className="flex items-center gap-4">
                  {/* Severity Indicator Badge */}
                  <div className={`w-2 h-2 rounded-full ${
                    ticket.severity === 'CRITICAL' ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]' :
                    ticket.severity === 'MEDIUM' ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]' :
                    'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]'
                  }`} />
                  
                  <div>
                    <h3 className="text-sm font-bold text-slate-200 group-hover:text-violet-300 transition-colors">
                      {ticket.summary}
                    </h3>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-400 font-mono">
                      <span className="text-slate-500">#{ticket.id.split('-')[0].toUpperCase()}</span>
                      <span>•</span>
                      <span className="text-violet-300/80">{ticket.vendor?.name || 'Member Request'}</span>
                      <span>•</span>
                      <span>Updated {new Date(ticket.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {/* Status Badge */}
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    ticket.status === 'RESOLVED' ? 'bg-emerald-500/20 text-emerald-400' :
                    ticket.status === 'IN_PROGRESS' ? 'bg-amber-500/20 text-amber-400' :
                    'bg-blue-500/20 text-blue-400'
                  }`}>
                    {ticket.status.replace("_", " ")}
                  </span>
                  
                  {/* Hover Arrow */}
                  <svg className="w-5 h-5 text-slate-600 group-hover:text-violet-400 transition-colors transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


========== src/app/(developer)/developer/incidents/[id]/page.tsx ==========
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TicketNotFound } from "@/components/TicketNotFound";
import { SlaTimer } from "@/components/SlaTimer";
import { ActivityInput } from "@/components/ActivityInput";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DeveloperActionButtons } from "./DeveloperActionButtons";
import AutoRefresh from "@/components/AutoRefresh";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export default async function DeveloperIncidentDetailPage({ params }: PageProps) {
  const { id } = await params;
  
  // 1. Authenticate the Developer
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) {
    redirect("/login");
  }

  // 2. Fetch the Ticket
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      vendor: true,
      assignee: true,
      // Sort activities chronologically to form a reading timeline
      activities: {
        orderBy: { createdAt: 'asc' },
        include: { user: true }
      }
    }
  });

  if (!ticket) return <TicketNotFound />;

  // RBAC BOUNDARY CHECK: Does this ticket actually belong to THIS developer?
  // If Bob tries to manually type Alice's ticket ID into the URL, kick him out!
  if (ticket.assignee?.email !== session.user.email) {
    redirect("/unauthorized");
  }

  const isResolved = ticket.status === "RESOLVED" || ticket.status === "CLOSED";

  // Fetch escalated transactions if they exist in the ticket metadata
  const metadata = ticket.metadata ? (typeof ticket.metadata === 'string' ? JSON.parse(ticket.metadata) : ticket.metadata) : null;
  const escalatedTxnIds = (metadata as any)?.escalatedTransactionIds || [];
  
  let escalatedTransactions: any[] = [];
  if (escalatedTxnIds.length > 0) {
    escalatedTransactions = await prisma.transaction.findMany({
      where: { id: { in: escalatedTxnIds } },
      orderBy: { timestamp: 'desc' }
    });
  }

  return (
    <div className="flex flex-col w-full font-mono p-6">
      {/* Invisible auto-refresh component keeps chat and status in real-time sync with Admin */}
      <AutoRefresh intervalMs={2000} />

      {/* ── Top Header & Breadcrumb ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/developer/incidents"
              className="hover:text-violet-400 transition-colors flex items-center gap-1"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
              My Tickets
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">Incident Details</span>
          </div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white tracking-tight">
              Ticket #{ticket.id.split('-')[0].toUpperCase()}
            </h2>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
              ticket.severity === 'CRITICAL' ? 'bg-red-500/20 text-red-300 border-red-500/30' :
              ticket.severity === 'MEDIUM' ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' :
              'bg-blue-500/20 text-blue-300 border-blue-500/30'
            }`}>
              {ticket.severity}
            </span>
          </div>
        </div>

        {/* Action Controls (Resolve & Escalate) */}
        <DeveloperActionButtons 
          ticketId={ticket.id} 
          isResolved={isResolved}
          isEscalationRequested={ticket.escalationRequested}
        />
      </div>

      <div className="flex flex-col gap-6">
        {/* 1. Incident Overview Header Card */}
        <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col md:flex-row justify-between gap-4"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <div>
              <h3 className="text-base font-bold text-white mb-1">
                {ticket.summary}
              </h3>
              <p className="text-xs text-slate-400">
                Vendor ID:{" "}
                <span className="text-slate-200">{ticket.vendor?.name || 'Member Request'}</span>
              </p>
            </div>
            <div className="flex items-center gap-6 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">Status</span>
                <span className={`font-semibold ${isResolved ? "text-emerald-400" : "text-amber-400"}`}>
                  {ticket.status.replace("_", " ")}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">Contractual SLA</span>
                <SlaTimer slaBreachAt={ticket.slaBreachAt} resolvedAt={ticket.resolvedAt} />
              </div>
            </div>
          </div>

          {/* 2. Payload & Timeline Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Raw Diagnostic Error Payload Trace */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
            >
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Diagnostic Ingress Log Trace
                </h4>
                <span className="text-[10px] bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded">
                  RAW PAYLOAD
                </span>
              </div>
              <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 font-mono text-xs text-emerald-400 overflow-x-auto shadow-inner flex-1 whitespace-pre-wrap">
                {ticket.description}
              </div>
            </div>

            {/* Right: Incident Audit Trail & Notes */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
            >
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">
                Activity Timeline &amp; Escalation Notes
              </h4>

              <div className="space-y-4 flex-1 text-xs overflow-y-auto max-h-[250px] pr-2 scrollbar-thin scrollbar-thumb-slate-600 scrollbar-track-transparent">
                {ticket.activities.length === 0 ? (
                  <div className="text-slate-500 italic mt-2">No activity recorded yet.</div>
                ) : (
                  ticket.activities.map((activity) => (
                    <div 
                      key={activity.id} 
                      className={`flex gap-3 border-l-2 pl-3 ${
                        (activity as any).isPublic ? 'border-sky-500 bg-sky-900/20 py-1.5 -ml-1.5 rounded-r' :
                        activity.type === 'ASSIGNMENT' ? 'border-blue-500' :
                        activity.type === 'SYSTEM_ALERT' ? 'border-amber-500' :
                        activity.type === 'ESCALATION' ? 'border-purple-500' :
                        'border-slate-600'
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className={`font-semibold ${
                          (activity as any).isPublic ? 'text-sky-300' :
                          activity.type === 'SYSTEM_ALERT' ? 'text-amber-300' : 
                          activity.type === 'ESCALATION' ? 'text-purple-400' : 
                          'text-slate-200'
                        }`}>
                          {activity.content}
                        </span>
                        <span className={`text-[10px] mt-0.5 ${(activity as any).isPublic ? 'text-sky-500 font-bold' : 'text-slate-400'}`}>
                          {new Date(activity.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} 
                          {activity.user ? ` - ${activity.user.name}` : " - System Action"}
                          {(activity as any).isPublic && " (Public Reply to Member)"}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* The Communication Bridge */}
              {!isResolved ? (
                <ActivityInput ticketId={ticket.id} contextRole="DEVELOPER" />
              ) : (
                <div className="mt-4 pt-3 border-t border-slate-700/60 text-center text-xs text-emerald-400/80 italic">
                  This incident is resolved. The communication bridge is closed.
                </div>
              )}
            </div>
          </div>

          {/* 3. Escalated Transaction Evidence Panel */}
          {escalatedTransactions.length > 0 && (
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg col-span-1 lg:col-span-2"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
            >
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <span>📋</span> Escalated Transaction Evidence
                </h4>
                <span className="text-[10px] bg-violet-500/20 text-violet-300 border border-violet-500/30 px-2 py-0.5 rounded font-bold">
                  {escalatedTransactions.length} TARGET(S)
                </span>
              </div>
              <div className="overflow-x-auto bg-slate-900/50 rounded-xl border border-slate-700/50">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/40 border-b border-slate-700/50 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3">Ref/Receipt</th>
                      <th className="px-4 py-3">Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {escalatedTransactions.map((tx: any) => (
                      <tr key={tx.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="px-4 py-3 text-slate-300">
                          {new Date(tx.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-200">{tx.type}</td>
                        <td className="px-4 py-3 text-right font-bold text-white">
                          KSh {tx.amount.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-center">
                           <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                             tx.status === 'COMPLETED' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                             tx.status === 'FAILED' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
                             'bg-amber-500/10 border-amber-500/20 text-amber-400'
                           }`}>
                             {tx.status}
                           </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400 truncate max-w-[120px]">
                          {tx.mpesaReceiptNumber || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-[9px] break-all max-w-[200px]">
                          {tx.metadata ? (typeof tx.metadata === 'string' ? tx.metadata : JSON.stringify(tx.metadata)) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>
  );
}


========== src/app/(developer)/developer/incidents/[id]/actions.ts ==========
"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function resolveTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // 1. Update the ticket status and stop the SLA clock
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: "RESOLVED",
      resolvedAt: new Date(),
    },
  });

  // 2. Insert a system audit log into the chat timeline
  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "SYSTEM_ALERT",
      content: "System Action: Ticket formally marked as RESOLVED by assigned developer.",
    },
  });

  // 3. Force Next.js to instantly re-render the page with the new database state
  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function escalateTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // 1. Flip the escalation requested flag to TRUE
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      escalationRequested: true,
    },
  });

  // 2. Insert a formal escalation notice into the chat timeline
  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "ESCALATION",
      content: "ESCALATION PROTOCOL INITIATED: Developer has formally requested Admin intervention for vendor escalation.",
    },
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function cancelResolveTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // Re-open the ticket and restart the SLA clock
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: "IN_PROGRESS",
      resolvedAt: null,
    },
  });

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "SYSTEM_ALERT",
      content: "System Action: Resolution CANCELLED by developer. Ticket re-opened.",
    },
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function cancelEscalateTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // Flip the escalation requested flag back to FALSE
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      escalationRequested: false,
    },
  });

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "SYSTEM_ALERT",
      content: "System Action: Vendor escalation request CANCELLED by developer.",
    },
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
}


========== src/app/(developer)/developer/incidents/[id]/DeveloperActionButtons.tsx ==========
"use client";

import { useTransition } from "react";
import { toast } from "react-hot-toast";
import { 
  resolveTicketAction, 
  escalateTicketAction, 
  cancelResolveTicketAction, 
  cancelEscalateTicketAction 
} from "./actions";

interface DeveloperActionButtonsProps {
  ticketId: string;
  isResolved: boolean;
  isEscalationRequested: boolean;
}

export function DeveloperActionButtons({ ticketId, isResolved, isEscalationRequested }: DeveloperActionButtonsProps) {
  const [isPending, startTransition] = useTransition();

  const handleResolve = () => {
    startTransition(async () => {
      await resolveTicketAction(ticketId);
      toast.success("Incident marked as resolved.");
    });
  };

  const handleCancelResolve = () => {
    startTransition(async () => {
      await cancelResolveTicketAction(ticketId);
      toast.success("Resolution cancelled. Ticket re-opened.");
    });
  };

  const handleEscalate = () => {
    startTransition(async () => {
      await escalateTicketAction(ticketId);
      toast.success("Vendor escalation requested.");
    });
  };

  const handleCancelEscalate = () => {
    startTransition(async () => {
      await cancelEscalateTicketAction(ticketId);
      toast.success("Escalation request cancelled.");
    });
  };

  return (
    <div className="flex items-center gap-3">
      {/* ESCALATE BUTTON */}
      {(!isResolved || isEscalationRequested) && (
        <button
          onClick={isEscalationRequested ? handleCancelEscalate : handleEscalate}
          disabled={isPending}
          className={`text-xs font-bold px-4 py-2 rounded-xl transition-all border ${
            isEscalationRequested
              ? "bg-purple-900/40 text-purple-300 border-purple-500/50 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/50"
              : "bg-slate-800 text-slate-300 border-slate-600 hover:bg-slate-700 hover:text-white"
          }`}
        >
          {isEscalationRequested ? "Cancel Escalation" : "Request Escalation"}
        </button>
      )}

      {/* RESOLVE BUTTON */}
      {(!isEscalationRequested || isResolved) && (
        <button
          onClick={isResolved ? handleCancelResolve : handleResolve}
          disabled={isPending}
          className={`text-xs font-bold px-5 py-2 rounded-xl transition-all shadow-md border ${
            isResolved
              ? "bg-emerald-900/40 text-emerald-300 border-emerald-500/50 hover:bg-amber-500/20 hover:text-amber-400 hover:border-amber-500/50 shadow-none"
              : "bg-emerald-600 hover:bg-emerald-500 text-white border-transparent shadow-emerald-500/20"
          }`}
        >
          {isResolved ? "Cancel Resolution" : "Mark as Resolved"}
        </button>
      )}
    </div>
  );
}


========== src/app/(developer)/developer/page.tsx ==========
import { prisma } from "@/lib/prisma";
import Link from "next/link";

// ─── Type Helper ──────────────────────────────────────────────────────────────
// Prisma returns deeply nested objects. We define a small local type to describe
// the shape of the data we fetch, so TypeScript can help us avoid runtime errors.
type VendorWithDetails = {
  id: string;
  name: string;
  category: string;
  status: string;
  telemetryLogs: { statusCode: number; latencyMs: number }[];
  webhookLogs: { resolved: boolean }[];
};

// ─── Helper: Derive Operational Status ────────────────────────────────────────
// This pure function takes a vendor's recent telemetry logs and computes
// a human-readable status and a color class. A "pure function" means it has
// zero side effects — it receives data in, returns data out. No database calls,
// no state mutations, no DOM access. This makes it trivially testable.
function getIntegrationStatus(logs: { statusCode: number }[]) {
  if (logs.length === 0) return { label: "NO DATA", color: "text-slate-400", dot: "bg-slate-400" };
  const recent = logs.slice(0, 10); // Look at the last 10 pings only
  const failures = recent.filter((l) => l.statusCode >= 400).length;
  const failureRate = failures / recent.length;

  if (failureRate === 0)  return { label: "OPERATIONAL", color: "text-emerald-600", dot: "bg-emerald-500" };
  if (failureRate < 0.3) return { label: "DEGRADED",    color: "text-amber-600",   dot: "bg-amber-500" };
  return                        { label: "OUTAGE",       color: "text-red-600",     dot: "bg-red-500" };
}

// ─── The Page (Server Component) ──────────────────────────────────────────────
// This is an async Server Component. The "async" keyword is what makes this
// different from every React component you may have written before. In Next.js
// App Router, page.tsx files can be async functions. This means Next.js will
// await all database queries BEFORE rendering a single pixel of HTML.
// The result: the developer sees a fully populated page on first load.
// No loading spinners. No skeleton screens. Real data, immediately.
export default async function DeveloperHomePage() {

  // ── Database Queries ────────────────────────────────────────────────────────
  // We run two parallel database queries using Promise.all().
  // "Parallel" means they both fire at the exact same time and we wait
  // for BOTH to finish before proceeding. If we awaited them sequentially
  // (one then the other), total wait time = query1_time + query2_time.
  // With Promise.all(), total wait time = max(query1_time, query2_time).
  // On a production database, this can be the difference between a 200ms and
  // a 400ms page load.
  const [vendors, recentWebhookLogs] = await Promise.all([
    prisma.vendor.findMany({
      include: {
        // Include the 20 most recent telemetry pings per vendor.
        // "orderBy: { timestamp: 'desc' }" means newest first.
        // "take: 20" limits the result — we don't need all 10,000 historical
        // pings to compute a current status; just the recent ones.
        telemetryLogs: {
          orderBy: { timestamp: "desc" },
          take: 20,
          select: { statusCode: true, latencyMs: true },
        },
        // Include all webhook log failure counts per vendor.
        webhookLogs: {
          select: { resolved: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    // A separate query for the 8 most recent webhook events across ALL vendors,
    // for the "Recent Activity" feed at the bottom of the page.
    prisma.webhookLog.findMany({
      take: 8,
      orderBy: { timestamp: "desc" },
      include: {
        vendor: { select: { name: true } },
      },
    }),
  ]);

  // ── Aggregate Statistics ─────────────────────────────────────────────────────
  // These are simple computations derived from the fetched data.
  // We compute them here in the Server Component, not in the JSX template,
  // to keep our UI code clean and readable.
  const totalWebhooks = vendors.reduce((sum, v) => sum + v.webhookLogs.length, 0);
  const unresolvedWebhooks = vendors.reduce(
    (sum, v) => sum + v.webhookLogs.filter((w) => !w.resolved).length,
    0
  );
  const operationalCount = vendors.filter(
    (v) => getIntegrationStatus(v.telemetryLogs).label === "OPERATIONAL"
  ).length;

  return (
    <div className="p-6 space-y-8">

      {/* ── Page Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-400 font-medium tracking-widest uppercase mb-1">
            Dev Portal / Overview
          </p>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Integration Health Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time status of all SACCO Connect API integrations and webhook pipelines.
          </p>
        </div>
        <Link
          href="/developer/webhook-logs"
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all shadow-md shadow-violet-500/20"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
          View All Logs
        </Link>
      </div>

      {/* ── KPI Summary Strip ─────────────────────────────────────────────────── 
          Three "Key Performance Indicator" cards that give an instant overview
          of the integration health without requiring the developer to read
          any detailed tables. This is the "at a glance" summary row.
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            label: "Integrations Operational",
            value: `${operationalCount} / ${vendors.length}`,
            icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
            color: "text-emerald-400",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Total Webhook Events",
            value: totalWebhooks.toLocaleString(),
            icon: "M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
            color: "text-violet-400",
            bg: "bg-violet-500/10",
          },
          {
            label: "Unresolved Failures",
            value: unresolvedWebhooks.toString(),
            icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
            color: unresolvedWebhooks > 0 ? "text-red-400" : "text-emerald-400",
            bg: unresolvedWebhooks > 0 ? "bg-red-500/10" : "bg-emerald-500/10",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex items-center gap-4"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <div className={`w-12 h-12 rounded-xl ${kpi.bg} flex items-center justify-center flex-shrink-0`}>
              <svg className={`w-6 h-6 ${kpi.color}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={kpi.icon} />
              </svg>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">{kpi.label}</p>
              <p className="text-2xl font-bold text-white tracking-tight">{kpi.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Integration Status Cards ───────────────────────────────────────────── 
          One card per vendor. Each card shows:
            - The vendor name and category
            - Live operational status (derived from telemetry)
            - Average latency in ms
            - Unresolved webhook failure count
          This gives a developer a complete picture of each integration in ~5 seconds.
      ──────────────────────────────────────────────────────────────────────── */}
      <section>
        <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">
          Integration Status Grid
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {vendors.map((vendor: VendorWithDetails) => {
            const status = getIntegrationStatus(vendor.telemetryLogs);
            const avgLatency =
              vendor.telemetryLogs.length > 0
                ? Math.round(
                    vendor.telemetryLogs.reduce((s, l) => s + l.latencyMs, 0) /
                      vendor.telemetryLogs.length
                  )
                : null;
            const unresolvedCount = vendor.webhookLogs.filter((w) => !w.resolved).length;

            return (
              <div
                key={vendor.id}
                className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg hover:border-violet-500/50 transition-all"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
              >
                {/* Card Header: Name + Status dot */}
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-white text-sm">{vendor.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{vendor.category}</p>
                  </div>
                  <span className={`flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-full bg-slate-100 ${status.color}`}>
                    {/* The pulsing dot is a CSS animation trick — it communicates
                        "this is live data" without any JavaScript polling required. */}
                    <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                    {status.label}
                  </span>
                </div>

                {/* Card Stats Row */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-900/50 rounded-xl p-3">
                    <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">Avg Latency</p>
                    <p className="text-lg font-bold text-white mt-0.5">
                      {avgLatency !== null ? `${avgLatency}ms` : "—"}
                    </p>
                  </div>
                  <div className="bg-slate-900/50 rounded-xl p-3">
                    <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">Open Failures</p>
                    <p className={`text-lg font-bold mt-0.5 ${unresolvedCount > 0 ? "text-red-400" : "text-emerald-400"}`}>
                      {unresolvedCount}
                    </p>
                  </div>
                </div>

                {/* Link to the vendor's detailed webhook logs */}
                <Link
                  href={`/developer/webhook-logs?vendor=${vendor.id}`}
                  className="mt-4 w-full flex items-center justify-center gap-2 text-xs text-violet-600 hover:text-violet-800 font-semibold py-2 rounded-xl bg-violet-50 hover:bg-violet-100 transition-colors"
                >
                  View Webhook Logs
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                  </svg>
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Recent Webhook Activity Feed ──────────────────────────────────────── 
          A reverse-chronological list of the last 8 webhook events across all
          vendors. This is the "developer's news ticker" — the first thing they
          check after logging in to see if anything went wrong overnight.
      ──────────────────────────────────────────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
            Recent Webhook Activity
          </h2>
          <Link href="/developer/webhook-logs" className="text-xs text-violet-400 hover:underline font-medium">
            See all →
          </Link>
        </div>
        <div className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl shadow-lg overflow-hidden"
          style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
        >
          {recentWebhookLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No webhook events recorded yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700/50 text-[11px] text-slate-400 uppercase tracking-widest">
                  <th className="text-left px-5 py-3 font-medium">Vendor</th>
                  <th className="text-left px-5 py-3 font-medium">Event Type</th>
                  <th className="text-left px-5 py-3 font-medium">Endpoint</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {recentWebhookLogs.map((log, i) => (
                  <tr
                    key={log.id}
                    className={`border-b border-slate-700/30 hover:bg-violet-500/5 transition-colors ${i % 2 === 0 ? "bg-slate-900/20" : ""}`}
                  >
                    <td className="px-5 py-3 font-medium text-slate-200">{log.vendor.name}</td>
                    <td className="px-5 py-3">
                      {/* Event type displayed as a monospace code tag — a universal
                          convention for displaying API event names and identifiers. */}
                      <code className="text-xs bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono">
                        {log.eventType}
                      </code>
                    </td>
                    <td className="px-5 py-3 text-slate-400 font-mono text-xs truncate max-w-[180px]">
                      {log.targetEndpoint}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`text-[11px] font-semibold px-2 py-1 rounded-full ${
                          log.resolved
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {log.resolved ? "RESOLVED" : "OPEN"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs whitespace-nowrap">
                      {/* toLocaleString() uses the browser's locale to format the date
                          in a human-readable way (e.g., "9/28/2026, 2:15:30 PM") */}
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}


========== src/app/(developer)/developer/profile/page.tsx ==========
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import SignOutButton from "./SignOutButton";

export default async function DeveloperProfilePage() {
  const session = await getServerSession(devAuthOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch directly from DB to ensure data is perfectly in sync
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      employeeId: true,
      // Intentionally omitting phoneNumber
    }
  });

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto space-y-6 font-mono p-8">
      
      {/* Header section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Developer Profile</h1>
          <p className="text-sm text-slate-400 mt-1">Manage your credentials and active portal session.</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-slate-800/60 backdrop-blur-md border border-slate-700/50 rounded-3xl p-8 shadow-xl flex flex-col">
        
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-700/50">
          <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center font-bold text-4xl shadow-[0_0_15px_rgba(124,58,237,0.5)] select-none">
            {user.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h2 className="text-3xl font-bold text-white tracking-tight">{user.name}</h2>
            <div className="flex items-center gap-3 mt-2">
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-violet-500/10 text-violet-400 border-violet-500/20 uppercase tracking-wide">
                {user.role} PRIVILEGES
              </span>
              <span className="text-xs text-slate-500">{user.id}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase mb-1 tracking-wider">Email Address</p>
            <p className="text-slate-200 text-lg font-medium">{user.email}</p>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 uppercase mb-1 tracking-wider">Employee ID</p>
            <p className="text-slate-200 text-lg font-medium">{user.employeeId || "Not configured"}</p>
          </div>
        </div>

        {/* Sign out section */}
        <div className="mt-12 pt-8 border-t border-slate-700/50">
          <p className="text-sm text-slate-400 mb-4">Securely terminate your current session on this device.</p>
          <SignOutButton />
        </div>

      </div>
    </div>
  );
}


========== src/app/(developer)/developer/profile/SignOutButton.tsx ==========
"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton() {
  return (
    <button 
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="bg-slate-800/80 hover:bg-red-600/90 border border-slate-700 hover:border-red-500 text-slate-300 hover:text-white px-6 py-3 rounded-xl font-bold flex items-center gap-3 transition-all shadow-lg w-fit"
    >
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
      </svg>
      Secure Sign Out
    </button>
  );
}


========== src/app/(dashboard)/layout.tsx ==========
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import CronSimulator from "@/components/CronSimulator";
import { prisma } from "@/lib/prisma";
import { Toaster } from "react-hot-toast";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Phase 2: Defense in Depth Server Check
  const session = await getServerSession(adminAuthOptions);
  
  // If there's no session at all, or the user is not an Admin, eject them.
  if (!session?.user || (session.user as any).role !== "ADMIN") {
    redirect("/login?error=unauthorized_admin");
  }

  return (
    <div className="h-screen bg-slate-50 font-mono relative text-slate-800 antialiased selection:bg-blue-500 selection:text-white flex flex-col lg:flex-row overflow-hidden">
      <CronSimulator />
      {/* Toast Notification Provider */}
      <Toaster 
        position="top-right" 
        toastOptions={{ 
          style: { 
            background: '#1e293b', 
            color: '#f8fafc', 
            border: '1px solid #334155',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '13px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
          } 
        }} 
      />

      {/* Ambient Background Blur Orbs */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-blue-400/20 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-[600px] h-[600px] rounded-full bg-emerald-400/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-[650px] h-[650px] rounded-full bg-indigo-400/10 blur-[140px] pointer-events-none" />
      </div>

      {/* Floating Sidebar */}
      <Sidebar />

      {/* Right Column Canvas */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto relative z-10 no-scrollbar">
        <Header vendors={await prisma.vendor.findMany({ select: { id: true, name: true } })} />

        {/* Main Canvas Area */}
        <main className="p-4 sm:p-6 sm:pr-8 relative z-10 flex-1 flex flex-col">
          <div className="flex-1 w-full bg-[#0f1422]/90 backdrop-blur-2xl border border-slate-700/50 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden flex flex-col">
            {/* Ambient Glowing Blur Orb for Glass Refraction */}
            <div className="absolute w-[500px] h-[500px] bg-blue-600/10 blur-[120px] pointer-events-none rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            
            <div className="relative z-10 flex-1 flex flex-col w-full overflow-x-hidden no-scrollbar">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/compliance/page.tsx ==========
import { prisma } from "@/lib/prisma";
import ComplianceFilters from "@/components/compliance/ComplianceFilters";
import ExportPdfButton from "@/components/compliance/ExportPdfButton";

export default async function CompliancePage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined };
}) {
  // Await searchParams for Next.js 15 compatibility
  const resolvedParams = (await searchParams) || {};
  const currentFramework = (resolvedParams.framework as string) || "ALL";
  const currentSearch = (resolvedParams.search as string) || "";

  // --- CHUNK 3: FILTER & SEARCH ENGINE ---
  // 1. Fetch Frameworks & Calculate Aggregated Counts
  const allFrameworks = await prisma.regulatoryFramework.findMany({
    include: { _count: { select: { reports: true } } }
  });
  const totalReportsCount = await prisma.complianceReport.count();
  const frameworkCounts = allFrameworks.map(fw => ({
    id: fw.id,
    abbreviation: fw.abbreviation,
    name: fw.name,
    count: fw._count.reports
  }));

  // 2. Dynamic Database Query for Reports (Intelligent Multi-Term Fuzzy Search & Tab Filter)
  const filterConditions: any = {};
  if (currentFramework !== "ALL") {
    filterConditions.framework = { abbreviation: currentFramework };
  }
  
  if (currentSearch) {
    const searchTerms = currentSearch.split(" ").filter(term => term.trim().length > 0);
    
    // Each word typed by the user MUST exist in either the title, reportCode, or description.
    filterConditions.AND = searchTerms.map(term => ({
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { reportCode: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } }
      ]
    }));
  }

  // 3. Fetch Admin User (for Zero-Trust Simulation)
  const adminUser = await prisma.user.findFirst({
    where: { role: "ADMIN" }
  });

  const reports = await prisma.complianceReport.findMany({
    where: filterConditions,
    include: { framework: true },
    orderBy: { auditDate: "desc" }
  });


  const telemetry = await prisma.systemTelemetry.findMany();
  const config = telemetry.reduce((acc: any, curr: any) => {
    acc[curr.key] = curr.value;
    return acc;
  }, {} as Record<string, string>);

  const dataLocalization = config["DATA_LOCALIZATION"] || "Not configured";
  const encryptionStandard = config["ENCRYPTION_STANDARD"] || "Not configured";
  const retentionPolicy = config["RETENTION_POLICY"] || "Not configured";

  // --- CHUNK 2: MATHEMATICAL AUDIT ENGINE ---
  // 1. Fetch Security Incidents
  const securityIncidents = await prisma.ticket.findMany({
    where: { isSecurityIncident: true }
  });

  // 2. Fetch Financial Metrics
  const financialMetrics = await prisma.financialMetric.findMany({
    where: { metricType: "LIQUIDITY_RATIO" }
  });

  let totalDeductions = 0;
  const now = new Date().getTime();

  securityIncidents.forEach(incident => {
    const timeSinceCreated = now - new Date(incident.createdAt).getTime();
    const hoursSinceCreated = timeSinceCreated / (1000 * 60 * 60);

    // CBK 24-Hour Rule Deduction (-2.5%)
    if (!incident.cbkReportedAt && hoursSinceCreated > 24) {
      totalDeductions += 2.5;
    }

    // DPA 72-Hour Rule Deduction (-5.0%)
    if (incident.containsPII && !incident.dpaNotifiedAt && hoursSinceCreated > 72) {
      totalDeductions += 5.0;
    }
  });

  // SASRA Liquidity Rule Deduction (-10.0% for every breach)
  financialMetrics.forEach(metric => {
    if (metric.isBelowTarget) {
      totalDeductions += 10.0;
    }
  });

  const auditReadiness = Math.max(0, 100.0 - totalDeductions);
  const isHealthy = auditReadiness >= 85.0;
  
  const scoreColorText = isHealthy ? "text-emerald-400" : "text-amber-400";
  const scoreColorBg = isHealthy ? "bg-emerald-500/10" : "bg-amber-500/10";
  const scoreColorBorder = isHealthy ? "border-emerald-500/20" : "border-amber-500/20";
  const indicatorColor = isHealthy ? "bg-emerald-400" : "bg-amber-400";
  const indicatorGlow = isHealthy ? "bg-emerald-500/10" : "bg-amber-500/10";

  let infractionsText = "All data localized within East Africa. Zero regulatory infractions logged for Q3.";
  if (totalDeductions > 0) {
    infractionsText = `CRITICAL: System has detected ${totalDeductions.toFixed(1)}% in automated SLA/Statutory penalty deductions!`;
  }
  // ------------------------------------------

    return (
      <div className="flex flex-col w-full">
        {/* Ambient Backdrop Glows relative to content canvas */}
        <div className="relative w-full">
          <div className="absolute -top-12 left-1/3 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none -z-10" />
          <div className="absolute top-1/2 -right-16 w-80 h-80 rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none -z-10" />
  
          {/* Main Content Canvas (Floating Frosted Glass Container) */}
          <div
            className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
            style={{
              boxShadow:
                "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
            }}
          >
            {/* Ambient Glow Orbs within Canvas Frame */}
            <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
            <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />
  
            <div className="relative z-10 flex flex-col gap-6">
              {/* 1. Audit Readiness Score Banner Card */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg relative overflow-hidden">
                <div className={`absolute -right-20 -top-20 w-56 h-56 rounded-full ${indicatorGlow} blur-3xl pointer-events-none`} />
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
                  {/* Left Meta & Metric Area */}
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-xs font-mono uppercase tracking-wider font-semibold">
                        Q3 2026 REGULATORY COMPLIANCE
                      </span>
                      <span className={`w-1.5 h-1.5 rounded-full ${indicatorColor}`} />
                      <span className={`${scoreColorText} text-[11px] font-mono font-medium`}>
                        LIVE TELEMETRY
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl ${scoreColorBg} border ${scoreColorBorder} flex items-center justify-center ${scoreColorText} flex-shrink-0 transition-colors duration-500`}>
                        <svg
                          className="w-6 h-6"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                          />
                        </svg>
                      </div>
                      <div className={`text-3xl font-bold ${scoreColorText} tracking-tight font-mono transition-colors duration-500`}>
                        {auditReadiness.toFixed(1)}%{" "}
                        <span className="text-slate-200 text-xl font-semibold">
                          AUDIT READINESS
                        </span>
                      </div>
                    </div>
                    <p className={`${isHealthy ? 'text-slate-300' : 'text-amber-300 font-bold'} text-xs font-mono mt-2 leading-relaxed transition-colors duration-500`}>
                      {infractionsText}
                    </p>
                    {/* Telemetry Chips */}
                    <div className="flex flex-wrap items-center gap-2 mt-4">
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        DATA LOCALIZATION:{" "}
                        <strong className="text-white font-semibold">
                          {dataLocalization}
                        </strong>
                      </span>
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        ENCRYPTION:{" "}
                        <strong className="text-white font-semibold">
                          {encryptionStandard}
                        </strong>
                      </span>
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        RETENTION:{" "}
                        <strong className="text-white font-semibold">
                          {retentionPolicy}
                        </strong>
                      </span>
                    </div>
                  </div>
  
                  {/* Export PDF Button */}
                  <div className="flex-shrink-0 w-full lg:w-auto">
                    <ExportPdfButton adminUserId={adminUser?.id || ""} />
                  </div>
                </div>
              </section>
  
              {/* 2. Regulatory Framework Filter Tabs & Search Bar */}
              <ComplianceFilters 
                frameworks={frameworkCounts}
                totalCount={totalReportsCount}
              />
  
              {/* 3. Compliance Logs Data Table Container */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden shadow-lg">
                <div className="overflow-x-auto">
                  <div className="min-w-[960px]">
                    {/* Table Header */}
                    <div className="uppercase text-slate-400 text-xs font-semibold tracking-wider bg-slate-900/50 border-b border-slate-700/50 py-3.5 px-5 grid grid-cols-12 gap-4 items-center font-mono select-none">
                      <div className="col-span-2">REPORT ID</div>
                      <div className="col-span-4">REGULATORY REPORT TITLE</div>
                      <div className="col-span-2">STANDARD / CLAUSE</div>
                      <div className="col-span-2">STATUS</div>
                      <div className="col-span-1">AUDIT DATE</div>
                      <div className="col-span-1 text-right">ACTION</div>
                    </div>
  
                    {/* Dynamic Render of Compliance Reports */}
                    {reports.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                        <div className="w-16 h-16 bg-slate-800/50 rounded-full flex items-center justify-center mb-4 border border-slate-700/50 text-slate-500">
                          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                        <h3 className="text-slate-300 font-bold text-lg font-mono">NO RECORDS FOUND</h3>
                        <p className="text-slate-500 text-sm mt-2 max-w-sm">
                          No compliance records match the search term <strong className="text-slate-400">"{currentSearch}"</strong> under the <strong className="text-slate-400">{currentFramework}</strong> framework.
                        </p>
                      </div>
                    ) : (
                      reports.map((report: any) => {
                        // Determine status colors based on the Enum
                      let statusBg = "bg-slate-500/10";
                      let statusBorder = "border-slate-500/30";
                      let statusText = "text-slate-400";
                      
                      if (report.status === "VERIFIED_SIGNED" || report.status === "COMPLIANT") {
                        statusBg = "bg-emerald-500/10";
                        statusBorder = "border-emerald-500/30";
                        statusText = "text-emerald-400";
                      } else if (report.status === "AUDIT_READY") {
                        statusBg = "bg-blue-500/10";
                        statusBorder = "border-blue-500/30";
                        statusText = "text-blue-400";
                      } else if (report.status === "FLAGGED" || report.status === "NON_COMPLIANT") {
                        statusBg = "bg-red-500/10";
                        statusBorder = "border-red-500/30";
                        statusText = "text-red-400";
                      }

                      return (
                        <div key={report.id} className="hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 py-4 px-5 grid grid-cols-12 gap-4 items-center text-xs font-mono">
                          <div className="col-span-2 text-slate-300 font-medium flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${report.status === 'NON_COMPLIANT' ? 'bg-red-400' : 'bg-slate-400'}`} />
                            <span>#{report.reportCode}</span>
                          </div>
                          <div className="col-span-4 flex flex-col">
                            <span className="text-white font-medium text-sm leading-snug">
                              {report.title}
                            </span>
                            <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                              {report.description}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block w-max">
                              {report.clause || "N/A"}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className={`${statusBg} border ${statusBorder} ${statusText} font-bold px-3 py-1 rounded-full flex items-center gap-1.5 w-max`}>
                              <svg
                                className="w-3.5 h-3.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                {report.status === 'VERIFIED_SIGNED' || report.status === 'COMPLIANT' ? (
                                  <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
                                ) : (
                                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                                )}
                              </svg>
                              <span>{report.status.replace("_", " & ")}</span>
                            </span>
                          </div>
                          <div className="col-span-1 text-slate-400 font-mono whitespace-nowrap">
                            {new Date(report.auditDate).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              className="text-blue-400 hover:text-blue-300 font-medium hover:underline flex items-center justify-end gap-1 group transition-colors"
                              type="button"
                            >
                              <span>View</span>
                              <svg
                                className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  d="M9 5l7 7-7 7"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="2"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      );
                    }) )}
                  </div>
                </div>
  
                {/* 4. Bottom Status & Telemetry Strip inside table footer */}
                <div className="bg-slate-900/60 border-t border-slate-700/50 px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
                  <div className="text-slate-400 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                    <span>{reports.length} STATUTORY FILINGS SHOWN</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400">
                    <svg
                      className="w-3.5 h-3.5 text-emerald-400 animate-spin"
                      fill="none"
                      stroke="currentColor"
                      style={{ animationDuration: "8s" }}
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                    <span>
                      AUTOMATED AUDIT SYNC:{" "}
                      <strong className="text-emerald-400 font-medium">
                        ACTIVE (RUNS EVERY 6 HOURS)
                      </strong>
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    );
  }

========== src/app/(dashboard)/developers/page.tsx ==========
"use client";

import { useState, useEffect } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { toast } from "react-hot-toast";

export default function DevelopersPage() {
  const { data: developers, error, isLoading, mutate } = useSWR("/api/admin/developers", fetcher);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({ name: "", email: "", password: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddDeveloper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.password) {
      return toast.error("All fields are required");
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Provisioning new developer account...");

    try {
      const res = await fetch("/api/admin/developers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to add developer");
      }

      toast.success("Developer provisioned successfully!", { id: toastId });
      setIsModalOpen(false);
      setFormData({ name: "", email: "", password: "" });
      mutate(); // Refresh the list
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto space-y-6 font-mono p-6">
      
      {/* Header section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">Developer Management</h1>
          <p className="text-sm text-slate-500 mt-1">Manage system developers and engineer credentials.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-lg transition-all flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          Add Developer
        </button>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-md border border-slate-200 dark:border-slate-600/30 rounded-3xl overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.06)] dark:shadow-lg flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700/50 text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Developer Name</th>
                <th className="px-6 py-4">Email Address</th>
                <th className="px-6 py-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/30">
              {isLoading ? (
                <tr><td colSpan={3} className="px-6 py-8 text-center text-sm text-slate-400">Loading developers...</td></tr>
              ) : error ? (
                <tr><td colSpan={3} className="px-6 py-8 text-center text-sm text-red-400">Failed to load developers.</td></tr>
              ) : developers?.length === 0 ? (
                <tr><td colSpan={3} className="px-6 py-8 text-center text-sm text-slate-400">No developers found.</td></tr>
              ) : (
                developers?.map((dev: any) => (
                  <tr key={dev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold text-xs select-none shadow-sm">
                          {dev.name.substring(0, 2).toUpperCase()}
                        </div>
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-200">{dev.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                      {dev.email}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 uppercase tracking-wide">
                        Active
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Developer Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Provision Developer</h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs mb-6">Create a new developer account. They will use these credentials to access the Dev Portal.</p>
            
            <form onSubmit={handleAddDeveloper} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">Full Name</label>
                <input 
                  type="text" 
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  placeholder="e.g. Alice Engineer"
                />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">Email Address</label>
                <input 
                  type="email" 
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  placeholder="alice@sacco.com"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">Initial Password</label>
                <input 
                  type="password" 
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  placeholder="••••••••"
                />
              </div>

              <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-lg shadow-blue-500/30 transition-colors"
                >
                  {isSubmitting ? "Provisioning..." : "Provision Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


========== src/app/(dashboard)/vendor-slas/telemetry/page.tsx ==========
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import TelemetryCharts from "@/components/TelemetryCharts";
import AutoRefresh from "@/components/AutoRefresh";
import ExportButton from "@/components/ExportButton";


export default async function VendorTelemetryPage(props: {
  searchParams: Promise<{ vendor?: string }>;
}) {
  const searchParams = await props.searchParams;

  const vendors = await prisma.vendor.findMany({
    orderBy: { name: "asc" },
  });

  const selectedSlug = searchParams.vendor || vendors[0]?.slug;


  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const twentyFourHoursAgo = new Date();
  twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

  const activeVendor = await prisma.vendor.findUnique({
    where: { slug: selectedSlug },
    include: {
      telemetryLogs: {
        where: { timestamp: { gte: thirtyDaysAgo } },
        orderBy: { timestamp: "asc" },
      },
      webhookLogs: {
        orderBy: { timestamp: "desc" },
        take: 5,
      },
      _count: {
        select: {
          webhookLogs: {
            where: { timestamp: { gte: twentyFourHoursAgo } },
          },
        },
      },
    },
  });

  if (!activeVendor) return <div>Vendor not found</div>;

  // 1. Calculate Uptime (30 days)
  const totalPings = activeVendor.telemetryLogs.length;
  const healthyPings = activeVendor.telemetryLogs.filter((p) => !p.isDegraded).length;
  const uptime = totalPings > 0 ? ((healthyPings / totalPings) * 100).toFixed(2) : "100.00";

  // 2. Calculate Avg Latency (24 hours)
  const pings24h = activeVendor.telemetryLogs.filter(
    (p) => p.timestamp >= twentyFourHoursAgo
  );
  const avgLatency =
    pings24h.length > 0
      ? Math.round(
        pings24h.reduce((acc, curr) => acc + curr.latencyMs, 0) / pings24h.length
      )
      : 0;

  const peakLatency = pings24h.length > 0
    ? Math.max(...pings24h.map(p => p.latencyMs))
    : 0;

  // 3. 24h Chart Data (Group by hour)
  const hourlyDataMap = new Map<string, { total: number; count: number }>();
  pings24h.forEach((ping) => {
    const hour = ping.timestamp.getHours().toString().padStart(2, "0") + ":00";
    if (!hourlyDataMap.has(hour)) {
      hourlyDataMap.set(hour, { total: 0, count: 0 });
    }
    const bucket = hourlyDataMap.get(hour)!;
    bucket.total += ping.latencyMs;
    bucket.count += 1;
  });

  const chartData = Array.from(hourlyDataMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([time, data]) => ({
      time,
      latency: Math.round(data.total / data.count),
    }));

  // 4. 30-Day Reliability Grid
  const dailyGrid = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];

    const dayPings = activeVendor.telemetryLogs.filter(
      (p) => p.timestamp.toISOString().split("T")[0] === dateStr
    );

    let status = "gray"; // No data
    if (dayPings.length > 0) {
      const hasDegraded = dayPings.some((p) => p.isDegraded);
      status = hasDegraded ? "red" : "green";
    }

    dailyGrid.push({ date: d, status });
  }

  // 5. Total Failed Webhooks 24h
  const failedWebhooks24h = activeVendor._count.webhookLogs;

  return (
    <div className="flex flex-col w-full font-mono">
      <AutoRefresh intervalMs={5000} />
      {/* Top Header / Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/vendor-slas"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Vendor SLA Kanban
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">
              Historical Telemetry
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Vendor &amp; API Telemetry Deep-Dive
          </h2>
          <p className="text-xs text-slate-400">
            30-day historical endpoint health, latency graphs, and webhook
            failure logs
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/60 border border-slate-700/50 px-3 py-1.5 rounded-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            LIVE DATA STREAMING
          </span>
          <Link
            href="/vendor-slas"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
          >
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M15 19l-7-7 7-7"
              />
            </svg>
            <span>Vendor SLA Kanban</span>
          </Link>
        </div>
      </div>

      {/* Main Content Canvas */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* 1. Target System Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-700/50 pb-4">
            {vendors.map((v) => (
              <Link
                key={v.id}
                href={`?vendor=${v.slug}`}
                className={`${v.slug === selectedSlug
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 border border-slate-700/50"
                  } font-bold text-xs rounded-xl px-4 py-2 transition-all whitespace-nowrap flex items-center gap-2`}
              >
                {v.name}
              </Link>
            ))}
          </div>

          {/* 2. Top Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                30-DAY UPTIME
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  {uptime}%
                </span>
                {parseFloat(uptime) < 99.0 ? (
                  <span className="text-red-400 text-xs font-bold flex items-center mb-1">
                    Needs Attention
                  </span>
                ) : (
                  <span className="text-emerald-400 text-xs font-bold flex items-center mb-1">
                    Healthy
                  </span>
                )}
              </div>
            </div>

            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                AVG ENDPOINT LATENCY (24h)
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  {avgLatency === 0 ? "-" : avgLatency}
                  <span className="text-lg text-slate-500">ms</span>
                </span>
                {peakLatency > 0 && (
                  <span className="text-amber-400 text-xs font-bold flex items-center mb-1">
                    {peakLatency}ms peak
                  </span>
                )}
              </div>
            </div>

            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                TOTAL FAILED WEBHOOKS (24h)
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  {failedWebhooks24h}
                </span>
                {failedWebhooks24h > 0 ? (
                  <span className="text-red-400 text-xs font-bold flex items-center mb-1">
                    Action Required
                  </span>
                ) : (
                  <span className="text-emerald-400 text-xs font-bold flex items-center mb-1">
                    Perfect Delivery
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 3. Visualizations Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart Container 1: 30-Day Uptime Grid */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-slate-200">
                  30-Day API Reliability
                </h3>
                <span className="text-[10px] bg-slate-900/80 text-slate-400 px-2.5 py-1 rounded-lg border border-slate-700/60">
                  Daily Aggregation
                </span>
              </div>

              <div className="flex-1 flex items-end justify-between gap-1 h-32 mt-auto">
                {dailyGrid.map((day, i) => {
                  const height = day.status === "red" ? "h-2" : day.status === "gray" ? "h-6" : "h-24";
                  const color = day.status === "red"
                    ? "bg-red-500"
                    : day.status === "gray"
                      ? "bg-slate-700"
                      : "bg-emerald-500";
                  return (
                    <div
                      key={i}
                      className={`w-full rounded-t-sm opacity-80 hover:opacity-100 transition-opacity cursor-pointer ${height} ${color}`}
                      title={`${day.date.toDateString()}: ${day.status === "red" ? "Outage Detected" : day.status === "green" ? "Healthy" : "No Data"
                        }`}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 mt-3 pt-3 border-t border-slate-700/60">
                <span>{dailyGrid[0].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                <span>{dailyGrid[Math.floor(dailyGrid.length / 2)].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                <span>Today</span>
              </div>
            </div>

            {/* Chart Container 2: Endpoint Latency Line Chart */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-slate-200">
                  Endpoint Latency (24h)
                </h3>
                <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2.5 py-1 rounded-lg border border-blue-500/30">
                  Live Polling
                </span>
              </div>
              <div className="flex-1 relative h-32 w-full mt-auto rounded-xl overflow-hidden">
                {chartData.length > 0 ? (
                  <TelemetryCharts data={chartData} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-900/60 border border-slate-700/50 rounded-xl">
                    <span className="text-slate-500 text-xs">No telemetry data for the last 24h</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. Webhook Failure Logs */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
              <h3 className="text-sm font-bold text-slate-200">
                Recent Webhook Delivery Failures
              </h3>
              <ExportButton logs={activeVendor.webhookLogs} vendorSlug={activeVendor.slug} />


            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[768px]">
                {/* Table Header */}
                <div className="grid grid-cols-12 gap-4 pb-2.5 border-b border-slate-700/60 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  <div className="col-span-2">TIMESTAMP</div>
                  <div className="col-span-3">ENDPOINT / EVENT</div>
                  <div className="col-span-2">VENDOR STATUS</div>
                  <div className="col-span-4">PAYLOAD ERROR</div>
                  <div className="col-span-1 text-right">RETRY</div>
                </div>

                {/* Rows */}
                {activeVendor.webhookLogs.length === 0 ? (
                  <div className="py-6 text-center text-slate-500 text-xs">
                    No failed webhooks logged for this vendor.
                  </div>
                ) : (
                  activeVendor.webhookLogs.map((log) => (
                    <div key={log.id} className="grid grid-cols-12 gap-4 py-3 border-b border-slate-700/30 items-center text-xs text-slate-300 hover:bg-slate-700/20 transition-colors">
                      <div className="col-span-2 text-slate-400">
                        {log.timestamp.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </div>
                      <div className="col-span-3 flex flex-col">
                        <span className="font-semibold text-slate-200 truncate">
                          {log.targetEndpoint}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {log.eventType}
                        </span>
                      </div>
                      <div className="col-span-2 flex flex-col items-start gap-1.5">
                        {/* 1. The crisp Status Code Badge */}
                        <span className="bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase shadow-[0_0_8px_rgba(239,68,68,0.2)]">
                          {log.statusCode || "ERR_UNKNOWN"}
                        </span>

                        {/* 2. The human-readable explanation */}
                        <span className="text-[10px] text-slate-400 leading-tight pr-4">
                          {log.errorMessage}
                        </span>
                      </div>

                      <div className="col-span-4 text-[10px] font-mono text-slate-400 truncate">
                        {JSON.stringify(log.payload)}
                      </div>
                      <div className="col-span-1 text-right">
                        <button className="text-blue-400 hover:text-blue-300 hover:underline">
                          Retry
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/vendor-slas/page.tsx ==========
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import VendorSearchInput from "@/components/VendorSearchInput";
import NewTicketButton from "@/components/NewTicketButton";
import { Suspense } from "react";

function VendorSLAsContent() {
  const searchParams = useSearchParams();
  const category = searchParams.get('category') || '';
  const query = searchParams.get('query') || '';

  // Build the URL parameters for the API
  const urlParams = new URLSearchParams();
  if (category) urlParams.set('category', category);
  if (query) urlParams.set('query', query);
  
  const apiUrl = `/api/admin/vendors?${urlParams.toString()}`;

  // SWR Magic: Fetch data and automatically poll every 5 seconds
  const { data, error, isLoading } = useSWR(apiUrl, fetcher, { 
    refreshInterval: 5000 
  });

  if (isLoading) {
    return <div className="p-10 text-center text-slate-400">Loading vendor telemetry...</div>;
  }
  if (error || !data) {
    return <div className="p-10 text-center text-red-500">Failed to load live vendor data.</div>;
  }

  const vendors = data.vendors;
  const categoryCounts = data.categoryCounts;

  const getCategoryCount = (catName: string) => {
    const match = categoryCounts.find((c: any) => c.category === catName);
    return match ? match._count : 0;
  };

  const allTickets = vendors.flatMap((v: any) =>
    v.tickets.map((ticket: any) => ({ ...ticket, vendorName: v.name, vendorSlug: v.slug }))
  );

  const pendingTickets = allTickets.filter((t: any) => t.status === "OPEN" && !t.assigneeId);
  const inProgressTickets = allTickets.filter((t: any) => t.status === "IN_PROGRESS" || (t.status === "OPEN" && t.assigneeId));
  const resolvedTickets = allTickets.filter((t: any) => t.status === "RESOLVED" || t.status === "CLOSED");

  const now = new Date();
  const breachedTickets = allTickets.filter((t: any) => 
    t.slaBreachAt && new Date(t.slaBreachAt) < now && t.status !== "RESOLVED" && t.status !== "CLOSED"
  );

  const activeVendors = vendors.filter(
    (v: any) => v.status === "DEGRADED" || v.status === "OPERATIONAL"
  );

  return (
    <div
      className="border rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between bg-slate-800/50 backdrop-blur-md border-slate-700/40"
      style={{
        boxShadow: "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
      }}
    >
      {/* Ambient Glowing Blur Orbs */}
      <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-600/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute w-96 h-96 bg-blue-600/10 blur-[100px] pointer-events-none rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />

      {/* Main Content Body: Kanban Board View */}
      <div className="relative z-10 w-full">
        {/* Top Filter & Search Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          {/* Filter Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/vendor-slas"
              className={`font-semibold text-xs px-3.5 py-2 rounded-xl shadow-sm transition-all ${!category
                ? "bg-blue-600 text-white"
                : "bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/40"
                }`}
            >
              All Vendors ({vendors.length})
            </Link>

            <Link
              href="/vendor-slas?category=Mobile Money Gateway"
              className={`font-semibold text-xs px-3.5 py-2 rounded-xl transition-all ${category === "Mobile Money Gateway"
                ? "bg-blue-600 text-white"
                : "bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/40"
                }`}
            >
              Mobile Money Gateway ({getCategoryCount("Mobile Money Gateway")})
            </Link>

            <Link
              href="/vendor-slas?category=Core Banking System"
              className={`font-semibold text-xs px-3.5 py-2 rounded-xl transition-all ${category === "Core Banking System"
                ? "bg-blue-600 text-white"
                : "bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/40"
                }`}
            >
              Fintech Core / CBS ({getCategoryCount("Core Banking System")})
            </Link>

            <Link
              href="/vendor-slas?category=Telecom Aggregator"
              className={`font-semibold text-xs px-3.5 py-2 rounded-xl transition-all ${category === "Telecom Aggregator"
                ? "bg-blue-600 text-white"
                : "bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/40"
                }`}
            >
              USSD Gateway ({getCategoryCount("Telecom Aggregator")})
            </Link>
          </div>

          {/* Search & Live SLA Metric */}
          <div className="flex items-center gap-3">
            <VendorSearchInput defaultValue={query ?? ""} />
            <div className="hidden sm:flex items-center gap-2 bg-slate-800/50 border border-slate-700/40 px-3 py-2 rounded-xl text-xs text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-slate-300 font-medium">SLA: {vendors[0]?.slaContract?.uptimeTarget ?? 99.9}%</span>
            </div>
            <NewTicketButton
              vendors={vendors.map((v: any) => ({ id: v.id, name: v.name }))}
            />
            <Link
              href="/vendor-slas/telemetry"
              className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
            >
              <span>Historical Telemetry</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
              </svg>
            </Link>
          </div>
        </div>

        {/* 4-Column SLA Kanban Board */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(320px,calc(50%-1rem))),1fr))] gap-4 overflow-x-auto pb-2">
          {/* Column 1: Pending Assignment */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.15)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Pending Assignment
                </span>
              </div>
              <span className="text-[11px] bg-slate-800 text-slate-400 font-medium px-2 py-0.5 rounded-full border border-slate-700/40">
                {pendingTickets.length}
              </span>
            </div>

            {pendingTickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center border border-dashed border-slate-700/50 rounded-xl">
                No pending tickets.
              </div>
            ) : (
              pendingTickets.map((ticket: any) => (
                <div key={ticket.id} className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-slate-500/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-blue-400 font-semibold text-xs">
                      #{ticket.vendorSlug}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ticket.severity === "CRITICAL" ? "bg-red-500/20 text-red-400" :
                      ticket.severity === "MEDIUM" ? "bg-amber-500/20 text-amber-400" :
                        "bg-slate-500/20 text-slate-300"
                      }`}>
                      {ticket.severity}
                    </span>
                  </div>
                  <div className="text-white font-medium text-xs leading-snug">
                    {ticket.summary}
                  </div>
                  <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                    <span>
                      Vendor: <strong className="text-slate-300 font-normal">{ticket.vendorName}</strong>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Column 2: Active SLA Countdown */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.15)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Active Countdown
                </span>
              </div>
              <span className="text-[11px] bg-amber-500/20 text-amber-300 font-medium px-2 py-0.5 rounded-full border border-amber-500/30">
                {activeVendors.length}
              </span>
            </div>

            {activeVendors.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center">
                No active SLA countdowns matching query.
              </div>
            ) : (
              activeVendors.map((vendor: any) => {
                const latestPing = vendor.telemetryLogs[0];
                return (
                  <div
                    key={vendor.id}
                    className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-amber-400/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-blue-400 font-semibold text-xs">
                        #{vendor.slug}
                      </span>
                      <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                        {vendor.status}
                      </span>
                    </div>
                    <div className="text-white font-medium text-xs leading-snug">
                      {vendor.name}
                    </div>
                    <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                      <span>
                        Vendor:{" "}
                        <strong className="text-slate-300 font-normal">
                          {vendor.category}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs mt-0.5">
                      <span className="text-slate-400 text-[11px]">Latest Latency:</span>
                      <span className="text-amber-300 font-bold text-xs flex items-center gap-1.5">
                        <svg className="w-3 h-3 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                        </svg>
                        {latestPing ? `${latestPing.latencyMs}ms` : "N/A"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Column 3: In Progress / Assigned */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-indigo-500/20 shadow-[0_8px_30px_rgba(99,102,241,0.1)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                  In Progress / Assigned
                </span>
              </div>
              <span className="text-[11px] bg-indigo-500/20 text-indigo-300 font-medium px-2 py-0.5 rounded-full border border-indigo-500/40">
                {inProgressTickets.length}
              </span>
            </div>

            {inProgressTickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center border border-dashed border-indigo-900/50 rounded-xl">
                No active assignments.
              </div>
            ) : (
              inProgressTickets.map((ticket: any) => (
                <div key={ticket.id} className="bg-indigo-500/10 backdrop-blur-md border border-indigo-500/40 hover:border-indigo-400 rounded-2xl p-4 shadow-lg shadow-indigo-500/10 transition-all flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-indigo-400 font-bold text-xs">#{ticket.vendorSlug}</span>
                    <span className="bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded text-[10px] font-bold">{ticket.severity}</span>
                  </div>
                  <div className="text-white font-semibold text-xs leading-snug">{ticket.summary}</div>
                  <div className="text-slate-400 text-[11px] border-t border-slate-700/30 pt-2 mt-0.5">
                    Vendor: <strong className="text-slate-300 font-medium">{ticket.vendorName}</strong>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Column 4: Breached / Escalated */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-red-500/20 shadow-[0_8px_30px_rgba(239,68,68,0.1)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                <span className="text-xs font-semibold uppercase tracking-wider text-red-400">
                  Breached SLAs
                </span>
              </div>
              <span className="text-[11px] bg-red-500/20 text-red-300 font-medium px-2 py-0.5 rounded-full border border-red-500/40">
                {breachedTickets.length}
              </span>
            </div>

            {breachedTickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center border border-dashed border-red-900/50 rounded-xl">
                No breached SLAs.
              </div>
            ) : (
              breachedTickets.map((ticket: any) => (
                <div key={ticket.id} className="bg-red-500/10 backdrop-blur-md border border-red-500/40 hover:border-red-400 rounded-2xl p-4 shadow-lg shadow-red-500/10 transition-all flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-red-400 font-bold text-xs">#{ticket.vendorSlug}</span>
                    <span className="bg-red-500/20 text-red-300 px-2 py-0.5 rounded text-[10px] font-bold">{ticket.severity}</span>
                  </div>
                  <div className="text-white font-semibold text-xs leading-snug">{ticket.summary}</div>
                  <div className="text-slate-400 text-[11px] border-t border-slate-700/30 pt-2 mt-0.5">
                    Vendor: <strong className="text-slate-300 font-medium">{ticket.vendorName}</strong>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Column 5: Resolved Today */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.15)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Resolved Today
                </span>
              </div>
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 font-medium px-2 py-0.5 rounded-full border border-emerald-500/30">
                {resolvedTickets.length}
              </span>
            </div>

            {resolvedTickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center border border-dashed border-emerald-900/50 rounded-xl">
                No tickets resolved today.
              </div>
            ) : (
              resolvedTickets.map((ticket: any) => (
                <div
                  key={ticket.id}
                  className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-emerald-500/40 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5 opacity-90 hover:opacity-100"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-semibold text-xs">
                      #{ticket.vendorSlug}
                    </span>
                    <span className="bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                      RESOLVED
                    </span>
                  </div>
                  <div className="text-white font-medium text-xs leading-snug">
                    {ticket.summary}
                  </div>
                  <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                    <span>
                      Vendor: <strong className="text-emerald-400 font-normal">{ticket.vendorName}</strong>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom System Diagnostic Telemetry Strip */}
      <div className="relative z-10 pt-6 mt-6 border-t border-slate-700/40 flex flex-wrap items-center justify-between text-[11px] font-medium text-slate-400 uppercase tracking-wider gap-3">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            LIVE POLLING: <strong className="text-emerald-400">ACTIVE (5s)</strong>
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            NODE: US-EAST-A (REDUNDANT)
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>PLATFORM VERSION: 4.8.2-RELEASE</span>
          <Link
            href="/vendor-slas/telemetry"
            className="normal-case tracking-normal text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1"
          >
            View API telemetry
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VendorSLAsPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-slate-500">Loading Vendor Command Center...</div>}>
      <VendorSLAsContent />
    </Suspense>
  );
}


========== src/app/(dashboard)/members/page.tsx ==========
"use client";

import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { useState } from "react";
import { formatKsh } from "@/lib/utils";

export default function AdminMembersDirectoryPage() {
  const { data: members = [], error, isLoading } = useSWR("/api/admin/members", fetcher);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredMembers = members.filter((m: any) => 
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (m.phoneNumber && m.phoneNumber.includes(searchQuery))
  );

  return (
    <div className="flex flex-col w-full">
      {/* Ambient Backdrop Glows */}
      <div className="relative w-full">
        <div className="absolute -top-12 left-1/4 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none -z-10" />
        
        {/* Main Content Canvas */}
        <div
          className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        >
          <div className="relative z-10 flex flex-col font-mono">
            
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">Member Directory</h1>
                <p className="text-sm text-slate-400 mt-1">Complete repository of all registered SACCO members.</p>
              </div>
              <div className="w-full md:w-72">
                <input 
                  type="text" 
                  placeholder="Search by name, email, or phone..." 
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-2 px-4 text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Table */}
            <div className="bg-slate-900/40 rounded-2xl border border-slate-700/40 overflow-hidden shadow-inner">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-800/40 border-b border-slate-700/50 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-4">Member Name & Email</th>
                      <th className="px-5 py-4">Phone</th>
                      <th className="px-5 py-4 text-right">BOSA (Savings)</th>
                      <th className="px-5 py-4 text-right">FOSA (Liquidity)</th>
                      <th className="px-5 py-4 text-center">Txns</th>
                      <th className="px-5 py-4 text-center">Tickets</th>
                      <th className="px-5 py-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {isLoading ? (
                      <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-400">Loading members...</td></tr>
                    ) : error ? (
                      <tr><td colSpan={7} className="px-5 py-8 text-center text-red-400">Error loading members.</td></tr>
                    ) : filteredMembers.length === 0 ? (
                      <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-400">No members found.</td></tr>
                    ) : (
                      filteredMembers.map((member: any) => (
                        <tr key={member.id} className="hover:bg-slate-800/30 transition-colors group">
                          <td className="px-5 py-4">
                            <div className="font-semibold text-white text-sm">{member.name}</div>
                            <div className="text-xs text-slate-500">{member.email}</div>
                          </td>
                          <td className="px-5 py-4 text-sm text-slate-300">
                            {member.phoneNumber || <span className="text-slate-600 italic">Not set</span>}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="text-emerald-400 font-medium text-sm">
                              {formatKsh(member.memberWallet?.depositsBalance || 0)}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="text-fuchsia-400 font-medium text-sm">
                              {formatKsh(member.memberWallet?.withdrawableBalance || 0)}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span className="text-xs bg-slate-800 border border-slate-700 rounded-full px-2 py-0.5 text-slate-300">
                              {member._count.transactions}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span className={`text-xs border rounded-full px-2 py-0.5 ${member._count.memberTickets > 0 ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
                              {member._count.memberTickets}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Link href={`/members/${member.id}`} className="text-blue-400 hover:text-blue-300 text-xs font-semibold px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors border border-blue-500/20 inline-block">
                              View 360
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/members/[id]/page.tsx ==========
"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { formatKsh } from "@/lib/utils";
import { format } from "date-fns";
import Link from "next/link";
import { useState, useEffect, use } from "react";
import { toast } from "react-hot-toast";

export default function Member360Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: member, error, isLoading, mutate } = useSWR(`/api/admin/members/${id}`, fetcher);
  
  const [selectedTxnIds, setSelectedTxnIds] = useState<Set<string>>(new Set());
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [developers, setDevelopers] = useState<any[]>([]);
  const [escalateNote, setEscalateNote] = useState("");
  const [selectedDeveloperId, setSelectedDeveloperId] = useState("");
  const [isEscalating, setIsEscalating] = useState(false);

  useEffect(() => {
    fetch("/api/admin/developers").then(r => r.json()).then(setDevelopers).catch(console.error);
  }, []);

  const toggleTxnSelection = (id: string) => {
    const newSet = new Set(selectedTxnIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedTxnIds(newSet);
  };

  const handleEscalate = async () => {
    if (!selectedDeveloperId || !escalateNote) {
      toast.error("Please select a developer and provide investigation notes.");
      return;
    }
    setIsEscalating(true);
    const toastId = toast.loading("Escalating transactions to developer...");
    try {
      const res = await fetch(`/api/admin/members/${id}/escalate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionIds: Array.from(selectedTxnIds),
          assigneeId: selectedDeveloperId,
          notes: escalateNote
        })
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success("Transactions escalated successfully!", { id: toastId });
      setIsEscalateModalOpen(false);
      setSelectedTxnIds(new Set());
      setEscalateNote("");
      setSelectedDeveloperId("");
    } catch (err: any) {
      toast.error(err.message || "Failed to escalate", { id: toastId });
    } finally {
      setIsEscalating(false);
    }
  };


  if (isLoading) return <div className="p-8 text-center text-slate-400 font-mono">Loading Member 360 View...</div>;
  if (error || !member) return <div className="p-8 text-center text-red-400 font-mono">Failed to load member data.</div>;

  return (
    <div className="flex flex-col w-full max-w-7xl mx-auto space-y-6 font-mono">
      
      {/* Back Button */}
      <div className="mb-2">
        <Link 
          href="/members" 
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800/50 px-3 py-1.5 rounded-lg transition-all w-fit border border-transparent hover:border-slate-700/50"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Members
        </Link>
      </div>

      {/* Top Header Card */}
      <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-3xl p-6 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-2xl shadow-sm">
            {member.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">{member.name}</h1>
            <div className="flex items-center gap-3 text-sm text-slate-400 mt-1">
              <span>{member.email}</span>
              <span className="w-1 h-1 bg-slate-600 rounded-full" />
              <span>{member.phoneNumber || "No phone"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Wallet Snapshot */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-3xl p-6 shadow-lg">
          <div className="text-slate-400 text-xs font-bold tracking-wider uppercase mb-2">BOSA (Savings Deposits)</div>
          <div className="text-3xl font-bold text-emerald-400">{formatKsh(member.memberWallet?.depositsBalance || 0)}</div>
          <div className="text-xs text-slate-500 mt-2">Locked collateral base</div>
        </div>
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-fuchsia-400 rounded-3xl p-6 shadow-lg">
          <div className="text-slate-400 text-xs font-bold tracking-wider uppercase mb-2">FOSA (Withdrawable Liquidity)</div>
          <div className="text-3xl font-bold text-fuchsia-400">{formatKsh(member.memberWallet?.withdrawableBalance || 0)}</div>
          <div className="text-xs text-slate-500 mt-2">Active spendable balance</div>
        </div>
      </div>

      {/* Two-Column Layout for Ledger and Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Main Ledger (2/3 width) */}
        <div className="lg:col-span-2 bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-3xl overflow-hidden shadow-lg flex flex-col">
          <div className="p-5 border-b border-slate-700/50 bg-slate-800/80">
            <h2 className="text-lg font-bold text-white tracking-tight">Complete Transaction Ledger</h2>
            <p className="text-xs text-slate-400">Immutable chronological history of all financial movements.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-800/40 border-b border-slate-700/50 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 w-8"></th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3">Ref/Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {member.transactions.length === 0 ? (
                  <tr><td colSpan={6} className="p-4 text-center text-slate-500 text-sm">No transactions found.</td></tr>
                ) : (
                  member.transactions.map((tx: any) => {
                    const meta = typeof tx.metadata === 'string' ? JSON.parse(tx.metadata) : (tx.metadata || {});
                    const canRefund = !meta.refunded && tx.status !== "PENDING" && tx.type !== "INTERNAL_TRANSFER";
                    
                    return (
                      <tr key={tx.id} className={`hover:bg-slate-800/30 transition-colors ${meta.refunded ? 'opacity-50' : ''}`}>
                        <td className="px-4 py-3">
                          <input 
                            type="checkbox" 
                            checked={selectedTxnIds.has(tx.id)}
                            onChange={() => toggleTxnSelection(tx.id)}
                            className="rounded bg-slate-900 border-slate-700 text-blue-500 focus:ring-blue-500/50 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-300">
                          {format(new Date(tx.timestamp), "MMM d, HH:mm")}
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-semibold text-slate-200">{tx.type}</span>
                          {meta.refunded && <div className="text-[9px] text-red-400 uppercase tracking-wider mt-0.5">Refunded</div>}
                          {meta.isRefund && <div className="text-[9px] text-emerald-400 uppercase tracking-wider mt-0.5">Refund Credit</div>}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-white">
                          {formatKsh(tx.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                           <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                             tx.status === 'COMPLETED' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                             tx.status === 'FAILED' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
                             'bg-amber-500/10 border-amber-500/20 text-amber-400'
                           }`}>
                             {tx.status}
                           </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400 truncate max-w-[120px]">
                          {tx.mpesaReceiptNumber || meta.receipt || "-"}
                        </td>

                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Support Tickets (1/3 width) */}
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-3xl overflow-hidden shadow-lg flex flex-col">
          <div className="p-5 border-b border-slate-700/50 bg-slate-800/80">
            <h2 className="text-lg font-bold text-white tracking-tight">Support Tickets</h2>
            <p className="text-xs text-slate-400">Issues raised by this member.</p>
          </div>
          <div className="p-4 flex flex-col gap-3 flex-1 overflow-y-auto">
            {member.memberTickets.length === 0 ? (
              <div className="text-center text-slate-500 text-sm py-8">No tickets raised.</div>
            ) : (
              member.memberTickets.map((ticket: any) => (
                <div key={ticket.id} className="bg-slate-900/50 border border-slate-700/50 rounded-xl p-3 flex flex-col gap-2">
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      {ticket.category || "GENERAL"}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' :
                      'bg-amber-500/10 border-amber-500/20 text-amber-500'
                    }`}>
                      {ticket.status}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-200 leading-snug">
                    {ticket.summary}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {format(new Date(ticket.createdAt), "MMM d, yyyy")}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* Sticky Action Bar */}
      {selectedTxnIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-800 border border-slate-600 rounded-full px-6 py-3 shadow-2xl flex items-center gap-4 z-40 animate-in slide-in-from-bottom-10">
          <span className="text-white font-semibold text-sm">
            {selectedTxnIds.size} transaction{selectedTxnIds.size > 1 ? 's' : ''} selected
          </span>
          <button
            onClick={() => setIsEscalateModalOpen(true)}
            className="bg-violet-600 hover:bg-violet-500 text-white px-4 py-1.5 rounded-full text-sm font-bold shadow-lg transition-colors"
          >
            Escalate to Developer
          </button>
        </div>
      )}

      {/* Escalation Modal */}
      {isEscalateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <h3 className="text-xl font-bold text-white mb-2">Escalate to Developer</h3>
            <p className="text-slate-400 text-xs mb-6">Create a focused investigation ticket containing only the {selectedTxnIds.size} selected transactions.</p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Assign To</label>
                <select 
                  value={selectedDeveloperId}
                  onChange={(e) => setSelectedDeveloperId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:outline-none focus:border-violet-500"
                >
                  <option value="">Select a Developer...</option>
                  {developers.map(dev => (
                    <option key={dev.id} value={dev.id}>{dev.name} ({dev.email})</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Investigation Notes</label>
                <textarea 
                  value={escalateNote}
                  onChange={(e) => setEscalateNote(e.target.value)}
                  placeholder="Describe the issue... (e.g. Member purchased KPLC tokens but didn't receive SMS)"
                  rows={4}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-violet-500 placeholder-slate-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-8">
              <button 
                onClick={() => setIsEscalateModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleEscalate}
                disabled={isEscalating}
                className="bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-lg transition-colors"
              >
                {isEscalating ? "Escalating..." : "Confirm Escalation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


========== src/app/(dashboard)/incidents/page.tsx ==========
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { TriageFilters } from "@/components/TriageFilters";
import { Suspense } from "react";

function IncidentsContent() {
  const searchParams = useSearchParams();
  const filter = searchParams.get('filter') || 'all';
  const query = (searchParams.get('query') || '').toLowerCase();
  const currentPage = parseInt(searchParams.get('page') || '1', 10);
  const page = isNaN(currentPage) || currentPage < 1 ? 1 : currentPage;
  const PAGE_SIZE = 5;

  // SWR Magic: Fetch data and automatically poll every 10 seconds!
  const { data: tickets = [], error, isLoading } = useSWR('/api/admin/incidents', fetcher, { 
    refreshInterval: 10000 
  });

  if (isLoading) {
    return <div className="p-8 text-center text-slate-400">Loading live incident telemetry...</div>;
  }
  if (error) {
    return <div className="p-8 text-center text-red-500">Failed to load incident feed.</div>;
  }

  // --- MTTR CALCULATION ---
  const resolvedTickets = tickets.filter((t: any) => t.resolvedAt !== null);
  let mttrDisplay = "N/A";

  if (resolvedTickets.length > 0) {
    const totalMs = resolvedTickets.reduce((sum: number, t: any) => {
      return sum + (new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime());
    }, 0);
    const avgMinutes = Math.round((totalMs / resolvedTickets.length) / 60000);
    mttrDisplay = avgMinutes < 60
      ? `${avgMinutes}m`
      : `${Math.floor(avgMinutes / 60)}h ${avgMinutes % 60}m`;
  }

  const now = new Date();
  
  // -- CORRECTED ACTIVE COUNTS --
  const activeTickets = tickets.filter((t: any) => t.status !== "RESOLVED" && t.status !== "CLOSED");
  const activeCriticalCount = activeTickets.filter((t: any) => t.severity === "CRITICAL").length;
  const activeUnassignedCount = activeTickets.filter((t: any) => !t.assigneeId).length;
  const activeAllCount = activeTickets.length;

  const breachedCount = activeTickets.filter((t: any) => t.status === "OPEN" && t.slaBreachAt && new Date(t.slaBreachAt) < now).length;

  let displayTickets = tickets;

  if (filter === "breached") {
    displayTickets = displayTickets.filter((t: any) => t.status === "OPEN" && t.slaBreachAt && new Date(t.slaBreachAt) < now);
  }

  if (query) {
    displayTickets = displayTickets.filter((t: any) => 
      t.summary.toLowerCase().includes(query) || 
      t.id.toLowerCase().includes(query)
    );
  }

  const totalPages = Math.ceil(displayTickets.length / PAGE_SIZE) || 1;
  const paginatedTickets = displayTickets.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const createPageUrl = (newPage: number) => {
    const urlParams = new URLSearchParams();
    if (filter && filter !== 'all') urlParams.set('filter', filter);
    if (query) urlParams.set('query', query);
    urlParams.set('page', newPage.toString());
    return `/incidents?${urlParams.toString()}`;
  };

  return (
    <div className="flex flex-col w-full">
      {/* Ambient Backdrop Glows */}
      <div className="relative w-full">
        <div className="absolute -top-12 left-1/4 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none -z-10" />
        <div className="absolute top-1/3 -right-16 w-80 h-80 rounded-full bg-red-500/10 blur-[120px] pointer-events-none -z-10" />

        {/* Main Content Canvas (Floating Frosted Glass Container) */}
        <div
          className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
          style={{
            boxShadow:
              "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
          }}
        >
          {/* Ambient Glow Orbs within Canvas Frame */}
          <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-indigo-500/10 blur-[90px] pointer-events-none" />

          <div className="relative z-10 flex flex-col font-mono">
            {/* 1. Top Metrics Dashboard (Using new synced card aesthetic) */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">
              {/* Metric 1: Critical (P1) */}
              <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-red-500 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
                <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
                  <span className="truncate">CRITICAL (P1)</span>
                  <svg className="w-4 h-4 text-red-500/80 flex-shrink-0 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="text-red-400 font-bold text-xl tracking-tight mt-2">
                  {activeCriticalCount} ACTIVE
                </div>
                <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
                  <span className={`w-2 h-2 rounded-full ${activeCriticalCount > 0 ? 'bg-red-500 animate-pulse' : 'bg-slate-500'} flex-shrink-0`} />
                  <span className="truncate">● P1 Triage Priority</span>
                </div>
              </div>

              {/* Metric 2: Unassigned */}
              <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-amber-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
                <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
                  <span className="truncate">UNASSIGNED</span>
                  <svg className="w-4 h-4 text-amber-400/80 flex-shrink-0 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                  </svg>
                </div>
                <div className="text-amber-300 font-bold text-xl tracking-tight mt-2">
                  {activeUnassignedCount} PENDING
                </div>
                <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
                  <span className={`w-2 h-2 rounded-full ${activeUnassignedCount > 0 ? 'bg-amber-500' : 'bg-slate-500'} flex-shrink-0`} />
                  <span className="truncate">● Awaiting Dispatch</span>
                </div>
              </div>

              {/* Metric 3: Active Incidents */}
              <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-blue-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
                <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
                  <span className="truncate">ACTIVE (ALL)</span>
                  <svg className="w-4 h-4 text-blue-400/80 flex-shrink-0 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <div className="text-blue-300 font-bold text-xl tracking-tight mt-2">
                  {activeAllCount} ONGOING
                </div>
                <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
                  <span className={`w-2 h-2 rounded-full ${activeAllCount > 0 ? 'bg-blue-500' : 'bg-slate-500'} flex-shrink-0`} />
                  <span className="truncate">● Network-wide</span>
                </div>
              </div>

              {/* Metric 4: System MTTR */}
              <Link href="/analytics" className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50 cursor-pointer group">
                <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
                  <span className="truncate">MTTR (7-DAY)</span>
                  <svg className="w-4 h-4 text-emerald-400/80 flex-shrink-0 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="text-emerald-400 font-bold text-xl tracking-tight mt-2 group-hover:underline">
                  {mttrDisplay}
                </div>
                <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                  <span className="truncate">● Mean Time To Resolve</span>
                </div>
              </Link>
            </div>

            {/* 2. Controls, Filter Tabs */}
            <TriageFilters activeCount={tickets.length} breachedCount={breachedCount} />

            {/* 3. Incident List (Table/Rows) */}
            <div className="bg-slate-900/40 rounded-2xl border border-slate-700/40 overflow-hidden shadow-inner">
              <div className="overflow-x-auto">
                <div className="min-w-[1024px]">
                  {/* Header */}
                  <div className="grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-slate-700/50 bg-slate-800/40 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <div className="col-span-2">INCIDENT ID</div>
                    <div className="col-span-4">DESCRIPTION &amp; TAGS</div>
                    <div className="col-span-2">STATUS</div>
                    <div className="col-span-2">ASSIGNEE</div>
                    <div className="col-span-1 text-right">SLA</div>
                    <div className="col-span-1 text-right">ACTION</div>
                  </div>
                  
                  {/* DYNAMIC DATABASE ROWS */}
                  {paginatedTickets.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-sm">
                      No incidents match this filter on this page.
                    </div>
                  ) : (
                    paginatedTickets.map((ticket: any) => {
                      let badgeColor = "bg-slate-500/10 border-slate-500/20 text-slate-400";
                      let dotColor = "bg-slate-500";
                      let pulse = "";

                      if (ticket.severity === "CRITICAL") {
                        badgeColor = "bg-red-500/10 border-red-500/20 text-red-400";
                        dotColor = "bg-red-500";
                        pulse = "animate-pulse";
                      } else if (ticket.severity === "MEDIUM") {
                        badgeColor = "bg-amber-500/10 border-amber-500/30 text-amber-400";
                        dotColor = "bg-amber-500";
                      } else if (ticket.severity === "LOW") {
                        badgeColor = "bg-blue-500/10 border-blue-500/20 text-blue-400";
                        dotColor = "bg-blue-500";
                      }

                      return (
                        <div key={ticket.id} className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center hover:bg-slate-800/30 transition-colors group">
                          {/* ID & Severity */}
                          <div className="col-span-2 flex flex-col">
                            <Link href={`/incidents/${ticket.id}`} className="text-white font-bold text-xs flex items-center gap-2 hover:text-blue-400 transition-colors">
                              <span className={`w-2 h-2 rounded-full ${dotColor} ${pulse}`} />{" "}
                              #INC-{ticket.id.substring(ticket.id.length - 4)}
                            </Link>
                            <span className={`text-[10px] mt-1 font-semibold border px-1.5 py-0.5 rounded w-max ${badgeColor}`}>
                              {ticket.severity}
                            </span>
                          </div>

                          {/* Summary & Tags */}
                          <div className="col-span-4 flex flex-col pr-4">
                            <span className="text-slate-200 text-sm font-medium leading-snug truncate">
                              {ticket.summary}
                            </span>
                            <div className="flex gap-2 mt-1.5">
                              {ticket.source === "MEMBER_APP" ? (
                                <>
                                  <span className="text-[9px] text-fuchsia-400 bg-fuchsia-500/10 px-1.5 py-0.5 rounded border border-fuchsia-500/20 truncate max-w-[150px]">
                                    {ticket.member?.name || "Member Request"}
                                  </span>
                                  <span className="text-[9px] text-slate-500 bg-slate-800/50 px-1.5 py-0.5 rounded border border-slate-700/30 truncate max-w-[150px]">
                                    {ticket.category || "General"}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="text-[9px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/50 truncate max-w-[150px]">
                                    {ticket?.vendor?.name || "System"}
                                  </span>
                                  <span className="text-[9px] text-slate-500 bg-slate-800/50 px-1.5 py-0.5 rounded border border-slate-700/30 truncate max-w-[100px]">
                                    {ticket?.vendor?.category || "Infrastructure"}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Status */}
                          <div className="col-span-2 flex items-center">
                            <span className="text-slate-400 text-[11px] font-semibold bg-slate-800 border border-slate-600/50 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                              <span className={`w-1.5 h-1.5 rounded-full ${ticket.status === 'OPEN' ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                              {ticket.status}
                            </span>
                          </div>

                          {/* Assignee */}
                          <div className="col-span-2 flex items-center gap-2">
                            {ticket.assignee ? (
                              <span className="text-slate-200 text-xs font-semibold bg-slate-800 border border-slate-600/50 px-2 py-1 rounded">
                                {ticket.assignee.name}
                              </span>
                            ) : (
                              <span className="text-slate-500 text-xs italic">Unassigned</span>
                            )}
                          </div>

                          {/* SLA Timer */}
                          <div className="col-span-1 text-right flex flex-col items-end">
                            {(() => {
                              if (ticket.resolvedAt) return <span className="text-emerald-400 font-bold text-xs">Resolved</span>;
                              if (!ticket.slaBreachAt) return <span className="text-slate-500 font-bold text-xs">No SLA</span>;

                              const nowTime = new Date();
                              const deadline = new Date(ticket.slaBreachAt);
                              const isBreached = nowTime > deadline;

                              if (isBreached) {
                                return (
                                  <span className="text-red-500 font-bold text-xs animate-pulse bg-red-500/10 px-2 py-0.5 rounded border border-red-500/30">
                                    BREACHED
                                  </span>
                                );
                              }

                              return <span className="text-amber-400 font-bold text-xs">Ticking</span>;
                            })()}
                          </div>

                          {/* Action */}
                          <div className="col-span-1 text-right">
                            <Link href={`/incidents/${ticket.id}`} className="text-blue-400 hover:text-blue-300 text-xs font-semibold px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors border border-blue-500/20 inline-block">
                              Open
                            </Link>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* 4. Bottom System Status / Pagination Strip */}
            <div className="mt-6 border-t border-slate-700/40 pt-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 gap-3">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  INCIDENT QUEUE POLLING: <strong className="text-emerald-400">LIVE (10s)</strong>
                </span>
                <span>
                  LAST UPDATE: <strong className="text-slate-300">Just now</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Link href={createPageUrl(page - 1)} className="px-2 py-1 rounded bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700/50 transition-colors">
                    Prev
                  </Link>
                ) : (
                  <button disabled className="px-2 py-1 rounded bg-slate-800/20 text-slate-600 border border-slate-700/30 cursor-not-allowed">
                    Prev
                  </button>
                )}
                <span className="px-2">Page {page} of {totalPages}</span>
                {page < totalPages ? (
                  <Link href={createPageUrl(page + 1)} className="px-2 py-1 rounded bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700/50 transition-colors">
                    Next
                  </Link>
                ) : (
                  <button disabled className="px-2 py-1 rounded bg-slate-800/20 text-slate-600 border border-slate-700/30 cursor-not-allowed">
                    Next
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function IncidentsPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-slate-500">Loading Command Center...</div>}>
      <IncidentsContent />
    </Suspense>
  );
}


========== src/app/(dashboard)/incidents/actions.ts ==========
"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { adminAuthOptions, devAuthOptions, memberAuthOptions } from "@/lib/auth";

export async function assignTicketAction(ticketId: string, developerId: string) {
  // 1. Fetch the developer so we know their actual name for the audit log
  const developer = await prisma.user.findUnique({
    where: { id: developerId }
  });

  // 2. Update the database (The Dispatch Order)
  await prisma.ticket.update({
    where: { id: ticketId },
    data: { 
      assigneeId: developerId,
      status: "IN_PROGRESS" // Enforce status sync!
    }
  });

  // 3. THE GHOST WRITER: Autonomously log the assignment to the Audit Trail!
  await prisma.ticketActivity.create({
    data: {
      ticketId: ticketId,
      type: "ASSIGNMENT",
      content: `System Dispatch: Ticket dynamically reassigned to ${developer?.name || "Agent"}`,
      // Note: userId is left null because this is an automated system dispatch log!
    }
  });

  // 4. Instantly refresh the UI to show the new assignee and the new timeline event
  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/incidents`);
  revalidatePath(`/developer/incidents`); // Also refresh the developer's inbox!
}

// --- CHUNK 4: THE MANUAL COMMENT BRIDGE ---
export async function postCommentAction(
  ticketId: string, 
  content: string, 
  isPublic: boolean = false,
  contextRole: "ADMIN" | "DEVELOPER" | "MEMBER" = "ADMIN"
) {
  if (!content || content.trim() === "") return;

  const session = 
    contextRole === "MEMBER" ? await getServerSession(memberAuthOptions) :
    contextRole === "DEVELOPER" ? await getServerSession(devAuthOptions) :
    await getServerSession(adminAuthOptions);
  
  await prisma.ticketActivity.create({
    data: {
      ticketId,
      type: "COMMENT",
      content,
      isPublic,
      userId: session?.user?.id || null
    }
  });

  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/developer/incidents/${ticketId}`);
  revalidatePath(`/member/requests/${ticketId}`);
}


========== src/app/(dashboard)/incidents/archive/page.tsx ==========
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ArchiveFilters } from "@/components/ArchiveFilters";

export default async function IncidentArchivePage({ 
  searchParams 
}: { 
  searchParams: Promise<{ [key: string]: string | string[] | undefined }> 
}) {
  const params = await searchParams;

  // --- CHUNK 2: THE CORE SEARCH ENGINE ---
  // 1. Extract the values from the URL
  const query = typeof params.query === 'string' ? params.query : undefined;
  const vendorId = typeof params.vendorId === 'string' ? params.vendorId : undefined;
  const severity = typeof params.severity === 'string' ? params.severity : undefined;
  const status = typeof params.status === 'string' ? params.status : undefined;
  const isOverride = typeof params.overrideStatus === 'string' && params.overrideStatus === 'true';
  const page = typeof params.page === 'string' ? parseInt(params.page) || 1 : 1;
  const pageSize = 10;

  // Helper to build pagination links while preserving filters
  const getPageUrl = (newPage: number) => {
    const newParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) newParams.set(key, value.toString());
    });
    newParams.set('page', newPage.toString());
    return `?${newParams.toString()}`;
  };

  // 2. Build the dynamic SQL 'WHERE' clause
  // Default Archive Rule: Only show tickets that are no longer active
  let statusFilter: any = { in: ["RESOLVED", "CLOSED"] };
  
  if (isOverride) {
    statusFilter = undefined; // GLOBAL OVERRIDE: Show ALL statuses (Open & Closed)
  } else {
    if (status === "RESOLVED") statusFilter = "RESOLVED";
    if (status === "CLOSED") statusFilter = "CLOSED";
  }

  const whereClause: any = {};
  if (statusFilter) {
    whereClause.status = statusFilter;
  }

  if (vendorId && vendorId !== "all") whereClause.vendorId = vendorId;
  if (severity && severity !== "all") whereClause.severity = severity;

  if (query) {
    whereClause.OR = [
      { id: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
      { description: { contains: query, mode: "insensitive" } },
    ];
  }

  // 3. Execute the heavy lifting on the database
  const tickets = await prisma.ticket.findMany({
    where: whereClause,
    include: { vendor: true },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const totalCount = await prisma.ticket.count({ where: whereClause });
  const totalPages = Math.ceil(totalCount / pageSize);
  // ---------------------------------------

  // Fetch vendors so we can dynamically populate the dropdown
  const vendors = await prisma.vendor.findMany();
  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header / Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/incidents"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Active Triage Board
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">Master Archive</span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Master Incidents Directory
          </h2>
          <p className="text-xs text-slate-400">
            Searchable historical ticket database for root-cause lookup and
            compliance auditing
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 bg-slate-900/60 border border-slate-700/50 px-3 py-1.5 rounded-xl">
            TOTAL HISTORICAL RECORDS:{" "}
            <strong className="text-white">{totalCount.toLocaleString()}</strong>
          </span>
        </div>
      </div>

      {/* Main Content Canvas (Floating Frosted Glass Container) */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* SPECIAL CASE WARNING BANNER */}
          {isOverride && (
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 flex items-start gap-3 animate-pulse shadow-[0_0_15px_rgba(59,130,246,0.1)]">
              <svg className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <h4 className="text-blue-400 font-bold text-sm">GLOBAL OVERRIDE ACTIVATED</h4>
                <p className="text-slate-300 text-xs mt-1 leading-relaxed">
                  You are viewing a direct drill-down from the Analytics Heatmap. The standard <strong>Closed-Only</strong> archive rule has been temporarily suspended. You are currently viewing <strong>both OPEN and CLOSED</strong> historical tickets to investigate the traffic spike.
                </p>
              </div>
            </div>
          )}

          {/* 1. Heavy Filter Control Matrix (Chunk 1) */}
          <ArchiveFilters vendors={vendors} />

          {/* 2. Historical Incidents Data Table */}
          <section className="bg-slate-900/50 border border-slate-700/40 rounded-2xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <div className="min-w-[1080px]">
                {/* Table Header */}
                <div className="grid grid-cols-12 gap-4 px-5 py-3.5 bg-slate-900/80 border-b border-slate-700/60 text-[11px] font-semibold text-slate-400 uppercase tracking-wider select-none">
                  <div className="col-span-2">TICKET ID</div>
                  <div className="col-span-4">
                    ISSUE SUMMARY &amp; ROOT CAUSE
                  </div>
                  <div className="col-span-2">VENDOR / SERVICE</div>
                  <div className="col-span-2">RESOLUTION METRIC</div>
                  <div className="col-span-1">LOG DATE</div>
                  <div className="col-span-1 text-right">ACTION</div>
                </div>

                {tickets.length === 0 ? (
                  <div className="px-5 py-8 text-center text-slate-400 text-xs">
                    No historical incidents match this exact filter criteria.
                  </div>
                ) : (
                  tickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center text-xs hover:bg-slate-700/20 transition-colors"
                    >
                      <div className="col-span-2 flex flex-col">
                        <span className="text-white font-bold">
                          #INC-{ticket.id.substring(0, 4)}
                        </span>
                        <span
                          className={`text-[10px] font-semibold border px-1.5 py-0.5 rounded w-max mt-1 ${
                            ticket.severity === "CRITICAL"
                              ? "text-red-400 bg-red-500/10 border-red-500/20"
                              : ticket.severity === "MEDIUM"
                              ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
                              : "text-blue-400 bg-blue-500/10 border-blue-500/20"
                          }`}
                        >
                          {ticket.severity}
                        </span>
                      </div>
                      <div className="col-span-4 flex flex-col pr-4">
                        <span className="text-slate-200 font-medium leading-snug">
                          {ticket.summary}
                        </span>
                        <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                          {ticket.description || "No root cause documentation provided."}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block truncate max-w-full" title={ticket.vendor.name}>
                          {ticket.vendor.name}
                        </span>
                      </div>
                      <div className="col-span-2 flex flex-col">
                        <span className={`font-semibold flex items-center gap-1 ${
                          ticket.status === "RESOLVED" ? "text-emerald-400" : "text-slate-400"
                        }`}>
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                          {ticket.status}
                        </span>
                      </div>
                      <div className="col-span-1 text-slate-400 whitespace-nowrap">
                        {new Date(ticket.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric"
                        })}
                      </div>
                      <div className="col-span-1 text-right">
                        <Link
                          href={`/incidents/${ticket.id}`}
                          className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Pagination Controls Footer */}
            <div className="bg-slate-900/80 border-t border-slate-700/60 px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div className="text-slate-400 flex items-center gap-2">
                <span>
                  Showing <strong className="text-white">{tickets.length > 0 ? (page - 1) * pageSize + 1 : 0} - {Math.min(page * pageSize, totalCount)}</strong> of{" "}
                  <strong className="text-white">{totalCount.toLocaleString()}</strong> records
                </span>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Link
                    href={getPageUrl(page - 1)}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      page > 1
                        ? "bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border-slate-700/60"
                        : "bg-slate-800 text-slate-500 border-slate-700/50 cursor-not-allowed opacity-50 pointer-events-none"
                    }`}
                  >
                    Previous
                  </Link>
                  <span className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold shadow-sm">
                    {page}
                  </span>
                  <span className="text-slate-500 px-1">of {totalPages}</span>
                  <Link
                    href={getPageUrl(page + 1)}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      page < totalPages
                        ? "bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border-slate-700/60"
                        : "bg-slate-800 text-slate-500 border-slate-700/50 cursor-not-allowed opacity-50 pointer-events-none"
                    }`}
                  >
                    Next
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/incidents/[id]/page.tsx ==========
import Link from "next/link";
import { SlaTimer } from "@/components/SlaTimer";
import { AssignAgentDropdown } from "@/components/AssignAgentDropdown";
import { ActivityInput } from "@/components/ActivityInput";

interface PageProps {
  params: Promise<{ id: string }>;
}

import { prisma } from "@/lib/prisma";
import { TicketNotFound } from "@/components/TicketNotFound";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = 'force-dynamic';

export default async function IncidentDetailPage({ params }: PageProps) {
  const { id } = await params;

  // --- PHASE 1: THE SERVER FETCH ---
  // We fetch exactly one row from the database using its ID.
  // We use `include` to grab the connected Vendor and Assignee automatically!
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      vendor: true,
      assignee: true,
      activities: {
        orderBy: { createdAt: 'asc' },
        include: { user: true }
      }
    }
  });

  // --- PHASE 4 (CHUNK 2): FETCH THE DISPATCH ROSTER ---
  // We query the database for all users who have the role of DEVELOPER.
  // This gives the Admin the "roster" they need to reassign tickets.
  const developers = await prisma.user.findMany({
    where: { role: "DEVELOPER" }
  });
  // ----------------------------------------------------

  // If someone types a random ID in the URL that doesn't exist, show our animated error card!
  if (!ticket) {
    return <TicketNotFound />;
  }

  // Fetch escalated transactions if they exist
  const metadata = ticket.metadata ? (typeof ticket.metadata === 'string' ? JSON.parse(ticket.metadata) : ticket.metadata) : null;
  const escalatedTxnIds = (metadata as any)?.escalatedTransactionIds || [];
  let escalatedTransactions: any[] = [];
  if (escalatedTxnIds.length > 0) {
    escalatedTransactions = await prisma.transaction.findMany({
      where: { id: { in: escalatedTxnIds } },
      orderBy: { timestamp: 'desc' }
    });
  }
  // ---------------------------------

  return (
    <div className="flex flex-col w-full font-mono">
      {/* Invisible auto-refresh component keeps chat and status in real-time sync with Developer */}
      <AutoRefresh intervalMs={2000} />
      
      {/* Top Header & Breadcrumb Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/incidents"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Active Triage Board
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">Workspace</span>
          </div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white tracking-tight">
              Ticket #{ticket.id.split('-')[0].toUpperCase()}
            </h2>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
              ticket.severity === 'CRITICAL' ? 'bg-red-500/20 text-red-300 border-red-500/30' :
              ticket.severity === 'MEDIUM' ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' :
              'bg-blue-500/20 text-blue-300 border-blue-500/30'
            }`}>
              {ticket.severity}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Chunk 3: The Command Center Dropdown */}
          <AssignAgentDropdown 
            ticketId={ticket.id} 
            developers={developers} 
            currentAssigneeId={ticket.assigneeId} 
          />
          {/* Chunk 5: The Vendor Escalation Protocol (The Red Telephone) */}
          <button 
            disabled={!ticket.escalationRequested}
            title={!ticket.escalationRequested ? "A Developer must request an escalation first" : "Escalate to Vendor"}
            className={`text-xs font-semibold px-4 py-2 rounded-xl shadow-md transition-all ${
              ticket.escalationRequested 
                ? "bg-purple-600 hover:bg-purple-500 text-white animate-pulse shadow-purple-600/50 cursor-pointer" 
                : "bg-slate-700/30 text-slate-500 border border-slate-700/30 cursor-not-allowed"
            }`}
          >
            {ticket.escalationRequested ? "Execute Vendor Escalation" : "Escalate to Vendor (Locked)"}
          </button>
          {/* Chunk 1: The "Mark Resolved" button was intentionally purged from the Admin side to enforce RBAC bounds. */}
        </div>
      </div>

      {/* Main Content Canvas */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-red-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* 1. Incident Overview Header Card */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col md:flex-row justify-between gap-4"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div>
              <h3 className="text-base font-bold text-white mb-1">
                {ticket.summary}
              </h3>
              <p className="text-xs text-slate-400">
                Vendor ID:{" "}
                <span className="text-slate-200">{ticket.vendor?.name || 'N/A'}</span>
              </p>
            </div>
            <div className="flex items-center gap-6 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  Assignee
                </span>
                <span className="text-slate-200 font-semibold">{ticket.assignee?.name || 'Unassigned'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  Contractual SLA
                </span>
                <SlaTimer slaBreachAt={ticket.slaBreachAt} resolvedAt={ticket.resolvedAt} />
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  Vendor Status
                </span>
                <span className="text-amber-400 font-semibold">
                  Investigating
                </span>
              </div>
            </div>
          </div>

          {/* 2. Payload & Timeline Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Raw Diagnostic Error Payload Trace */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Diagnostic Ingress Log Trace
                </h4>
                <span className="text-[10px] bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded">
                  RAW PAYLOAD
                </span>
              </div>
              <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 font-mono text-xs text-emerald-400 overflow-x-auto shadow-inner flex-1 whitespace-pre-wrap">
                {ticket.description}
              </div>
            </div>

            {/* Right: Incident Audit Trail & Notes */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">
                Activity Timeline &amp; Escalation Notes
              </h4>

              <div className="space-y-4 flex-1 text-xs overflow-y-auto max-h-[250px] pr-2 scrollbar-thin scrollbar-thumb-slate-600 scrollbar-track-transparent">
                {ticket.activities.length === 0 ? (
                  <div className="text-slate-500 italic mt-2">No activity recorded yet.</div>
                ) : (
                  ticket.activities.map((activity) => (
                    <div 
                      key={activity.id} 
                      className={`flex gap-3 border-l-2 pl-3 ${
                        (activity as any).isPublic ? 'border-sky-500 bg-sky-900/20 py-1.5 -ml-1.5 rounded-r' :
                        activity.type === 'ASSIGNMENT' ? 'border-blue-500' :
                        activity.type === 'SYSTEM_ALERT' ? 'border-amber-500' :
                        activity.type === 'ESCALATION' ? 'border-purple-500' :
                        'border-slate-600'
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className={`font-semibold ${
                          (activity as any).isPublic ? 'text-sky-300' :
                          activity.type === 'SYSTEM_ALERT' ? 'text-amber-300' : 
                          activity.type === 'ESCALATION' ? 'text-purple-400' : 
                          'text-slate-200'
                        }`}>
                          {activity.content}
                        </span>
                        <span className={`text-[10px] mt-0.5 ${(activity as any).isPublic ? 'text-sky-500 font-bold' : 'text-slate-400'}`}>
                          {new Date(activity.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {activity.user ? activity.user.name : "System Action"}
                          {(activity as any).isPublic && " (Public Reply to Member)"}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Chunk 4: The Communication Bridge (Manual Comments) */}
              <ActivityInput ticketId={ticket.id} />
            </div>
          </div>

          {/* 3. Escalated Transaction Evidence Panel */}
          {escalatedTransactions.length > 0 && (
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg mt-6"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
            >
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <span>📋</span> Escalated Transaction Evidence
                </h4>
                <span className="text-[10px] bg-violet-500/20 text-violet-300 border border-violet-500/30 px-2 py-0.5 rounded font-bold">
                  {escalatedTransactions.length} TARGET(S)
                </span>
              </div>
              <div className="overflow-x-auto bg-slate-900/50 rounded-xl border border-slate-700/50">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/40 border-b border-slate-700/50 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3">Ref/Receipt</th>
                      <th className="px-4 py-3">Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {escalatedTransactions.map((tx: any) => (
                      <tr key={tx.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="px-4 py-3 text-slate-300">
                          {new Date(tx.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-200">{tx.type}</td>
                        <td className="px-4 py-3 text-right font-bold text-white">
                          KSh {tx.amount.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-center">
                           <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                             tx.status === 'COMPLETED' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                             tx.status === 'FAILED' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
                             'bg-amber-500/10 border-amber-500/20 text-amber-400'
                           }`}>
                             {tx.status}
                           </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400 truncate max-w-[120px]">
                          {tx.mpesaReceiptNumber || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-[9px] break-all max-w-[200px]">
                          {tx.metadata ? (typeof tx.metadata === 'string' ? tx.metadata : JSON.stringify(tx.metadata)) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/analytics/page.tsx ==========
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import MttrChart from "@/components/MttrChart";

export default async function PerformanceAnalyticsPage() {
  // --- CHUNK 1: DATE SCOPING & DATA FETCHING ---
  
  // 1. Establish Temporal Boundaries
  // We need to define exactly what "now", "7 days ago", and "14 days ago" mean
  // in order to pull the correct subset of data for our dynamic charts.
  const now = new Date();
  
  const sevenDaysAgo = new Date(now.getTime());
  sevenDaysAgo.setDate(now.getDate() - 7);
  
  const fourteenDaysAgo = new Date(now.getTime());
  fourteenDaysAgo.setDate(now.getDate() - 14);

  // 2. Fetch Current Period Data (The primary dataset for our charts)
  // We only pull tickets where 'createdAt' is greater than or equal to 7 days ago.
  const currentPeriodTickets = await prisma.ticket.findMany({
    where: {
      createdAt: {
        gte: sevenDaysAgo,
      },
    },
  });

  // 3. Fetch Previous Period Data (For calculating trend velocity)
  // We pull tickets created between 14 and 7 days ago. This acts as our baseline
  // to mathematically prove if the team is getting faster or slower.
  const previousPeriodTickets = await prisma.ticket.findMany({
    where: {
      createdAt: {
        gte: fourteenDaysAgo,
        lt: sevenDaysAgo,
      },
    },
  });

  // --- CHUNK 2: KPI METRIC CALCULATIONS ---

  // Helper function to calculate Average MTTR in minutes for an array of tickets
  const calculateAverageMTTR = (tickets: any[]) => {
    const resolvedTickets = tickets.filter((t: any) => t.resolvedAt !== null);
    if (resolvedTickets.length === 0) return 0;

    const totalMs = resolvedTickets.reduce((sum: number, t: any) => {
      const ms = new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime();
      return sum + Math.max(0, ms);
    }, 0);

    return Math.round(totalMs / resolvedTickets.length / 60000); // 60000 ms in a minute
  };

  // 1. Calculate MTTR for both periods
  const currentMTTR = calculateAverageMTTR(currentPeriodTickets);
  const previousMTTR = calculateAverageMTTR(previousPeriodTickets);

  // 2. Calculate MTTR Trend
  let mttrTrendText = "No change";
  let mttrTrendIsFaster = true;

  if (previousMTTR > 0 && currentMTTR > 0) {
    const difference = previousMTTR - currentMTTR; 
    const mttrTrendPercent = Math.round((Math.abs(difference) / previousMTTR) * 100);
    
    if (difference > 0) {
      mttrTrendIsFaster = true;
      mttrTrendText = `↓ ${mttrTrendPercent}% faster`;
    } else if (difference < 0) {
      mttrTrendIsFaster = false;
      mttrTrendText = `↑ ${mttrTrendPercent}% slower`;
    }
  } else if (previousMTTR === 0 && currentMTTR > 0) {
    mttrTrendText = `New data`;
  }

  // 3. Calculate SLA Breach Rate for the Current Period
  const breachedTickets = currentPeriodTickets.filter((t) => {
    if (!t.slaBreachAt) return false;
    
    const breachTime = new Date(t.slaBreachAt).getTime();
    if (t.resolvedAt) {
      // If resolved, did it resolve after the breach time?
      return new Date(t.resolvedAt).getTime() > breachTime;
    }
    // If not resolved, is it currently past the breach time?
    return now.getTime() > breachTime;
  });

  const breachCount = breachedTickets.length;
  const totalTickets = currentPeriodTickets.length;
  const breachRatePercent = totalTickets > 0 ? ((breachCount / totalTickets) * 100).toFixed(1) : "0.0";
  const isBreachCritical = parseFloat(breachRatePercent) >= 5.0;

  // --- CHUNK 3: 7-DAY MTTR LINE CHART MATH ---
  const dailyMTTRs = [0, 0, 0, 0, 0, 0, 0];
  const dayLabels = ["", "", "", "", "", "", ""];

  for (let i = 0; i < 7; i++) {
    const dayStart = new Date(sevenDaysAgo.getTime());
    dayStart.setDate(dayStart.getDate() + i);
    dayStart.setHours(0, 0, 0, 0);

    const dayEnd = new Date(dayStart.getTime());
    dayEnd.setHours(23, 59, 59, 999);

    dayLabels[i] = dayStart.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();

    const dayTickets = currentPeriodTickets.filter(t => {
      const ticketTime = new Date(t.createdAt).getTime();
      return ticketTime >= dayStart.getTime() && ticketTime <= dayEnd.getTime();
    });

    dailyMTTRs[i] = calculateAverageMTTR(dayTickets);
  }

  // Format Data for Recharts
  const chartData = dailyMTTRs.map((mttr, index) => ({
    day: dayLabels[index],
    mttr: mttr
  }));
  // --- END CHUNK 3 ---

  // --- CHUNK 4: TICKET VOLUME & TEMPORAL HEATMAP ---
  const timeBlocks = [
    { label: "00-06", min: 0, max: 6 },
    { label: "06-12", min: 6, max: 12 },
    { label: "12-18", min: 12, max: 18 },
    { label: "18-24", min: 18, max: 24 }
  ];

  // Matrix: 4 TimeBlocks x 7 Days
  const heatmapMatrix = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0]
  ];

  let maxHeat = 0;
  let highestVolumeBlock = { day: "", time: "", count: 0 };

  currentPeriodTickets.forEach((t: any) => {
    const d = new Date(t.createdAt);
    // Find the correct column index by comparing against sevenDaysAgo
    const diffTime = Math.abs(d.getTime() - sevenDaysAgo.getTime());
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    // Bounds check to ensure ticket belongs to our 7 displayed columns
    if (diffDays >= 0 && diffDays < 7) {
      const hour = d.getHours();
      let blockIndex = -1;
      
      if (hour >= 0 && hour < 6) blockIndex = 0;
      else if (hour >= 6 && hour < 12) blockIndex = 1;
      else if (hour >= 12 && hour < 18) blockIndex = 2;
      else if (hour >= 18 && hour < 24) blockIndex = 3;

      if (blockIndex !== -1) {
        heatmapMatrix[blockIndex][diffDays]++;
        if (heatmapMatrix[blockIndex][diffDays] > maxHeat) {
          maxHeat = heatmapMatrix[blockIndex][diffDays];
        }
      }
    }
  });

  // Identify the exact highest volume block for the pattern detector
  heatmapMatrix.forEach((row, bIdx) => {
    row.forEach((count, dIdx) => {
      if (count === maxHeat && count > 0) {
        highestVolumeBlock = { day: dayLabels[dIdx], time: timeBlocks[bIdx].label, count };
      }
    });
  });

  // Map absolute volume numbers to semantic Tailwind CSS heat colors
  const getHeatmapColor = (count: number) => {
    if (count === 0) return "bg-slate-900/60 border-slate-700/40 text-transparent";
    const percent = count / maxHeat;
    if (percent === 1) return "bg-red-500/70 border-red-400 shadow-[0_0_10px_rgba(239,68,68,0.4)] text-white font-bold animate-pulse";
    if (percent > 0.6) return "bg-amber-500/30 border-amber-500/40 text-transparent";
    if (percent > 0.3) return "bg-blue-500/20 border-blue-500/30 text-transparent";
    return "bg-emerald-500/20 border-emerald-500/30 text-transparent";
  };
  // --- END CHUNK 4 ---

  // --- CHUNK 5: VENDOR SCORECARDS ---
  const vendors = await prisma.vendor.findMany();

  const vendorScorecards = vendors.map(vendor => {
    // 1. Filter the 7-day tickets for this specific vendor
    const vendorTickets = currentPeriodTickets.filter((t: any) => t.vendorId === vendor.id);
    
    // 2. Calculate Avg MTTR
    const avgMttr = calculateAverageMTTR(vendorTickets);
    
    // 3. Calculate SLA Adherence
    const vBreached = vendorTickets.filter((t: any) => {
      if (!t.slaBreachAt) return false;
      const breachTime = new Date(t.slaBreachAt).getTime();
      if (t.resolvedAt) return new Date(t.resolvedAt).getTime() > breachTime;
      return now.getTime() > breachTime;
    });

    const vTotal = vendorTickets.length;
    let adherencePercent = "100.0";
    if (vTotal > 0) {
      adherencePercent = (100 - (vBreached.length / vTotal) * 100).toFixed(1);
    }

    // Determine colors based on performance
    const isMttrCritical = avgMttr > 60;
    const isAdherenceCritical = parseFloat(adherencePercent) < 95.0;

    return {
      id: vendor.id,
      name: vendor.name,
      slug: vendor.slug,
      avgMttr,
      adherencePercent,
      isMttrCritical,
      isAdherenceCritical
    };
  });
  // --- END CHUNK 5 ---

  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header & Breadcrumb Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                />
              </svg>
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">
              Performance Analytics
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Internal Operations &amp; MTTR Analytics
          </h2>
          <p className="text-xs text-slate-400">
            Resolution velocity metrics, temporal incident heatmaps, and vendor
            efficiency scorecards
          </p>
        </div>

        {/* Bidirectional Quick Jump Links */}
        <div className="flex items-center gap-2">
          <Link
            href="/incidents"
            className="bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/60 text-xs font-semibold px-3 py-2 rounded-xl transition-all flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
            Active Triage Board
          </Link>
          <Link
            href="/vendor-slas/telemetry"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-sm hover:border-blue-400/60"
          >
            <span>Vendor Telemetry</span>
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </Link>
        </div>
      </div>

      {/* Main Content Canvas (Frosted Glass Outer Container) */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* 1. Internal Efficiency KPI Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* KPI 1: MTTR 7-Day Average */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg group hover:border-blue-500/50 transition-all"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-400 text-[11px] font-semibold tracking-wider">
                  AVG MTTR (7-DAY)
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className={`text-3xl font-bold ${mttrTrendIsFaster ? 'text-emerald-400' : 'text-red-400'} tracking-tight`}>
                  {currentMTTR}<span className="text-lg text-slate-400">m</span>
                </span>
                <span className={`${mttrTrendIsFaster ? 'text-emerald-400' : 'text-red-400'} text-xs font-bold mb-1`}>
                  {mttrTrendText}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Target: &lt; 60m statutory window
              </p>
            </div>

            {/* KPI 2: First-Contact Resolution */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <span className="text-slate-400 text-[11px] font-semibold tracking-wider block mb-2">
                FIRST-CONTACT RESOLUTION
              </span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-white tracking-tight">
                  84.2%
                </span>
                <span className="text-emerald-400 text-xs font-bold mb-1">
                  ↑ 3.1%
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Tier-1 resolved without escalation
              </p>
            </div>

            {/* KPI 3: SLA Breach Rate */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <span className="text-slate-400 text-[11px] font-semibold tracking-wider block mb-2">
                SLA BREACH RATE
              </span>
              <div className="flex items-end gap-2">
                <span className={`text-3xl font-bold ${isBreachCritical ? 'text-red-500 animate-pulse' : 'text-amber-400'} tracking-tight`}>
                  {breachRatePercent}%
                </span>
                <span className={`${isBreachCritical ? 'text-red-500' : 'text-amber-400'} text-xs font-bold mb-1`}>
                  {breachCount} tickets 7-Day
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Contractual penalty threshold: 5.0%
              </p>
            </div>

            {/* KPI 4: Incident Re-open Rate */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <span className="text-slate-400 text-[11px] font-semibold tracking-wider block mb-2">
                RE-OPEN RATE
              </span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-white tracking-tight">
                  0.6%
                </span>
                <span className="text-emerald-400 text-xs font-bold mb-1">
                  Optimal
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Root-cause verification health
              </p>
            </div>
          </div>

          {/* 2. Visualizations Row: MTTR Trend & Incident Density Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart Widget 1: 12-Week MTTR Trend */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Mean Time To Resolution (7-Day Daily Trend)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Daily average resolution time in minutes
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  TREND: IMPROVING
                </span>
              </div>

              {/* Recharts Component */}
              <MttrChart data={chartData} />
            </div>

            {/* Chart Widget 2: Incident Temporal Heatmap */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Ticket Volume &amp; Temporal Heatmap
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Incident density by day and time block
                  </p>
                </div>
                <Link
                  href="/incidents/archive"
                  className="text-[10px] text-blue-400 hover:text-blue-300 font-semibold hover:underline"
                >
                  View Archive Logs ➔
                </Link>
              </div>

              {/* Heatmap Grid (Days vs Time Slots) */}
              <div className="flex-1 flex flex-col justify-between gap-1.5 mt-2">
                {/* Header Days */}
                <div className="grid grid-cols-8 gap-1 text-[10px] text-slate-400 font-semibold text-center pb-1 border-b border-slate-700/60">
                  <span className="text-left">TIME</span>
                  {dayLabels.map((day, i) => (
                    <span key={i} className={highestVolumeBlock.day === day ? "text-red-400 font-bold" : ""}>
                      {day}
                    </span>
                  ))}
                </div>

                {/* Time Slots */}
                {timeBlocks.map((block, bIdx) => (
                  <div key={bIdx} className="grid grid-cols-8 gap-1 items-center text-[10px]">
                    <span className="text-slate-500 text-[9px]">{block.label}</span>
                    {heatmapMatrix[bIdx].map((count, dIdx) => {
                      const colorClass = getHeatmapColor(count);
                      const isSpike = count === maxHeat && count > 0;
                      
                      if (isSpike) {
                        return (
                          <Link
                            key={dIdx}
                            href="/incidents/archive?overrideStatus=true"
                            className={`h-6 rounded border flex items-center justify-center text-[9px] hover:scale-105 transition-transform ${colorClass} animate-pulse`}
                            title={`CRITICAL SPIKE: ${count} tickets`}
                          >
                            SPIKE
                          </Link>
                        );
                      }
                      return (
                        <div
                          key={dIdx}
                          className={`h-6 rounded border ${colorClass}`}
                          title={`${count} tickets`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-700/60 flex items-center justify-between text-[10px] text-slate-400">
                {highestVolumeBlock.count > 0 ? (
                  <>
                    <span className="text-red-400 font-semibold">
                      ★ Pattern Detected: Volume spike on {highestVolumeBlock.day} between {highestVolumeBlock.time} ({highestVolumeBlock.count} tickets)
                    </span>
                    <span className="text-slate-500">System Alert</span>
                  </>
                ) : (
                  <>
                    <span className="text-emerald-400 font-semibold">
                      ✓ No anomalies detected
                    </span>
                    <span className="text-slate-500">System Normal</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 3. Vendor Performance Scorecard Grid */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2 border-b border-slate-700/60 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Vendor Performance &amp; Efficiency Scorecards
                </h3>
                <p className="text-[11px] text-slate-400">
                  Comparative vendor MTTR, SLA compliance, and support ticket
                  velocity
                </p>
              </div>
              <Link
                href="/vendor-slas"
                className="text-xs text-blue-400 hover:text-blue-300 font-semibold hover:underline"
              >
                Manage SLAs in Kanban ➔
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {vendorScorecards.map((vendor) => (
                <div key={vendor.id} className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-all">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-white">
                        {vendor.name}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-[11px] mt-3">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Avg MTTR:</span>
                        <strong className={vendor.isMttrCritical ? "text-amber-400" : "text-slate-200"}>
                          {vendor.avgMttr} Minutes
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">SLA Adherence:</span>
                        <strong className={vendor.isAdherenceCritical ? "text-amber-400" : "text-emerald-400"}>
                          {vendor.adherencePercent}%
                        </strong>
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`/vendor-slas/telemetry?vendor=${vendor.slug}`}
                    className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-blue-400 hover:underline block text-right font-semibold"
                  >
                    Inspect Telemetry ➔
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/page.tsx ==========
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SlaTimer } from "@/components/SlaTimer";
import { UptimeDropdown } from "@/components/UptimeDropdown";
import AutoRefresh from "@/components/AutoRefresh";
import os from "os";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ window?: string }> }) {
  const t0 = performance.now();

  const resolvedSearchParams = await searchParams;
  const windowParam = resolvedSearchParams.window || '30d';
  let days = 30;
  if (windowParam === '24h') days = 1;
  else if (windowParam === '14d') days = 14;
  
  const thresholdDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  // 1. Fetch all unresolved tickets from the database
  const activeTickets = await prisma.ticket.findMany({
    where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
    include: { vendor: true },
    orderBy: { createdAt: "desc" },
  });

  // 2. Sort them so CRITICAL issues are always at the top, and take the top 5
  const triageTickets = activeTickets.sort((a, b) => {
    const weights: Record<string, number> = { CRITICAL: 3, MEDIUM: 2, LOW: 1 };
    return (weights[b.severity] || 0) - (weights[a.severity] || 0);
  }).slice(0, 5);

  // 3. Fetch Vendors for dynamic uplink status
  const vendors = await prisma.vendor.findMany({
    include: {
      slaContract: true,
      telemetryLogs: {
        where: { timestamp: { gte: thresholdDate } },
        orderBy: { timestamp: "desc" },
      },
    },
  });

  const processedVendors = vendors.map(v => {
    const totalPings = v.telemetryLogs.length;
    const successfulPings = v.telemetryLogs.filter(log => !log.isDegraded).length;
    const trueUptime = totalPings > 0 
      ? ((successfulPings / totalPings) * 100).toFixed(2)
      : "100.00";
    return {
      ...v,
      trueUptime,
      latestPing: v.telemetryLogs[0]
    };
  });

  const safaricom = processedVendors.find(v => v.slug === "safaricom-mpesa");
  const cbs = processedVendors.find(v => v.slug === "fintech-cbs");
  const ussd = processedVendors.find(v => v.slug === "ussd-gateway");

  const safaricomLatency = safaricom?.latestPing?.latencyMs || "N/A";
  const safaricomStatus = safaricom?.latestPing ? (safaricom.latestPing.isDegraded ? 'DEGRADED' : 'OPERATIONAL') : (safaricom?.status || "UNKNOWN");
  
  const cbsLatency = cbs?.latestPing?.latencyMs || "N/A";
  const cbsStatus = cbs?.latestPing ? (cbs.latestPing.isDegraded ? 'DEGRADED' : 'OPERATIONAL') : (cbs?.status || "UNKNOWN");
  const cbsUptime = cbs?.trueUptime || "100.00";
  
  const ussdLatency = ussd?.latestPing?.latencyMs || "N/A";
  const ussdStatus = ussd?.latestPing ? (ussd.latestPing.isDegraded ? 'DEGRADED' : 'OPERATIONAL') : (ussd?.status || "UNKNOWN");
  const ussdUptime = ussd?.trueUptime || "100.00";

  const activeCount = activeTickets.length;
  const criticalCount = activeTickets.filter(t => t.severity === "CRITICAL").length;

  const allTickets = await prisma.ticket.findMany();
  const breachedCount = allTickets.filter(t => t.slaBreachAt && t.slaBreachAt < new Date()).length;
  const slaCompliance = allTickets.length > 0 
    ? (((allTickets.length - breachedCount) / allTickets.length) * 100).toFixed(1) 
    : "100.0";

  const t1 = performance.now();
  const dbLatency = (t1 - t0).toFixed(0);
  const hostname = os.hostname();

  return (
    <div className="w-full flex flex-col justify-between h-full font-mono">
      <AutoRefresh intervalMs={10000} />
      <div className="relative z-10 w-full">
        <div className="flex items-center justify-end gap-3 mb-4">
          <UptimeDropdown />
          <Link
            href="/profile"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
          >
            <span>My Profile</span>
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M9 5l7 7-7 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </Link>
        </div>

        {/* Top Row: KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-5 mb-6">
          {/* Card 1: M-PESA GATEWAY */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
              <span>M-PESA GATEWAY</span>
              <svg
                className="w-4 h-4 text-emerald-400/80"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className={`${safaricomStatus === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-400'} font-bold text-lg tracking-tight mt-2`}>
              {safaricomStatus}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${safaricomStatus === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500 animate-pulse flex-shrink-0'}`} />
              <span className="truncate">● {safaricomLatency}ms Latency • {safaricom?.trueUptime || "100.00"}% Uptime</span>
            </div>
          </div>

          {/* Card 2: CORE BANKING (CBS) */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
              <span className="truncate">CORE BANKING (CBS)</span>
              <svg
                className="w-4 h-4 text-emerald-400/80 flex-shrink-0 ml-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className={`${cbsStatus === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-400'} font-bold text-lg tracking-tight mt-2`}>
              {cbsStatus}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${cbsStatus === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500 animate-pulse flex-shrink-0'}`} />
              <span className="truncate">● {cbsLatency}ms Latency • {cbsUptime}% Uptime</span>
            </div>
          </div>

          {/* Card 3: USSD GATEWAY */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
              <span className="truncate">USSD GATEWAY</span>
              <svg
                className="w-4 h-4 text-emerald-400/80 flex-shrink-0 ml-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className={`${ussdStatus === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-400'} font-bold text-lg tracking-tight mt-2`}>
              {ussdStatus}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${ussdStatus === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500 animate-pulse flex-shrink-0'}`} />
              <span className="truncate">● {ussdLatency}ms Latency • {ussdUptime}% Uptime</span>
            </div>
          </div>

          {/* Card 3: ACTIVE TICKETS */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-amber-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
              <span>ACTIVE TICKETS</span>
              <svg
                className="w-4 h-4 text-amber-400/80"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="text-amber-300 font-bold text-lg tracking-tight mt-2">
              {activeCount} UNRESOLVED
            </div>
            <div className="flex items-center gap-1.5 text-red-400 text-xs font-medium mt-1">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>● {criticalCount} Critical Priority</span>
            </div>
          </div>

          {/* Card 4: SLA COMPLIANCE */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-blue-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
              <span>SLA COMPLIANCE</span>
              <svg
                className="w-4 h-4 text-blue-400/80"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="text-blue-300 font-bold text-lg tracking-tight mt-2">
              {slaCompliance}%
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-xs mt-1">
              <span className="w-2 h-2 rounded-full bg-blue-400" />
              <span>Target: 99.0%</span>
            </div>
          </div>
        </div>

        {/* Bottom Section: 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Live Incident Triage Panel */}
          <div className="lg:col-span-8 bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-2xl p-6 shadow-lg flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-white font-bold text-base tracking-tight">
                    Live Incident Triage
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Active operational tickets requiring immediate resolution
                  </p>
                </div>
                <Link
                  className="text-blue-400 text-xs hover:underline flex items-center gap-1 font-medium transition-colors"
                  href="/incidents"
                >
                  <span>View All</span>
                  <span>→</span>
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="table-auto w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-700/50 text-slate-300 text-xs uppercase tracking-wider">
                      <th className="py-2.5 px-4 font-semibold rounded-l-lg">
                        TICKET ID
                      </th>
                      <th className="py-2.5 px-4 font-semibold">
                        INCIDENT TITLE
                      </th>
                      <th className="py-2.5 px-4 font-semibold">SEVERITY</th>
                      <th className="py-2.5 px-4 font-semibold">
                        SLA REMAINING
                      </th>
                      <th className="py-2.5 px-4 font-semibold rounded-r-lg">
                        STATUS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {triageTickets.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 text-xs border border-dashed border-slate-700/50 rounded-xl">
                          No active incidents requiring triage.
                        </td>
                      </tr>
                    ) : (
                      triageTickets.map((ticket) => {
                        let badgeClass = "bg-slate-500/20 text-slate-300";
                        if (ticket.severity === "CRITICAL") badgeClass = "bg-red-500/20 text-red-300";
                        if (ticket.severity === "MEDIUM") badgeClass = "bg-amber-500/20 text-amber-300";
                        if (ticket.severity === "LOW") badgeClass = "bg-blue-500/20 text-blue-300";

                        return (
                          <tr key={ticket.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="py-3 px-4 font-semibold text-blue-400">
                              <Link href={`/incidents/${ticket.id}`} className="hover:underline">
                                #INC-{ticket.id.substring(ticket.id.length - 4)}
                              </Link>
                            </td>
                            <td className="py-3 px-4 text-white font-medium truncate max-w-[200px]" title={ticket.summary}>
                              {ticket.summary}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`${badgeClass} px-2 py-0.5 rounded text-[10px] font-bold inline-block tracking-wider uppercase`}>
                                {ticket.severity}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-medium">
                              {ticket.slaBreachAt ? <SlaTimer slaBreachAt={ticket.slaBreachAt} resolvedAt={ticket.resolvedAt} /> : <span className="text-slate-500 text-[11px]">No SLA</span>}
                            </td>
                            <td className="py-3 px-4 text-slate-300 text-xs">
                              <span className="flex items-center gap-1.5">
                                <span className={`w-1.5 h-1.5 rounded-full ${ticket.status === 'OPEN' ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                                {ticket.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Vendor Uplink Status Panel */}
          <div className="lg:col-span-4 bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-2xl p-6 shadow-lg flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-white font-bold text-base tracking-tight">
                      Vendor Uplink Status
                    </h3>
                    <svg
                      className="w-4 h-4 text-blue-400 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Real-time carrier &amp; switch telemetry
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4 my-2">
                {processedVendors.map(vendor => (
                  <div key={vendor.id}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${vendor.status === 'OPERATIONAL' ? 'bg-emerald-400' : 'bg-red-400'} opacity-75`} />
                          <span className={`relative inline-flex rounded-full h-2 w-2 ${vendor.status === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        </span>
                        <span className="text-white font-medium">
                          {vendor.name}
                        </span>
                      </div>
                      <span className={`${vendor.status === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-300'} font-medium text-xs`}>
                        {vendor.trueUptime}% Uptime
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`${vendor.status === 'OPERATIONAL' ? 'bg-emerald-400' : 'bg-red-500'} h-full rounded-full transition-all duration-500`}
                        style={{ width: `${vendor.trueUptime}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-700/40 mt-4 text-[11px] text-slate-400 flex items-center justify-between">
              <span className="text-emerald-400 font-medium">
                ALL UPLINKS STABLE
              </span>
              <span className="text-slate-500">AUTO-REFRESH 10S</span>
            </div>
          </div>
        </div>
      </div>

      {/* Diagnostic Telemetry Strip */}
      <div className="relative z-10 pt-6 mt-6 border-t border-slate-700/40 flex flex-wrap items-center justify-between text-[11px] font-medium text-slate-400 uppercase tracking-wider gap-3">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2" title="Time taken to fetch and compute database metrics">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            DB LATENCY: {dbLatency}MS
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            NODE: {hostname.toUpperCase()} (REDUNDANT)
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>PLATFORM VERSION: 4.8.2-RELEASE</span>
          <Link
            href="/profile"
            className="normal-case tracking-normal text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1"
          >
            My Profile
            <svg
              className="w-3 h-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M9 5l7 7-7 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
}


========== src/app/(dashboard)/profile/page.tsx ==========
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import SignOutButton from "./SignOutButton";

export default async function AdminProfilePage() {
  const session = await getServerSession(adminAuthOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch directly from DB to ensure data is perfectly in sync
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      role: true,
      employeeId: true,
    }
  });

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto space-y-6 font-mono p-6">
      
      {/* Header section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">System Profile</h1>
          <p className="text-sm text-slate-500 mt-1">Manage your credentials and active session.</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-md border border-slate-200 dark:border-slate-600/30 rounded-3xl p-8 shadow-[0_8px_30px_rgb(0,0,0,0.06)] dark:shadow-lg flex flex-col">
        
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-200 dark:border-slate-700/50">
          <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-4xl shadow-md select-none">
            {user.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">{user.name}</h2>
            <div className="flex items-center gap-3 mt-2">
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 uppercase tracking-wide">
                {user.role} PRIVILEGES
              </span>
              <span className="text-xs text-slate-500">{user.id}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">Email Address</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium">{user.email}</p>
          </div>
          
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">Phone Number</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium">{user.phoneNumber || "Not configured"}</p>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">Employee ID</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium">{user.employeeId || "Not configured"}</p>
          </div>
        </div>

        {/* Sign out section */}
        <div className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-700/50">
          <p className="text-sm text-slate-500 mb-2">Securely terminate your current session on this device.</p>
          <SignOutButton />
        </div>

      </div>
    </div>
  );
}

========== src/app/(dashboard)/profile/SignOutButton.tsx ==========
"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";

export default function SignOutButton() {
  return (
    <button 
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="mt-6 bg-slate-800 hover:bg-red-600 border border-slate-700 hover:border-red-500 text-slate-300 hover:text-white px-6 py-3 rounded-xl font-bold flex items-center gap-3 transition-all shadow-lg w-fit"
    >
      <LogOut className="w-5 h-5" />
      Secure Sign Out
    </button>
  );
}


========== src/types/next-auth.d.ts ==========
import NextAuth, { DefaultSession, DefaultUser } from "next-auth"
import { JWT } from "next-auth/jwt"

declare module "next-auth" {
  /**
   * Returned by `useSession`, `getSession` and received as a prop on the `SessionProvider` React Context
   */
  interface Session {
    user: {
      id: string
      role: string
    } & DefaultSession["user"]
  }

  interface User extends DefaultUser {
    id: string
    role: string
  }
}

declare module "next-auth/jwt" {
  /** Returned by the `jwt` callback and `getToken`, when using JWT sessions */
  interface JWT {
    id: string
    role: string
  }
}

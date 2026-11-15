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

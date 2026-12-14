"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";
import { shortenHash } from "@/lib/utils";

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
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        stellarTxHash?: string;
        transaction?: {
          metadata?: {
            generatedToken?: string;
          } | null;
        } | null;
      };
      if (!res.ok) throw new Error(data.error || "Bill payment failed");

      const generatedToken =
        typeof data.transaction?.metadata?.generatedToken === "string"
          ? data.transaction.metadata.generatedToken
          : null;
      const refSuffix =
        typeof data.stellarTxHash === "string" && data.stellarTxHash
          ? ` (Ref: ${shortenHash(data.stellarTxHash)})`
          : "";

      if (generatedToken) {
        toast.success(`Token Generated: ${generatedToken}${refSuffix}`, {
          id: toastId,
          duration: 8000,
        });
      } else {
        toast.success(`Bill payment successful!${refSuffix}`, {
          id: toastId,
          duration: 6000,
        });
      }
      
      setAccountIdentifier("");
      setUtilityAmount("");
      router.refresh(); // Refresh to update balances
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Bill payment failed",
        { id: toastId }
      );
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
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        stellarTxHash?: string;
      };
      if (!res.ok) throw new Error(data.error || "Airtime purchase failed");

      const refSuffix =
        typeof data.stellarTxHash === "string" && data.stellarTxHash
          ? ` (Ref: ${shortenHash(data.stellarTxHash)})`
          : "";

      toast.success(`Airtime dispatched successfully!${refSuffix}`, {
        id: toastId,
        duration: 6000,
      });
      setPhoneNumber("");
      setAirtimeAmount("");
      router.refresh(); // Refresh to update balances
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Airtime purchase failed",
        { id: toastId }
      );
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
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        name?: string;
        error?: string;
      };
      if (!res.ok || !data.id || !data.name) {
        throw new Error(data.error || "Member not found");
      }

      setRecipientData({ id: data.id, name: data.name });
      toast.success(`Member Verified: ${data.name}`, { id: toastId });
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Member lookup failed",
        { id: toastId }
      );
      setRecipientData(null);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSendP2P = async () => {
    if (!recipientData || !p2pAmount) return toast.error("Please lookup member and enter amount");
    if (Number(p2pAmount) > withdrawableBalance) return toast.error("Insufficient withdrawable funds");
    
    setIsProcessing(true);
    const toastId = toast.loading(
      `Settling instant P2P transfer to ${recipientData.name} on Stellar...`
    );

    try {
      const res = await fetch("/api/utilities/p2p", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: recipientData.id, amount: Number(p2pAmount), notes: "SACCO P2P Transfer" })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        stellarTxHash?: string;
      };
      if (!res.ok) throw new Error(data.error || "P2P transfer failed");

      const refSuffix =
        typeof data.stellarTxHash === "string" && data.stellarTxHash
          ? ` (Ref: ${shortenHash(data.stellarTxHash)})`
          : "";

      toast.success(
        `Successfully sent Ksh ${Number(p2pAmount).toLocaleString()} to ${recipientData.name}!${refSuffix}`,
        { id: toastId, duration: 6000 }
      );
      setRecipientData(null);
      setRecipientEmail("");
      setP2pAmount("");
      router.refresh(); // Refresh to update balances
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "P2P transfer failed",
        { id: toastId }
      );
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
            <p className="text-xs text-slate-500">All Kenyan Networks</p>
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

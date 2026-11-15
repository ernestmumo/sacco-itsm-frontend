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

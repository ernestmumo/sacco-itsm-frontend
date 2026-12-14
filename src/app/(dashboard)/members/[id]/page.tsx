"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { formatTicketCategory } from "@/lib/ticket-routing";
import {
  formatKsh,
  getStellarAccountUrl,
  getStellarTxUrl,
  shortenHash,
  shortenPublicKey,
} from "@/lib/utils";
import { format } from "date-fns";
import Link from "next/link";
import { useState, useEffect, use } from "react";
import { toast } from "react-hot-toast";

interface MemberWalletData {
  depositsBalance: number;
  withdrawableBalance: number;
  shareCapitalBalance: number;
  stellarPublicKey?: string | null;
  stellarAccountActive?: boolean;
}

interface MemberTransaction {
  id: string;
  type: string;
  amount: number;
  status: string;
  timestamp: string;
  stellarTxHash?: string | null;
  mpesaReceiptNumber?: string | null;
  metadata?: unknown;
}

interface MemberTicket {
  id: string;
  category: string | null;
  status: string;
  summary: string;
  createdAt: string;
}

interface MemberDetailData {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string | null;
  memberWallet?: MemberWalletData | null;
  transactions: MemberTransaction[];
  memberTickets: MemberTicket[];
}

interface DeveloperOption {
  id: string;
  name: string;
  email: string;
}

function parseMetadata(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export default function Member360Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: member, error, isLoading, mutate } = useSWR<MemberDetailData>(
    `/api/admin/members/${id}`,
    fetcher
  );
  
  const [selectedTxnIds, setSelectedTxnIds] = useState<Set<string>>(new Set());
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [developers, setDevelopers] = useState<DeveloperOption[]>([]);
  const [escalateNote, setEscalateNote] = useState("");
  const [selectedDeveloperId, setSelectedDeveloperId] = useState("");
  const [isEscalating, setIsEscalating] = useState(false);

  // Stellar Dispute Refund Modal state
  const [refundTargetTx, setRefundTargetTx] = useState<MemberTransaction | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundTicketId, setRefundTicketId] = useState("");
  const [isRefunding, setIsRefunding] = useState(false);

  useEffect(() => {
    fetch("/api/admin/developers")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: unknown) => {
        if (Array.isArray(data)) {
          setDevelopers(data as DeveloperOption[]);
        }
      })
      .catch(console.error);
  }, []);

  const toggleTxnSelection = (txnId: string) => {
    const newSet = new Set(selectedTxnIds);
    if (newSet.has(txnId)) newSet.delete(txnId);
    else newSet.add(txnId);
    setSelectedTxnIds(newSet);
  };

  const openRefundModal = (tx: MemberTransaction) => {
    setRefundTargetTx(tx);
    setRefundReason(
      `Administrative dispute refund for ${tx.type.replace(/_/g, " ")} (${formatKsh(tx.amount)})`
    );
    const firstOpenTicket = member?.memberTickets.find(
      (t) => t.status !== "RESOLVED" && t.status !== "CLOSED"
    );
    setRefundTicketId(firstOpenTicket?.id || "");
  };

  const closeRefundModal = () => {
    if (isRefunding) return;
    setRefundTargetTx(null);
    setRefundReason("");
    setRefundTicketId("");
  };

  const handleConfirmRefund = async () => {
    if (!refundTargetTx) return;
    if (!refundReason.trim()) {
      toast.error("Please provide a reason for this dispute refund.");
      return;
    }

    setIsRefunding(true);
    const toastId = toast.loading("Settling Treasury → Member refund on Stellar...");

    try {
      const res = await fetch(`/api/admin/members/${id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: refundTargetTx.id,
          reason: refundReason.trim(),
          ...(refundTicketId ? { ticketId: refundTicketId } : {}),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        stellarTxHash?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Failed to settle refund");
      }

      const refSuffix =
        typeof data.stellarTxHash === "string" && data.stellarTxHash
          ? ` Ref: ${shortenHash(data.stellarTxHash)}`
          : "";
      toast.success(
        `Refund of ${formatKsh(refundTargetTx.amount)} settled on Stellar!${refSuffix}`,
        { id: toastId, duration: 7000 }
      );
      setRefundTargetTx(null);
      setRefundReason("");
      setRefundTicketId("");
      await mutate();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to settle refund",
        { id: toastId }
      );
    } finally {
      setIsRefunding(false);
    }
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
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Failed to escalate");
      }
      toast.success("Transactions escalated successfully!", { id: toastId });
      setIsEscalateModalOpen(false);
      setSelectedTxnIds(new Set());
      setEscalateNote("");
      setSelectedDeveloperId("");
      await mutate();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to escalate",
        { id: toastId }
      );
    } finally {
      setIsEscalating(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-400 font-mono">Loading Member 360 View...</div>;
  if (error || !member) return <div className="p-8 text-center text-red-400 font-mono">Failed to load member data.</div>;

  const stellarPublicKey = member.memberWallet?.stellarPublicKey || null;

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
      <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-3xl p-6 shadow-lg flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-2xl shadow-sm">
            {member.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">{member.name}</h1>
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-400 mt-1">
              <span>{member.email}</span>
              <span className="w-1 h-1 bg-slate-600 rounded-full" />
              <span>{member.phoneNumber || "No phone"}</span>
            </div>
          </div>
        </div>

        {/* Read-Only Custodial Stellar Account Pill */}
        {stellarPublicKey && (
          <div className="flex flex-wrap items-center gap-2 bg-indigo-950/40 border border-indigo-500/30 rounded-2xl px-4 py-2.5">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                Stellar Settlement Account
              </span>
              <span
                title={stellarPublicKey}
                className="text-xs font-mono text-slate-200 select-all"
              >
                {shortenPublicKey(stellarPublicKey, 8, 6)}
              </span>
            </div>
            <a
              href={getStellarAccountUrl(stellarPublicKey)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Stellar.Expert ↗
            </a>
          </div>
        )}
      </div>

      {/* Wallet Snapshot (3-Column: BOSA, FOSA, Share Capital) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-3xl p-6 shadow-lg">
          <div className="text-slate-400 text-xs font-bold tracking-wider uppercase mb-2">BOSA (Savings Deposits)</div>
          <div className="text-3xl font-bold text-emerald-400">{formatKsh(member.memberWallet?.depositsBalance || 0)}</div>
          <div className="text-xs text-slate-500 mt-2">Locked collateral base (3× loan limit)</div>
        </div>
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-fuchsia-400 rounded-3xl p-6 shadow-lg">
          <div className="text-slate-400 text-xs font-bold tracking-wider uppercase mb-2">FOSA (Withdrawable Liquidity)</div>
          <div className="text-3xl font-bold text-fuchsia-400">{formatKsh(member.memberWallet?.withdrawableBalance || 0)}</div>
          <div className="text-xs text-slate-500 mt-2">Active on-chain spendable KES balance</div>
        </div>
        <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-blue-400 rounded-3xl p-6 shadow-lg">
          <div className="text-slate-400 text-xs font-bold tracking-wider uppercase mb-2">Share Capital (Equity)</div>
          <div className="text-3xl font-bold text-blue-400">{formatKsh(member.memberWallet?.shareCapitalBalance || 0)}</div>
          <div className="text-xs text-slate-500 mt-2">Non-withdrawable dividend ownership</div>
        </div>
      </div>

      {/* Two-Column Layout for Ledger and Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Main Ledger (2/3 width) */}
        <div className="lg:col-span-2 bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-3xl overflow-hidden shadow-lg flex flex-col">
          <div className="p-5 border-b border-slate-700/50 bg-slate-800/80">
            <h2 className="text-lg font-bold text-white tracking-tight">Complete Transaction Ledger</h2>
            <p className="text-xs text-slate-400">Immutable chronological history of all Stellar-verified financial movements.</p>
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
                  <th className="px-4 py-3">Proof / Ref</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {member.transactions.length === 0 ? (
                  <tr><td colSpan={7} className="p-4 text-center text-slate-500 text-sm">No transactions found.</td></tr>
                ) : (
                  member.transactions.map((tx) => {
                    const meta = parseMetadata(tx.metadata);
                    const isRefunded = Boolean(meta.refunded);
                    const isRefund = Boolean(meta.isRefund) || tx.type === "REFUND";
                    const refundInProgress = Boolean(meta.refundInProgress);
                    const legacyReceipt =
                      tx.mpesaReceiptNumber ||
                      (typeof meta.receipt === "string" ? meta.receipt : null);

                    const canRefund =
                      !isRefunded &&
                      !isRefund &&
                      !refundInProgress &&
                      tx.status !== "PENDING" &&
                      tx.type !== "INTERNAL_TRANSFER" &&
                      tx.type !== "REFUND";
                    
                    return (
                      <tr key={tx.id} className={`hover:bg-slate-800/30 transition-colors ${isRefunded ? "opacity-60" : ""}`}>
                        <td className="px-4 py-3">
                          <input 
                            type="checkbox" 
                            checked={selectedTxnIds.has(tx.id)}
                            onChange={() => toggleTxnSelection(tx.id)}
                            className="rounded bg-slate-900 border-slate-700 text-blue-500 focus:ring-blue-500/50 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
                          {format(new Date(tx.timestamp), "MMM d, HH:mm")}
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-semibold text-slate-200">{tx.type}</span>
                          {isRefunded && <div className="text-[9px] text-red-400 uppercase tracking-wider mt-0.5">Refunded</div>}
                          {isRefund && <div className="text-[9px] text-emerald-400 uppercase tracking-wider mt-0.5">Refund Credit</div>}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-white whitespace-nowrap">
                          {formatKsh(tx.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            tx.status === "COMPLETED" ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                            tx.status === "FAILED" ? "bg-red-500/10 border-red-500/20 text-red-400" :
                            "bg-amber-500/10 border-amber-500/20 text-amber-400"
                          }`}>
                            {tx.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {tx.stellarTxHash ? (
                            <a
                              href={getStellarTxUrl(tx.stellarTxHash)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Inspect ${tx.stellarTxHash} on Stellar.Expert`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 hover:bg-indigo-500/25 hover:text-white transition-colors text-[10px] font-mono font-semibold whitespace-nowrap"
                            >
                              ⛓ {shortenHash(tx.stellarTxHash)} ↗
                            </a>
                          ) : (
                            <span className="text-slate-400 truncate block max-w-[120px]">
                              {legacyReceipt || "—"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canRefund ? (
                            <button
                              type="button"
                              onClick={() => openRefundModal(tx)}
                              className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors"
                            >
                              Issue Refund
                            </button>
                          ) : isRefunded ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-400 border border-slate-700">
                              Refunded
                            </span>
                          ) : isRefund ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              Refund
                            </span>
                          ) : (
                            <span className="text-slate-600 text-[10px]">—</span>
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
              member.memberTickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  href={`/incidents/${ticket.id}`}
                  className="bg-slate-900/50 border border-slate-700/50 hover:border-blue-500/40 hover:bg-slate-900/80 rounded-xl p-3 flex flex-col gap-2 transition-all group"
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-[10px] font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20 truncate max-w-[160px]">
                      {formatTicketCategory(ticket.category)}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                      ticket.status === "RESOLVED" || ticket.status === "CLOSED" ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500" :
                      "bg-amber-500/10 border-amber-500/20 text-amber-500"
                    }`}>
                      {ticket.status}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-200 group-hover:text-blue-300 transition-colors leading-snug">
                    {ticket.summary}
                  </div>
                  <div className="text-[10px] text-slate-500 flex items-center justify-between">
                    <span>{format(new Date(ticket.createdAt), "MMM d, yyyy")}</span>
                    <span className="text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">Open →</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

      </div>

      {/* Sticky Action Bar */}
      {selectedTxnIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-800 border border-slate-600 rounded-full px-6 py-3 shadow-2xl flex items-center gap-4 z-40 animate-in slide-in-from-bottom-10">
          <span className="text-white font-semibold text-sm">
            {selectedTxnIds.size} transaction{selectedTxnIds.size > 1 ? "s" : ""} selected
          </span>
          <button
            onClick={() => setIsEscalateModalOpen(true)}
            className="bg-violet-600 hover:bg-violet-500 text-white px-4 py-1.5 rounded-full text-sm font-bold shadow-lg transition-colors"
          >
            Escalate to Developer
          </button>
        </div>
      )}

      {/* Stellar Dispute Refund Modal */}
      {refundTargetTx && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-xl font-bold text-white">Issue Stellar Dispute Refund</h3>
                <p className="text-slate-400 text-xs mt-1">
                  Settle an on-chain Treasury → Member KES refund directly to {member.name}&apos;s FOSA wallet.
                </p>
              </div>
              <button
                type="button"
                onClick={closeRefundModal}
                disabled={isRefunding}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="bg-slate-900/70 border border-slate-700/80 rounded-xl p-4 mb-5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Original Transaction</span>
                <span className="text-slate-200 font-semibold">{refundTargetTx.type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Refund Amount</span>
                <span className="text-amber-300 font-bold text-sm">{formatKsh(refundTargetTx.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Original Status</span>
                <span className="text-slate-300 font-semibold">{refundTargetTx.status}</span>
              </div>
              {refundTargetTx.stellarTxHash && (
                <div className="flex justify-between items-center pt-1 border-t border-slate-800">
                  <span className="text-slate-400">Original Hash</span>
                  <span className="text-indigo-300 font-mono">⛓ {shortenHash(refundTargetTx.stellarTxHash)}</span>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">
                  Audit Reason (Required)
                </label>
                <textarea
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  disabled={isRefunding}
                  rows={3}
                  placeholder="Explain why this transaction is being refunded..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white text-xs focus:outline-none focus:border-amber-500 placeholder-slate-600 disabled:opacity-50"
                />
              </div>

              {member.memberTickets.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-2">
                    Link Support Ticket (Optional)
                  </label>
                  <select
                    value={refundTicketId}
                    onChange={(e) => setRefundTicketId(e.target.value)}
                    disabled={isRefunding}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-xs focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  >
                    <option value="">No linked ticket</option>
                    {member.memberTickets.map((t) => (
                      <option key={t.id} value={t.id}>
                        [{t.status}] {t.summary}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-700/60">
              <button
                type="button"
                onClick={closeRefundModal}
                disabled={isRefunding}
                className="px-4 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRefund}
                disabled={isRefunding || !refundReason.trim()}
                className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white px-5 py-2 rounded-lg text-xs font-bold shadow-lg transition-colors"
              >
                {isRefunding ? "Settling on Stellar..." : `Confirm Refund (${formatKsh(refundTargetTx.amount)})`}
              </button>
            </div>
          </div>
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
                  {developers.map((dev) => (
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

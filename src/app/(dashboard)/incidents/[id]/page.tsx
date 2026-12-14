import { Role } from "@prisma/client";
import Link from "next/link";
import { SlaTimer } from "@/components/SlaTimer";
import { AssignAgentDropdown } from "@/components/AssignAgentDropdown";
import { ActivityInput } from "@/components/ActivityInput";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import { getStellarTxUrl, shortenHash } from "@/lib/utils";
import { TicketNotFound } from "@/components/TicketNotFound";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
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
      return null;
    }
  }
  return null;
}

function extractEscalatedTransactionIds(raw: unknown): string[] {
  const obj = parseJsonObject(raw);
  const list = obj?.escalatedTransactionIds;
  if (!Array.isArray(list)) return [];
  return Array.from(
    new Set(
      list
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function getFailureDiagnostic(raw: unknown): string | null {
  const meta = parseJsonObject(raw);
  if (!meta) return null;
  const txCode =
    typeof meta.txResultCode === "string" && meta.txResultCode.trim()
      ? meta.txResultCode.trim()
      : null;
  const opCodes = Array.isArray(meta.opResultCodes)
    ? meta.opResultCodes.filter(
        (c): c is string => typeof c === "string" && c.trim().length > 0
      )
    : [];

  if (txCode && opCodes.length > 0) {
    return `${txCode} • ${opCodes.join(", ")}`;
  }
  if (opCodes.length > 0) return opCodes.join(", ");
  if (txCode) return txCode;
  if (typeof meta.failureReason === "string" && meta.failureReason.trim()) {
    return meta.failureReason.trim().slice(0, 72);
  }
  return null;
}

export default async function IncidentDetailPage({ params }: PageProps) {
  const tenant = await requireTenantPageSession("ADMIN");
  const { id } = await params;

  // --- PHASE 1: TENANT-SCOPED SERVER FETCH (Safe projections only!) ---
  const ticket = await prisma.ticket.findFirst({
    where: {
      id,
      saccoId: tenant.saccoId,
    },
    include: {
      vendor: true,
      assignee: {
        select: { id: true, name: true, email: true },
      },
      member: {
        select: { id: true, name: true, email: true },
      },
      activities: {
        orderBy: { createdAt: "asc" },
        include: {
          user: {
            select: { id: true, name: true, role: true },
          },
        },
      },
    },
  });

  if (!ticket) {
    return <TicketNotFound />;
  }

  // --- PHASE 4: TENANT-SCOPED DISPATCH ROSTER (Zero password hashes!) ---
  const developers = await prisma.user.findMany({
    where: {
      role: Role.DEVELOPER,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      name: true,
    },
    orderBy: { name: "asc" },
  });

  // Fetch tenant-scoped escalated transactions if they exist
  const uniqueTxnIds = extractEscalatedTransactionIds(ticket.metadata);
  const escalatedTransactions =
    uniqueTxnIds.length > 0
      ? await prisma.transaction.findMany({
          where: {
            id: { in: uniqueTxnIds },
            saccoId: tenant.saccoId,
          },
          orderBy: { timestamp: "desc" },
        })
      : [];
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
              ticket.severity === "CRITICAL" ? "bg-red-500/20 text-red-300 border-red-500/30" :
              ticket.severity === "HIGH" ? "bg-orange-500/20 text-orange-300 border-orange-500/30" :
              ticket.severity === "MEDIUM" ? "bg-amber-500/20 text-amber-300 border-amber-500/30" :
              "bg-blue-500/20 text-blue-300 border-blue-500/30"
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
                        activity.isPublic ? 'border-sky-500 bg-sky-900/20 py-1.5 -ml-1.5 rounded-r' :
                        activity.type === 'ASSIGNMENT' ? 'border-blue-500' :
                        activity.type === 'SYSTEM_ALERT' ? 'border-amber-500' :
                        activity.type === 'ESCALATION' ? 'border-purple-500' :
                        'border-slate-600'
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className={`font-semibold ${
                          activity.isPublic ? 'text-sky-300' :
                          activity.type === 'SYSTEM_ALERT' ? 'text-amber-300' : 
                          activity.type === 'ESCALATION' ? 'text-purple-400' : 
                          'text-slate-200'
                        }`}>
                          {activity.content}
                        </span>
                        <span className={`text-[10px] mt-0.5 ${activity.isPublic ? 'text-sky-500 font-bold' : 'text-slate-400'}`}>
                          {new Date(activity.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {activity.user ? activity.user.name : "System Action"}
                          {activity.isPublic && " (Public Reply to Member)"}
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
                      <th className="px-4 py-3">Proof / Ref</th>
                      <th className="px-4 py-3">Diagnostics / Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {escalatedTransactions.map((tx) => {
                      const diagnostic =
                        tx.status === "FAILED"
                          ? getFailureDiagnostic(tx.metadata)
                          : null;

                      return (
                        <tr key={tx.id} className="hover:bg-slate-800/30 transition-colors">
                          <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                            {new Date(tx.timestamp).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-200">{tx.type}</td>
                          <td className="px-4 py-3 text-right font-bold text-white whitespace-nowrap">
                            KSh {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                          <td className="px-4 py-3">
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
                              <span className="text-slate-400 truncate block max-w-[140px]">
                                {tx.mpesaReceiptNumber || "—"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 max-w-[240px]">
                            <div className="flex flex-col gap-1">
                              {diagnostic && (
                                <span
                                  title={diagnostic}
                                  className="inline-flex items-center w-fit px-2 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-[10px] font-mono font-semibold max-w-full truncate"
                                >
                                  {diagnostic}
                                </span>
                              )}
                              <span className="text-slate-500 font-mono text-[9px] break-all line-clamp-2">
                                {tx.metadata ? (typeof tx.metadata === "string" ? tx.metadata : JSON.stringify(tx.metadata)) : "—"}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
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

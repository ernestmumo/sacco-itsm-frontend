import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import {
  getStellarHorizonTxUrl,
  getStellarTxUrl,
  shortenHash,
} from "@/lib/utils";
import { TicketNotFound } from "@/components/TicketNotFound";
import { SlaTimer } from "@/components/SlaTimer";
import { ActivityInput } from "@/components/ActivityInput";
import BalanceReconcilerCard from "@/components/BalanceReconcilerCard";
import { redirect } from "next/navigation";
import { DeveloperActionButtons } from "./DeveloperActionButtons";
import AutoRefresh from "@/components/AutoRefresh";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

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

function extractHorizonDiagnostics(raw: unknown) {
  const obj = parseJsonObject(raw);
  if (!obj) return null;

  const txResultCode =
    typeof obj.txResultCode === "string" && obj.txResultCode.trim()
      ? obj.txResultCode.trim()
      : null;
  const opResultCodes = Array.isArray(obj.opResultCodes)
    ? obj.opResultCodes.filter(
        (c): c is string => typeof c === "string" && c.trim().length > 0
      )
    : [];
  const resultXdr =
    typeof obj.resultXdr === "string" && obj.resultXdr.trim()
      ? obj.resultXdr.trim()
      : null;
  const failureReason =
    typeof obj.failureReason === "string" && obj.failureReason.trim()
      ? obj.failureReason.trim()
      : null;
  const memo =
    typeof obj.memo === "string" && obj.memo.trim() ? obj.memo.trim() : null;

  if (!txResultCode && opResultCodes.length === 0 && !resultXdr && !failureReason) {
    return null;
  }

  return { txResultCode, opResultCodes, resultXdr, failureReason, memo };
}

export default async function DeveloperIncidentDetailPage({ params }: PageProps) {
  const { id } = await params;

  // 1. Authenticate Developer within their SACCO tenant
  const tenant = await requireTenantPageSession("DEVELOPER");

  // 2. Fetch the Ticket strictly scoped to this SACCO (safe projections only!)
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

  if (!ticket) return <TicketNotFound />;

  // RBAC BOUNDARY CHECK: Ticket must be assigned to THIS developer
  if (ticket.assigneeId !== tenant.userId) {
    redirect("/unauthorized");
  }

  const isResolved = ticket.status === "RESOLVED" || ticket.status === "CLOSED";

  // Fetch tenant-scoped escalated transactions + recent Stellar Horizon XDR logs in parallel
  const uniqueTxnIds = extractEscalatedTransactionIds(ticket.metadata);
  const [escalatedTransactions, horizonWebhookLogs] = await Promise.all([
    uniqueTxnIds.length > 0
      ? prisma.transaction.findMany({
          where: {
            id: { in: uniqueTxnIds },
            saccoId: tenant.saccoId,
            ...(ticket.memberId ? { userId: ticket.memberId } : {}),
          },
          orderBy: { timestamp: "desc" },
        })
      : Promise.resolve([]),
    prisma.webhookLog.findMany({
      where: {
        vendor: { slug: "stellar-horizon" },
        OR: [{ saccoId: tenant.saccoId }, { saccoId: null }],
      },
      orderBy: { timestamp: "desc" },
      take: 5,
    }),
  ]);

  return (
    <div className="flex flex-col w-full font-mono p-6">
      {/* Relaxed 4s auto-refresh keeps chat in sync without re-triggering Horizon balance polls */}
      <AutoRefresh intervalMs={4000} />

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
              ticket.severity === "CRITICAL" ? "bg-red-500/20 text-red-300 border-red-500/30" :
              ticket.severity === "HIGH" ? "bg-orange-500/20 text-orange-300 border-orange-500/30" :
              ticket.severity === "MEDIUM" ? "bg-amber-500/20 text-amber-300 border-amber-500/30" :
              "bg-blue-500/20 text-blue-300 border-blue-500/30"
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

          {/* 1.5 Live On-Chain Balance Reconciler (Dedicated API, zero AutoRefresh polling!) */}
          <BalanceReconcilerCard ticketId={ticket.id} />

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
                          {new Date(activity.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} 
                          {activity.user ? ` - ${activity.user.name}` : " - System Action"}
                          {activity.isPublic && " (Public Reply to Member)"}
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
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
            >
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <span>📋</span> Escalated Transaction Evidence &amp; Horizon XDR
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
                      <th className="px-4 py-3">On-Chain Proof &amp; Memo</th>
                      <th className="px-4 py-3">Horizon XDR Diagnostics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {escalatedTransactions.map((tx) => {
                      const diag = extractHorizonDiagnostics(tx.metadata);
                      return (
                        <tr key={tx.id} className="hover:bg-slate-800/30 transition-colors align-top">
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
                            <div className="flex flex-col gap-1.5">
                              {tx.stellarTxHash ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <a
                                    href={getStellarTxUrl(tx.stellarTxHash)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 hover:bg-indigo-500/25 hover:text-white text-[10px] font-mono font-semibold whitespace-nowrap"
                                  >
                                    ⛓ {shortenHash(tx.stellarTxHash)} ↗
                                  </a>
                                  <a
                                    href={getStellarHorizonTxUrl(tx.stellarTxHash)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-600/60 text-slate-300 hover:text-white text-[10px] font-mono font-semibold whitespace-nowrap"
                                  >
                                    Horizon JSON ↗
                                  </a>
                                </div>
                              ) : (
                                <span className="text-slate-500 text-[10px]">
                                  {tx.mpesaReceiptNumber || "No on-chain hash"}
                                </span>
                              )}
                              {tx.stellarMemo && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  Memo: <strong className="text-slate-200">{tx.stellarMemo}</strong>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-[300px]">
                            {diag ? (
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {diag.txResultCode && (
                                    <span className="px-2 py-0.5 rounded bg-red-500/15 border border-red-500/30 text-red-300 text-[10px] font-bold">
                                      {diag.txResultCode}
                                    </span>
                                  )}
                                  {diag.opResultCodes.map((code, idx) => (
                                    <span
                                      key={`${code}-${idx}`}
                                      className="px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300 text-[10px] font-bold"
                                    >
                                      {code}
                                    </span>
                                  ))}
                                </div>
                                {diag.failureReason && (
                                  <p className="text-[10px] text-slate-300 leading-snug">
                                    {diag.failureReason}
                                  </p>
                                )}
                                {diag.resultXdr && (
                                  <details className="text-[10px]">
                                    <summary className="cursor-pointer text-violet-400 hover:text-violet-300 font-semibold select-none">
                                      View Base64 result_xdr
                                    </summary>
                                    <pre className="mt-1.5 p-2 rounded bg-slate-950 border border-slate-700 text-amber-300 text-[10px] overflow-x-auto select-all whitespace-pre-wrap break-all">
                                      {diag.resultXdr}
                                    </pre>
                                  </details>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500 text-[10px]">
                                {tx.metadata ? "Structured metadata attached" : "—"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. Recent Tenant Stellar Horizon XDR Failure Traces */}
          {horizonWebhookLogs.length > 0 && (
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
            >
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Recent Stellar Horizon Failure Traces ({tenant.saccoName})
                </h4>
                <Link
                  href="/developer/webhook-logs"
                  className="text-[11px] text-violet-400 hover:text-violet-300 hover:underline font-semibold"
                >
                  Open Full Webhook Inspector →
                </Link>
              </div>
              <div className="space-y-2.5">
                {horizonWebhookLogs.map((log) => {
                  const diag = extractHorizonDiagnostics(log.payload);
                  return (
                    <div
                      key={log.id}
                      className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-red-500/15 border border-red-500/30 text-red-300 text-[10px] font-bold">
                            {log.statusCode || "ERR"} • {log.eventType}
                          </span>
                          {diag?.opResultCodes.map((op, idx) => (
                            <span
                              key={`${op}-${idx}`}
                              className="px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300 text-[10px] font-bold"
                            >
                              {op}
                            </span>
                          ))}
                          {diag?.memo && (
                            <span className="text-[10px] text-indigo-300">
                              Memo: {diag.memo}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-300 text-[11px]">{log.errorMessage}</p>
                      {diag?.resultXdr && (
                        <details className="text-[10px]">
                          <summary className="cursor-pointer text-violet-400 hover:text-violet-300 font-semibold select-none">
                            Inspect result_xdr
                          </summary>
                          <pre className="mt-1.5 p-2 rounded bg-slate-950 border border-slate-700 text-amber-300 overflow-x-auto select-all whitespace-pre-wrap break-all">
                            {diag.resultXdr}
                          </pre>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      </div>
  );
}

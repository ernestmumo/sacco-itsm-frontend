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

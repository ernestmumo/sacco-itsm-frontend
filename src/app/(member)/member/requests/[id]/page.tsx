import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import { formatTicketCategory } from "@/lib/ticket-routing";
import { getStellarTxUrl, shortenHash } from "@/lib/utils";
import { redirect } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import { MemberActivityInput } from "@/components/MemberActivityInput";
import AutoRefresh from "@/components/AutoRefresh";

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
    return `${txCode} • ${opCodes[0]}`;
  }
  if (opCodes.length > 0) return opCodes[0];
  if (txCode) return txCode;
  if (typeof meta.failureReason === "string" && meta.failureReason.trim()) {
    return meta.failureReason.trim().slice(0, 60);
  }
  return null;
}

export default async function MemberRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tenant = await requireTenantPageSession("MEMBER");

  const ticket = await prisma.ticket.findFirst({
    where: {
      id,
      memberId: tenant.userId,
      saccoId: tenant.saccoId,
    },
    include: {
      activities: {
        where: { isPublic: true },
        orderBy: { createdAt: "asc" },
        include: {
          user: {
            select: { id: true, name: true, role: true },
          },
        },
      },
      assignee: {
        select: { id: true, name: true },
      },
    },
  });

  if (!ticket) {
    redirect("/member/requests");
  }

  const isResolved = ticket.status === "RESOLVED" || ticket.status === "CLOSED";

  // Fetch tenant- and member-scoped linked transactions if they exist
  const uniqueTxnIds = extractEscalatedTransactionIds(ticket.metadata);
  const linkedTransactions =
    uniqueTxnIds.length > 0
      ? await prisma.transaction.findMany({
          where: {
            id: { in: uniqueTxnIds },
            userId: tenant.userId,
            saccoId: tenant.saccoId,
          },
          orderBy: { timestamp: "desc" },
        })
      : [];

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
                <p className="text-sm text-slate-200 mt-1">{formatTicketCategory(ticket.category)}</p>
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
                {linkedTransactions.map((tx) => {
                  const statusStyles =
                    tx.status === "COMPLETED"
                      ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                      : tx.status === "FAILED"
                        ? "text-rose-400 bg-rose-500/10 border-rose-500/20"
                        : "text-slate-300 bg-slate-500/10 border-slate-500/20";
                  const diagnostic =
                    tx.status === "FAILED"
                      ? getFailureDiagnostic(tx.metadata)
                      : null;

                  return (
                    <div
                      key={tx.id}
                      className="bg-slate-900/60 border border-slate-700 rounded-xl p-3 flex flex-col gap-1.5"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs font-semibold text-slate-300">
                          {tx.type.replace(/_/g, " ")}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusStyles}`}
                        >
                          {tx.status}
                        </span>
                      </div>
                      <span className="text-sm font-bold text-white">
                        KSh{" "}
                        {tx.amount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      {tx.stellarTxHash && (
                        <a
                          href={getStellarTxUrl(tx.stellarTxHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Inspect ${tx.stellarTxHash} on Stellar.Expert`}
                          className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 hover:bg-indigo-500/25 hover:text-white transition-colors text-[10px] font-mono font-semibold"
                        >
                          <span>⛓ {shortenHash(tx.stellarTxHash)} ↗</span>
                        </a>
                      )}
                      {diagnostic && (
                        <span
                          title={diagnostic}
                          className="inline-flex items-center w-fit px-2 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-[10px] font-mono font-semibold max-w-full truncate"
                        >
                          {diagnostic}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-slate-500">
                        ID: {tx.id.split("-")[0].toUpperCase()}
                      </span>
                    </div>
                  );
                })}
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
                  const isMe = activity.userId === tenant.userId;
                  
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

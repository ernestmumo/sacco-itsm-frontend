"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { formatTicketCategory } from "@/lib/ticket-routing";
import { TriageFilters } from "@/components/TriageFilters";
import { Suspense } from "react";

interface AdminIncidentTicket {
  id: string;
  summary: string;
  severity: string;
  status: string;
  source: string;
  category: string | null;
  assigneeId: string | null;
  slaBreachAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  assignee?: { id: string; name: string } | null;
  member?: { id: string; name: string } | null;
  vendor?: { id: string; name: string; category: string } | null;
}

function IncidentsContent() {
  const searchParams = useSearchParams();
  const filter = searchParams.get('filter') || 'all';
  const query = (searchParams.get('query') || '').toLowerCase();
  const currentPage = parseInt(searchParams.get('page') || '1', 10);
  const page = isNaN(currentPage) || currentPage < 1 ? 1 : currentPage;
  const PAGE_SIZE = 5;

  // SWR Magic: Fetch data and automatically poll every 10 seconds!
  const { data: tickets = [], error, isLoading } = useSWR<AdminIncidentTicket[]>(
    '/api/admin/incidents',
    fetcher,
    { refreshInterval: 10000 }
  );

  if (isLoading) {
    return <div className="p-8 text-center text-slate-400">Loading live incident telemetry...</div>;
  }
  if (error) {
    return <div className="p-8 text-center text-red-500">Failed to load incident feed.</div>;
  }

  const ticketList = Array.isArray(tickets) ? tickets : [];

  // --- MTTR CALCULATION ---
  const resolvedTickets = ticketList.filter((t) => t.resolvedAt !== null);
  let mttrDisplay = "N/A";

  if (resolvedTickets.length > 0) {
    const totalMs = resolvedTickets.reduce((sum: number, t) => {
      if (!t.resolvedAt) return sum;
      return sum + Math.max(0, new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime());
    }, 0);
    const avgMinutes = Math.round((totalMs / resolvedTickets.length) / 60000);
    mttrDisplay = avgMinutes < 60
      ? `${avgMinutes}m`
      : `${Math.floor(avgMinutes / 60)}h ${avgMinutes % 60}m`;
  }

  const now = new Date();
  
  // -- CORRECTED ACTIVE COUNTS --
  const activeTickets = ticketList.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED");
  const activeCriticalCount = activeTickets.filter((t) => t.severity === "CRITICAL").length;
  const activeUnassignedCount = activeTickets.filter((t) => !t.assigneeId).length;
  const activeAllCount = activeTickets.length;

  const isActiveBreached = (t: AdminIncidentTicket) =>
    t.status !== "RESOLVED" &&
    t.status !== "CLOSED" &&
    Boolean(t.slaBreachAt) &&
    new Date(t.slaBreachAt as string) < now;

  const breachedCount = activeTickets.filter(isActiveBreached).length;

  let displayTickets = ticketList;

  if (filter === "breached") {
    displayTickets = displayTickets.filter(isActiveBreached);
  }

  if (query) {
    displayTickets = displayTickets.filter((t) => 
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
            <TriageFilters activeCount={ticketList.length} breachedCount={breachedCount} />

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
                    paginatedTickets.map((ticket) => {
                      let badgeColor = "bg-slate-500/10 border-slate-500/20 text-slate-400";
                      let dotColor = "bg-slate-500";
                      let pulse = "";

                      if (ticket.severity === "CRITICAL") {
                        badgeColor = "bg-red-500/10 border-red-500/20 text-red-400";
                        dotColor = "bg-red-500";
                        pulse = "animate-pulse";
                      } else if (ticket.severity === "HIGH") {
                        badgeColor = "bg-orange-500/10 border-orange-500/30 text-orange-400";
                        dotColor = "bg-orange-500";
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
                                    {formatTicketCategory(ticket.category)}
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

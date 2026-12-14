"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import VendorSearchInput from "@/components/VendorSearchInput";
import NewTicketButton from "@/components/NewTicketButton";
import { Suspense } from "react";

interface VendorTicketItem {
  id: string;
  summary: string;
  severity: string;
  status: string;
  assigneeId: string | null;
  slaBreachAt: string | null;
}

interface EnrichedVendorTicket extends VendorTicketItem {
  vendorName: string;
  vendorSlug: string;
}

interface VendorTelemetryPing {
  latencyMs: number;
}

interface VendorRecord {
  id: string;
  name: string;
  slug: string;
  category: string;
  status: string;
  slaContract?: { uptimeTarget: number } | null;
  telemetryLogs: VendorTelemetryPing[];
  tickets: VendorTicketItem[];
}

interface CategoryCountItem {
  category: string;
  _count: number;
}

interface VendorsApiResponse {
  vendors: VendorRecord[];
  categoryCounts: CategoryCountItem[];
}

function getSeverityBadgeClass(severity: string): string {
  switch (severity) {
    case "CRITICAL":
      return "bg-red-500/20 text-red-400";
    case "HIGH":
      return "bg-orange-500/20 text-orange-400";
    case "MEDIUM":
      return "bg-amber-500/20 text-amber-400";
    case "LOW":
      return "bg-blue-500/20 text-blue-400";
    default:
      return "bg-slate-500/20 text-slate-300";
  }
}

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
  const { data, error, isLoading } = useSWR<VendorsApiResponse>(apiUrl, fetcher, { 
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
    const match = categoryCounts.find((c) => c.category === catName);
    return match ? match._count : 0;
  };

  const allTickets: EnrichedVendorTicket[] = vendors.flatMap((v) =>
    v.tickets.map((ticket) => ({ ...ticket, vendorName: v.name, vendorSlug: v.slug }))
  );

  const pendingTickets = allTickets.filter((t) => t.status === "OPEN" && !t.assigneeId);
  const inProgressTickets = allTickets.filter((t) => t.status === "IN_PROGRESS" || (t.status === "OPEN" && Boolean(t.assigneeId)));
  const resolvedTickets = allTickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED");

  const now = new Date();
  const breachedTickets = allTickets.filter((t) => 
    t.slaBreachAt && new Date(t.slaBreachAt) < now && t.status !== "RESOLVED" && t.status !== "CLOSED"
  );

  const activeVendors = vendors.filter(
    (v) => v.status === "DEGRADED" || v.status === "OPERATIONAL" || v.status === "OUTAGE"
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
              href="/vendor-slas?category=Blockchain%20Settlement%20Rail"
              className={`font-semibold text-xs px-3.5 py-2 rounded-xl transition-all ${category === "Blockchain Settlement Rail"
                ? "bg-blue-600 text-white"
                : "bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/40"
                }`}
            >
              Blockchain Settlement Rail ({getCategoryCount("Blockchain Settlement Rail")})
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
              vendors={vendors.map((v) => ({ id: v.id, name: v.name }))}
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
              pendingTickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  href={`/incidents/${ticket.id}`}
                  className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-slate-500/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-blue-400 font-semibold text-xs">
                      #{ticket.vendorSlug}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getSeverityBadgeClass(ticket.severity)}`}>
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
                </Link>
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
              activeVendors.map((vendor) => {
                const latestPing = vendor.telemetryLogs[0];
                const statusBadgeClass =
                  vendor.status === "OUTAGE"
                    ? "bg-red-500/20 text-red-300"
                    : vendor.status === "DEGRADED"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300";
                return (
                  <div
                    key={vendor.id}
                    className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-amber-400/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-blue-400 font-semibold text-xs">
                        #{vendor.slug}
                      </span>
                      <span className={`${statusBadgeClass} px-2 py-0.5 rounded text-[10px] font-semibold`}>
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
              inProgressTickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  href={`/incidents/${ticket.id}`}
                  className="bg-indigo-500/10 backdrop-blur-md border border-indigo-500/40 hover:border-indigo-400 rounded-2xl p-4 shadow-lg shadow-indigo-500/10 transition-all flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-indigo-400 font-bold text-xs">#{ticket.vendorSlug}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getSeverityBadgeClass(ticket.severity)}`}>
                      {ticket.severity}
                    </span>
                  </div>
                  <div className="text-white font-semibold text-xs leading-snug">{ticket.summary}</div>
                  <div className="text-slate-400 text-[11px] border-t border-slate-700/30 pt-2 mt-0.5">
                    Vendor: <strong className="text-slate-300 font-medium">{ticket.vendorName}</strong>
                  </div>
                </Link>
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
              breachedTickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  href={`/incidents/${ticket.id}`}
                  className="bg-red-500/10 backdrop-blur-md border border-red-500/40 hover:border-red-400 rounded-2xl p-4 shadow-lg shadow-red-500/10 transition-all flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-red-400 font-bold text-xs">#{ticket.vendorSlug}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getSeverityBadgeClass(ticket.severity)}`}>
                      {ticket.severity}
                    </span>
                  </div>
                  <div className="text-white font-semibold text-xs leading-snug">{ticket.summary}</div>
                  <div className="text-slate-400 text-[11px] border-t border-slate-700/30 pt-2 mt-0.5">
                    Vendor: <strong className="text-slate-300 font-medium">{ticket.vendorName}</strong>
                  </div>
                </Link>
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
              resolvedTickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  href={`/incidents/${ticket.id}`}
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
                </Link>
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

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import VendorSearchInput from "@/components/VendorSearchInput";
import NewTicketButton from "@/components/NewTicketButton";
import AutoRefresh from "@/components/AutoRefresh";


export default async function VendorSLAsPage({
  searchParams,
}: {
  searchParams: Promise<{ query?: string; category?: string }>;
}) {
  const { query, category } = await searchParams;

  // Build dynamic Prisma database filter
  const whereClause: any = {};

  if (category) {
    whereClause.category = category;
  }

  if (query) {
    whereClause.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { category: { contains: query, mode: "insensitive" } },
    ];
  }
  const vendors = await prisma.vendor.findMany({
    where: whereClause,
    include: {
      slaContract: true,
      telemetryLogs: {
        orderBy: { timestamp: "desc" },
        take: 1,
      },
      webhookLogs: {
        //        where: { resolved: false },
        orderBy: { timestamp: "desc" },
      },
      // ADD THIS NEW BLOCK:
      tickets: {
        where: { status: "OPEN" }, // Only fetch open tickets
        orderBy: { createdAt: "desc" } // Newest first
      }
    },
  });
  // 3. Query category counts for the filter pills
  const categoryCounts = await prisma.vendor.groupBy({
    by: ["category"],
    _count: true,
  });

  // 4. Helper function to safely read category totals
  const getCategoryCount = (catName: string) => {
    const match = categoryCounts.find((c) => c.category === catName);
    return match ? match._count : 0;
  };
  // ADD THIS RIGHT HERE
  const pendingTickets = vendors.flatMap((v) =>
    v.tickets.map(ticket => ({ ...ticket, vendorName: v.name, vendorSlug: v.slug }))
  );
  const resolvedLogs = vendors.flatMap((v) =>
    v.webhookLogs.filter((log) => log.resolved === true)
  );
  const activeVendors = vendors.filter(
    (v) => v.status === "DEGRADED" || v.status === "OPERATIONAL"
  );
  return (
    <div
      className="border rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between bg-slate-800/50 backdrop-blur-md border-slate-700/40"
      style={{
        boxShadow:
          "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
      }}
    >
      {/* ADD THE INVISIBLE AUTO REFRESH COMPONENT HERE */}
      <AutoRefresh intervalMs={5000} />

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
              href="/vendor-slas?category=Mobile Money Gateway"
              className={`font-semibold text-xs px-3.5 py-2 rounded-xl transition-all ${category === "Mobile Money Gateway"
                ? "bg-blue-600 text-white"
                : "bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/40"
                }`}
            >
              Mobile Money Gateway ({getCategoryCount("Mobile Money Gateway")})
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
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M9 5l7 7-7 7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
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
              {/* Changed from vendors.length to pendingTickets.length */}
              <span className="text-[11px] bg-slate-800 text-slate-400 font-medium px-2 py-0.5 rounded-full border border-slate-700/40">
                {pendingTickets.length}
              </span>
            </div>

            {/* Render Tickets instead of Vendors */}
            {pendingTickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center border border-dashed border-slate-700/50 rounded-xl">
                No pending tickets.
              </div>
            ) : (
              pendingTickets.map((ticket) => (
                <div key={ticket.id} className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-slate-500/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-blue-400 font-semibold text-xs">
                      #{ticket.vendorSlug}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ticket.severity === "CRITICAL" ? "bg-red-500/20 text-red-400" :
                      ticket.severity === "MEDIUM" ? "bg-amber-500/20 text-amber-400" :
                        "bg-slate-500/20 text-slate-300"
                      }`}>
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
                </div>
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
                return (
                  <div
                    key={vendor.id}
                    className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-amber-400/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-blue-400 font-semibold text-xs">
                        #{vendor.slug}
                      </span>
                      <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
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
                        <svg
                          className="w-3 h-3 text-amber-400"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                          />
                        </svg>
                        {latestPing ? `${latestPing.latencyMs}ms` : "N/A"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Column 3: Breached / Escalated */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-red-500/20 shadow-[0_8px_30px_rgba(239,68,68,0.1)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                <span className="text-xs font-semibold uppercase tracking-wider text-red-400">
                  Breached / Escalated
                </span>
              </div>
              <span className="text-[11px] bg-red-500/20 text-red-300 font-medium px-2 py-0.5 rounded-full border border-red-500/40">
                1
              </span>
            </div>

            {/* Critical Breached Card */}
            {vendors.flatMap(v => v.webhookLogs).map((error) => (
              <div key={error.id} className="bg-red-500/10 backdrop-blur-md border border-red-500/40 hover:border-red-400 rounded-2xl p-4 shadow-lg shadow-red-500/10 transition-all flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-red-400 font-bold text-xs">{error.eventType}</span>
                  <span className="bg-red-500/20 text-red-300 px-2 py-0.5 rounded text-[10px] font-bold">CRITICAL</span>
                </div>
                <div className="text-white font-semibold text-xs leading-snug">{error.errorMessage}</div>
                <div className="text-slate-400 text-[11px] border-t border-slate-700/30 pt-2 mt-0.5">
                  Target: <strong className="text-slate-300 font-medium">{error.targetEndpoint}</strong>
                </div>
              </div>
            ))}
          </div>

          {/* Column 4: Resolved Today */}
          <div className="flex flex-col gap-3 bg-slate-900/40 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.15)] rounded-2xl p-3.5 max-h-[65vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Resolved Today
                </span>
              </div>
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 font-medium px-2 py-0.5 rounded-full border border-emerald-500/30">
                {resolvedLogs.length}
              </span>
            </div>

            {resolvedLogs.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center">
                No webhooks resolved today.
              </div>
            ) : (
              resolvedLogs.map((log) => (
                <div
                  key={log.id}
                  className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-emerald-500/40 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5 opacity-90 hover:opacity-100"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-semibold text-xs">
                      #{log.eventType}
                    </span>
                    <span className="bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                      RESOLVED
                    </span>
                  </div>
                  <div className="text-white font-medium text-xs leading-snug">
                    {log.targetEndpoint}
                  </div>
                  <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                    <span>
                      Status: <strong className="text-emerald-400 font-normal">Operational</strong>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom System Diagnostic Telemetry Strip */}
      <div className="relative z-10 pt-6 mt-6 border-t border-slate-700/40 flex flex-wrap items-center justify-between text-[11px] font-medium text-slate-400 uppercase tracking-wider gap-3">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            LATENCY: {vendors[0]?.telemetryLogs[0]?.latencyMs ?? 0}MS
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
            <svg
              className="w-3 h-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M9 5l7 7-7 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
}

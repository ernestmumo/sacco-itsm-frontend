export const dynamic = "force-dynamic";

import { Prisma, TicketSeverity, TicketStatus } from "@prisma/client";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import { ArchiveFilters } from "@/components/ArchiveFilters";

export default async function IncidentArchivePage({ 
  searchParams 
}: { 
  searchParams: Promise<{ [key: string]: string | string[] | undefined }> 
}) {
  const tenant = await requireTenantPageSession("ADMIN");
  const params = await searchParams;

  // --- CHUNK 2: THE CORE SEARCH ENGINE ---
  // 1. Extract the values from the URL
  const query = typeof params.query === "string" ? params.query : undefined;
  const vendorId = typeof params.vendorId === "string" ? params.vendorId : undefined;
  const severity = typeof params.severity === "string" ? params.severity : undefined;
  const status = typeof params.status === "string" ? params.status : undefined;
  const isOverride = typeof params.overrideStatus === "string" && params.overrideStatus === "true";
  const page = typeof params.page === "string" ? Math.max(1, parseInt(params.page, 10) || 1) : 1;
  const pageSize = 10;

  // Helper to build pagination links while preserving filters
  const getPageUrl = (newPage: number) => {
    const newParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) newParams.set(key, value.toString());
    });
    newParams.set("page", newPage.toString());
    return `?${newParams.toString()}`;
  };

  // 2. Build the dynamic SQL 'WHERE' clause scoped strictly to this SACCO
  let statusFilter: Prisma.EnumTicketStatusFilter | TicketStatus | undefined = {
    in: [TicketStatus.RESOLVED, TicketStatus.CLOSED],
  };

  if (isOverride) {
    statusFilter = undefined; // GLOBAL OVERRIDE: Show ALL statuses (Open & Closed)
  } else {
    if (status === TicketStatus.RESOLVED) statusFilter = TicketStatus.RESOLVED;
    if (status === TicketStatus.CLOSED) statusFilter = TicketStatus.CLOSED;
  }

  const whereClause: Prisma.TicketWhereInput = {
    saccoId: tenant.saccoId,
  };
  if (statusFilter) {
    whereClause.status = statusFilter;
  }

  if (vendorId && vendorId !== "all") whereClause.vendorId = vendorId;

  const validSeverities = Object.values(TicketSeverity) as string[];
  if (severity && severity !== "all" && validSeverities.includes(severity)) {
    whereClause.severity = severity as TicketSeverity;
  }

  if (query) {
    whereClause.OR = [
      { id: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
      { description: { contains: query, mode: "insensitive" } },
    ];
  }

  // 3. Execute the heavy lifting on the database
  const tickets = await prisma.ticket.findMany({
    where: whereClause,
    include: { vendor: true },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const totalCount = await prisma.ticket.count({ where: whereClause });
  const totalPages = Math.ceil(totalCount / pageSize);
  // ---------------------------------------

  // Fetch vendors so we can dynamically populate the dropdown
  const vendors = await prisma.vendor.findMany();
  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header / Breadcrumb Bar */}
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
            <span className="text-slate-200 font-semibold">Master Archive</span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Master Incidents Directory
          </h2>
          <p className="text-xs text-slate-400">
            Searchable historical ticket database for root-cause lookup and
            compliance auditing
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 bg-slate-900/60 border border-slate-700/50 px-3 py-1.5 rounded-xl">
            TOTAL HISTORICAL RECORDS:{" "}
            <strong className="text-white">{totalCount.toLocaleString()}</strong>
          </span>
        </div>
      </div>

      {/* Main Content Canvas (Floating Frosted Glass Container) */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* SPECIAL CASE WARNING BANNER */}
          {isOverride && (
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 flex items-start gap-3 animate-pulse shadow-[0_0_15px_rgba(59,130,246,0.1)]">
              <svg className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <h4 className="text-blue-400 font-bold text-sm">GLOBAL OVERRIDE ACTIVATED</h4>
                <p className="text-slate-300 text-xs mt-1 leading-relaxed">
                  You are viewing a direct drill-down from the Analytics Heatmap. The standard <strong>Closed-Only</strong> archive rule has been temporarily suspended. You are currently viewing <strong>both OPEN and CLOSED</strong> historical tickets to investigate the traffic spike.
                </p>
              </div>
            </div>
          )}

          {/* 1. Heavy Filter Control Matrix (Chunk 1) */}
          <ArchiveFilters vendors={vendors} />

          {/* 2. Historical Incidents Data Table */}
          <section className="bg-slate-900/50 border border-slate-700/40 rounded-2xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <div className="min-w-[1080px]">
                {/* Table Header */}
                <div className="grid grid-cols-12 gap-4 px-5 py-3.5 bg-slate-900/80 border-b border-slate-700/60 text-[11px] font-semibold text-slate-400 uppercase tracking-wider select-none">
                  <div className="col-span-2">TICKET ID</div>
                  <div className="col-span-4">
                    ISSUE SUMMARY &amp; ROOT CAUSE
                  </div>
                  <div className="col-span-2">VENDOR / SERVICE</div>
                  <div className="col-span-2">RESOLUTION METRIC</div>
                  <div className="col-span-1">LOG DATE</div>
                  <div className="col-span-1 text-right">ACTION</div>
                </div>

                {tickets.length === 0 ? (
                  <div className="px-5 py-8 text-center text-slate-400 text-xs">
                    No historical incidents match this exact filter criteria.
                  </div>
                ) : (
                  tickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center text-xs hover:bg-slate-700/20 transition-colors"
                    >
                      <div className="col-span-2 flex flex-col">
                        <span className="text-white font-bold">
                          #INC-{ticket.id.substring(0, 4)}
                        </span>
                        <span
                          className={`text-[10px] font-semibold border px-1.5 py-0.5 rounded w-max mt-1 ${
                            ticket.severity === "CRITICAL"
                              ? "text-red-400 bg-red-500/10 border-red-500/20"
                              : ticket.severity === "HIGH"
                                ? "text-orange-400 bg-orange-500/10 border-orange-500/20"
                                : ticket.severity === "MEDIUM"
                                  ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
                                  : "text-blue-400 bg-blue-500/10 border-blue-500/20"
                          }`}
                        >
                          {ticket.severity}
                        </span>
                      </div>
                      <div className="col-span-4 flex flex-col pr-4">
                        <span className="text-slate-200 font-medium leading-snug">
                          {ticket.summary}
                        </span>
                        <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                          {ticket.description || "No root cause documentation provided."}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span
                          className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block truncate max-w-full"
                          title={ticket.vendor?.name ?? (ticket.source === "MEMBER_APP" ? "Member Request" : "System")}
                        >
                          {ticket.vendor?.name ?? (ticket.source === "MEMBER_APP" ? "Member Request" : "System")}
                        </span>
                      </div>
                      <div className="col-span-2 flex flex-col">
                        <span className={`font-semibold flex items-center gap-1 ${
                          ticket.status === "RESOLVED" ? "text-emerald-400" : "text-slate-400"
                        }`}>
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
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                          {ticket.status}
                        </span>
                      </div>
                      <div className="col-span-1 text-slate-400 whitespace-nowrap">
                        {new Date(ticket.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric"
                        })}
                      </div>
                      <div className="col-span-1 text-right">
                        <Link
                          href={`/incidents/${ticket.id}`}
                          className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Pagination Controls Footer */}
            <div className="bg-slate-900/80 border-t border-slate-700/60 px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div className="text-slate-400 flex items-center gap-2">
                <span>
                  Showing <strong className="text-white">{tickets.length > 0 ? (page - 1) * pageSize + 1 : 0} - {Math.min(page * pageSize, totalCount)}</strong> of{" "}
                  <strong className="text-white">{totalCount.toLocaleString()}</strong> records
                </span>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Link
                    href={getPageUrl(page - 1)}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      page > 1
                        ? "bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border-slate-700/60"
                        : "bg-slate-800 text-slate-500 border-slate-700/50 cursor-not-allowed opacity-50 pointer-events-none"
                    }`}
                  >
                    Previous
                  </Link>
                  <span className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold shadow-sm">
                    {page}
                  </span>
                  <span className="text-slate-500 px-1">of {totalPages}</span>
                  <Link
                    href={getPageUrl(page + 1)}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      page < totalPages
                        ? "bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border-slate-700/60"
                        : "bg-slate-800 text-slate-500 border-slate-700/50 cursor-not-allowed opacity-50 pointer-events-none"
                    }`}
                  >
                    Next
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

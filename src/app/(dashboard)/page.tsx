export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import { SlaTimer } from "@/components/SlaTimer";
import { UptimeDropdown } from "@/components/UptimeDropdown";
import AutoRefresh from "@/components/AutoRefresh";
import os from "os";

async function loadDashboardData(saccoId: string, days: number) {
  const t0 = performance.now();
  const now = new Date();
  const thresholdDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  // 1. Fetch all unresolved tickets for this SACCO
  const activeTickets = await prisma.ticket.findMany({
    where: {
      saccoId,
      status: { notIn: ["RESOLVED", "CLOSED"] },
    },
    include: { vendor: true },
    orderBy: { createdAt: "desc" },
  });

  // 2. Fetch Vendors for dynamic uplink status
  const vendors = await prisma.vendor.findMany({
    include: {
      slaContract: true,
      telemetryLogs: {
        where: { timestamp: { gte: thresholdDate } },
        orderBy: { timestamp: "desc" },
      },
    },
  });

  // 3. Fetch all tenant tickets for SLA compliance
  const allTickets = await prisma.ticket.findMany({
    where: { saccoId },
    select: { slaBreachAt: true, resolvedAt: true },
  });

  const t1 = performance.now();
  const dbLatency = (t1 - t0).toFixed(0);

  return { activeTickets, vendors, allTickets, now, dbLatency };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ window?: string }> }) {
  const tenant = await requireTenantPageSession("ADMIN");

  const resolvedSearchParams = await searchParams;
  const windowParam = resolvedSearchParams.window || "30d";
  let days = 30;
  if (windowParam === "24h") days = 1;
  else if (windowParam === "14d") days = 14;

  const { activeTickets, vendors, allTickets, now, dbLatency } =
    await loadDashboardData(tenant.saccoId, days);

  // Sort so CRITICAL -> HIGH -> MEDIUM -> LOW appear at the top, and take top 5
  const severityWeights: Record<string, number> = {
    CRITICAL: 4,
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  };
  const triageTickets = [...activeTickets]
    .sort((a, b) => (severityWeights[b.severity] || 0) - (severityWeights[a.severity] || 0))
    .slice(0, 5);

  const processedVendors = vendors.map((v) => {
    const totalPings = v.telemetryLogs.length;
    const successfulPings = v.telemetryLogs.filter((log) => !log.isDegraded).length;
    const trueUptime =
      totalPings > 0 ? ((successfulPings / totalPings) * 100).toFixed(2) : "100.00";
    return {
      ...v,
      trueUptime,
      latestPing: v.telemetryLogs[0],
    };
  });

  const resolveVendorStatus = (
    vendor: (typeof processedVendors)[number] | undefined
  ): string => {
    if (!vendor) return "UNKNOWN";
    return vendor.status || "UNKNOWN";
  };

  const stellarHorizon = processedVendors.find((v) => v.slug === "stellar-horizon");
  const cbs = processedVendors.find((v) => v.slug === "fintech-cbs");
  const ussd = processedVendors.find((v) => v.slug === "ussd-gateway");

  const stellarLatency = stellarHorizon?.latestPing?.latencyMs ?? "N/A";
  const stellarStatus = resolveVendorStatus(stellarHorizon);
  const stellarUptime = stellarHorizon?.trueUptime || "100.00";

  const cbsLatency = cbs?.latestPing?.latencyMs ?? "N/A";
  const cbsStatus = resolveVendorStatus(cbs);
  const cbsUptime = cbs?.trueUptime || "100.00";

  const ussdLatency = ussd?.latestPing?.latencyMs ?? "N/A";
  const ussdStatus = resolveVendorStatus(ussd);
  const ussdUptime = ussd?.trueUptime || "100.00";

  const activeCount = activeTickets.length;
  const criticalCount = activeTickets.filter((t) => t.severity === "CRITICAL").length;

  const breachedCount = allTickets.filter((t) => {
    if (!t.slaBreachAt) return false;
    const breachTime = new Date(t.slaBreachAt).getTime();
    if (t.resolvedAt) {
      return new Date(t.resolvedAt).getTime() > breachTime;
    }
    return now.getTime() > breachTime;
  }).length;
  const slaCompliance =
    allTickets.length > 0
      ? (((allTickets.length - breachedCount) / allTickets.length) * 100).toFixed(1)
      : "100.0";

  const allUplinksOperational =
    processedVendors.length > 0 &&
    processedVendors.every((v) => v.status === "OPERATIONAL");
  const hasOutage = processedVendors.some((v) => v.status === "OUTAGE");

  const hostname = os.hostname();

  return (
    <div className="w-full flex flex-col justify-between h-full font-mono">
      <AutoRefresh intervalMs={10000} />
      <div className="relative z-10 w-full">
        <div className="flex items-center justify-end gap-3 mb-4">
          <UptimeDropdown />
          <Link
            href="/profile"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
          >
            <span>My Profile</span>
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

        {/* Top Row: KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-5 mb-6">
          {/* Card 1: STELLAR HORIZON */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
              <span>STELLAR HORIZON</span>
              <svg
                className="w-4 h-4 text-emerald-400/80"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className={`${stellarStatus === "OPERATIONAL" ? "text-emerald-300" : "text-red-400"} font-bold text-lg tracking-tight mt-2`}>
              {stellarStatus}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${stellarStatus === "OPERATIONAL" ? "bg-emerald-500" : "bg-red-500 animate-pulse flex-shrink-0"}`} />
              <span className="truncate">● {stellarLatency}ms Latency • {stellarUptime}% Uptime</span>
            </div>
          </div>

          {/* Card 2: CORE BANKING (CBS) */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
              <span className="truncate">CORE BANKING (CBS)</span>
              <svg
                className="w-4 h-4 text-emerald-400/80 flex-shrink-0 ml-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className={`${cbsStatus === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-400'} font-bold text-lg tracking-tight mt-2`}>
              {cbsStatus}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${cbsStatus === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500 animate-pulse flex-shrink-0'}`} />
              <span className="truncate">● {cbsLatency}ms Latency • {cbsUptime}% Uptime</span>
            </div>
          </div>

          {/* Card 3: USSD GATEWAY */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-emerald-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-[10px] tracking-wider uppercase font-medium">
              <span className="truncate">USSD GATEWAY</span>
              <svg
                className="w-4 h-4 text-emerald-400/80 flex-shrink-0 ml-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className={`${ussdStatus === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-400'} font-bold text-lg tracking-tight mt-2`}>
              {ussdStatus}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] mt-1 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${ussdStatus === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500 animate-pulse flex-shrink-0'}`} />
              <span className="truncate">● {ussdLatency}ms Latency • {ussdUptime}% Uptime</span>
            </div>
          </div>

          {/* Card 3: ACTIVE TICKETS */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-amber-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
              <span>ACTIVE TICKETS</span>
              <svg
                className="w-4 h-4 text-amber-400/80"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="text-amber-300 font-bold text-lg tracking-tight mt-2">
              {activeCount} UNRESOLVED
            </div>
            <div className="flex items-center gap-1.5 text-red-400 text-xs font-medium mt-1">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>● {criticalCount} Critical Priority</span>
            </div>
          </div>

          {/* Card 4: SLA COMPLIANCE */}
          <div className="bg-slate-800/50 backdrop-blur-md border border-slate-600/30 border-t-2 border-t-blue-400 rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between transition-all hover:border-slate-500/50">
            <div className="flex items-center justify-between text-slate-400 text-xs tracking-wider uppercase font-medium">
              <span>SLA COMPLIANCE</span>
              <svg
                className="w-4 h-4 text-blue-400/80"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="text-blue-300 font-bold text-lg tracking-tight mt-2">
              {slaCompliance}%
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 text-xs mt-1">
              <span className="w-2 h-2 rounded-full bg-blue-400" />
              <span>Target: 99.0%</span>
            </div>
          </div>
        </div>

        {/* Bottom Section: 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Live Incident Triage Panel */}
          <div className="lg:col-span-8 bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-2xl p-6 shadow-lg flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-white font-bold text-base tracking-tight">
                    Live Incident Triage
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Active operational tickets requiring immediate resolution
                  </p>
                </div>
                <Link
                  className="text-blue-400 text-xs hover:underline flex items-center gap-1 font-medium transition-colors"
                  href="/incidents"
                >
                  <span>View All</span>
                  <span>→</span>
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="table-auto w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-700/50 text-slate-300 text-xs uppercase tracking-wider">
                      <th className="py-2.5 px-4 font-semibold rounded-l-lg">
                        TICKET ID
                      </th>
                      <th className="py-2.5 px-4 font-semibold">
                        INCIDENT TITLE
                      </th>
                      <th className="py-2.5 px-4 font-semibold">SEVERITY</th>
                      <th className="py-2.5 px-4 font-semibold">
                        SLA REMAINING
                      </th>
                      <th className="py-2.5 px-4 font-semibold rounded-r-lg">
                        STATUS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {triageTickets.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 text-xs border border-dashed border-slate-700/50 rounded-xl">
                          No active incidents requiring triage.
                        </td>
                      </tr>
                    ) : (
                      triageTickets.map((ticket) => {
                        let badgeClass = "bg-slate-500/20 text-slate-300";
                        if (ticket.severity === "CRITICAL") badgeClass = "bg-red-500/20 text-red-300";
                        if (ticket.severity === "HIGH") badgeClass = "bg-orange-500/20 text-orange-300";
                        if (ticket.severity === "MEDIUM") badgeClass = "bg-amber-500/20 text-amber-300";
                        if (ticket.severity === "LOW") badgeClass = "bg-blue-500/20 text-blue-300";

                        return (
                          <tr key={ticket.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="py-3 px-4 font-semibold text-blue-400">
                              <Link href={`/incidents/${ticket.id}`} className="hover:underline">
                                #INC-{ticket.id.substring(ticket.id.length - 4)}
                              </Link>
                            </td>
                            <td className="py-3 px-4 text-white font-medium truncate max-w-[200px]" title={ticket.summary}>
                              {ticket.summary}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`${badgeClass} px-2 py-0.5 rounded text-[10px] font-bold inline-block tracking-wider uppercase`}>
                                {ticket.severity}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-medium">
                              {ticket.slaBreachAt ? <SlaTimer slaBreachAt={ticket.slaBreachAt} resolvedAt={ticket.resolvedAt} /> : <span className="text-slate-500 text-[11px]">No SLA</span>}
                            </td>
                            <td className="py-3 px-4 text-slate-300 text-xs">
                              <span className="flex items-center gap-1.5">
                                <span className={`w-1.5 h-1.5 rounded-full ${ticket.status === 'OPEN' ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                                {ticket.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Vendor Uplink Status Panel */}
          <div className="lg:col-span-4 bg-slate-800/50 backdrop-blur-md border border-slate-600/30 rounded-2xl p-6 shadow-lg flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-white font-bold text-base tracking-tight">
                      Vendor Uplink Status
                    </h3>
                    <svg
                      className="w-4 h-4 text-blue-400 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Real-time carrier &amp; switch telemetry
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4 my-2">
                {processedVendors.map(vendor => (
                  <div key={vendor.id}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${vendor.status === 'OPERATIONAL' ? 'bg-emerald-400' : 'bg-red-400'} opacity-75`} />
                          <span className={`relative inline-flex rounded-full h-2 w-2 ${vendor.status === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        </span>
                        <span className="text-white font-medium">
                          {vendor.name}
                        </span>
                      </div>
                      <span className={`${vendor.status === 'OPERATIONAL' ? 'text-emerald-300' : 'text-red-300'} font-medium text-xs`}>
                        {vendor.trueUptime}% Uptime
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`${vendor.status === 'OPERATIONAL' ? 'bg-emerald-400' : 'bg-red-500'} h-full rounded-full transition-all duration-500`}
                        style={{ width: `${vendor.trueUptime}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-700/40 mt-4 text-[11px] text-slate-400 flex items-center justify-between">
              <span
                className={`font-medium ${
                  allUplinksOperational
                    ? "text-emerald-400"
                    : hasOutage
                      ? "text-red-400"
                      : "text-amber-400"
                }`}
              >
                {allUplinksOperational
                  ? "ALL UPLINKS STABLE"
                  : hasOutage
                    ? "UPLINK OUTAGE DETECTED"
                    : "DEGRADED UPLINK DETECTED"}
              </span>
              <span className="text-slate-500">AUTO-REFRESH 10S</span>
            </div>
          </div>
        </div>
      </div>

      {/* Diagnostic Telemetry Strip */}
      <div className="relative z-10 pt-6 mt-6 border-t border-slate-700/40 flex flex-wrap items-center justify-between text-[11px] font-medium text-slate-400 uppercase tracking-wider gap-3">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2" title="Time taken to fetch and compute database metrics">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            DB LATENCY: {dbLatency}MS
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            NODE: {hostname.toUpperCase()} (REDUNDANT)
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>PLATFORM VERSION: 4.8.2-RELEASE</span>
          <Link
            href="/profile"
            className="normal-case tracking-normal text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1"
          >
            My Profile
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

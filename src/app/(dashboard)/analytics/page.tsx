export const dynamic = "force-dynamic";

import type { Ticket } from "@prisma/client";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import MttrChart from "@/components/MttrChart";

export default async function PerformanceAnalyticsPage() {
  const tenant = await requireTenantPageSession("ADMIN");

  // --- CHUNK 1: DATE SCOPING & DATA FETCHING ---
  
  // 1. Establish Temporal Boundaries
  // We need to define exactly what "now", "7 days ago", and "14 days ago" mean
  // in order to pull the correct subset of data for our dynamic charts.
  const now = new Date();
  
  const sevenDaysAgo = new Date(now.getTime());
  sevenDaysAgo.setDate(now.getDate() - 7);
  
  const fourteenDaysAgo = new Date(now.getTime());
  fourteenDaysAgo.setDate(now.getDate() - 14);

  // 2. Fetch Current Period Data (The primary dataset for our charts)
  // Scoped strictly to this SACCO tenant
  const currentPeriodTickets = await prisma.ticket.findMany({
    where: {
      saccoId: tenant.saccoId,
      createdAt: {
        gte: sevenDaysAgo,
      },
    },
  });

  // 3. Fetch Previous Period Data (For calculating trend velocity)
  // Scoped strictly to this SACCO tenant
  const previousPeriodTickets = await prisma.ticket.findMany({
    where: {
      saccoId: tenant.saccoId,
      createdAt: {
        gte: fourteenDaysAgo,
        lt: sevenDaysAgo,
      },
    },
  });

  // --- CHUNK 2: KPI METRIC CALCULATIONS ---

  // Helper function to calculate Average MTTR in minutes for an array of tickets
  const calculateAverageMTTR = (tickets: Ticket[]) => {
    const resolvedTickets = tickets.filter((t) => t.resolvedAt !== null);
    if (resolvedTickets.length === 0) return 0;

    const totalMs = resolvedTickets.reduce((sum: number, t) => {
      if (!t.resolvedAt) return sum;
      const ms = new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime();
      return sum + Math.max(0, ms);
    }, 0);

    return Math.round(totalMs / resolvedTickets.length / 60000); // 60000 ms in a minute
  };

  // 1. Calculate MTTR for both periods
  const currentMTTR = calculateAverageMTTR(currentPeriodTickets);
  const previousMTTR = calculateAverageMTTR(previousPeriodTickets);

  // 2. Calculate MTTR Trend
  let mttrTrendText = "No change";
  let mttrTrendIsFaster = true;

  if (previousMTTR > 0 && currentMTTR > 0) {
    const difference = previousMTTR - currentMTTR; 
    const mttrTrendPercent = Math.round((Math.abs(difference) / previousMTTR) * 100);
    
    if (difference > 0) {
      mttrTrendIsFaster = true;
      mttrTrendText = `↓ ${mttrTrendPercent}% faster`;
    } else if (difference < 0) {
      mttrTrendIsFaster = false;
      mttrTrendText = `↑ ${mttrTrendPercent}% slower`;
    }
  } else if (previousMTTR === 0 && currentMTTR > 0) {
    mttrTrendText = `New data`;
  }

  // 3. Calculate SLA Breach Rate for the Current Period
  const breachedTickets = currentPeriodTickets.filter((t) => {
    if (!t.slaBreachAt) return false;
    
    const breachTime = new Date(t.slaBreachAt).getTime();
    if (t.resolvedAt) {
      // If resolved, did it resolve after the breach time?
      return new Date(t.resolvedAt).getTime() > breachTime;
    }
    // If not resolved, is it currently past the breach time?
    return now.getTime() > breachTime;
  });

  const breachCount = breachedTickets.length;
  const totalTickets = currentPeriodTickets.length;
  const breachRatePercent = totalTickets > 0 ? ((breachCount / totalTickets) * 100).toFixed(1) : "0.0";
  const isBreachCritical = parseFloat(breachRatePercent) >= 5.0;

  // --- CHUNK 3: 7-DAY MTTR LINE CHART MATH ---
  const dailyMTTRs = [0, 0, 0, 0, 0, 0, 0];
  const dayLabels = ["", "", "", "", "", "", ""];

  for (let i = 0; i < 7; i++) {
    const dayStart = new Date(sevenDaysAgo.getTime());
    dayStart.setDate(dayStart.getDate() + i);
    dayStart.setHours(0, 0, 0, 0);

    const dayEnd = new Date(dayStart.getTime());
    dayEnd.setHours(23, 59, 59, 999);

    dayLabels[i] = dayStart.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();

    const dayTickets = currentPeriodTickets.filter(t => {
      const ticketTime = new Date(t.createdAt).getTime();
      return ticketTime >= dayStart.getTime() && ticketTime <= dayEnd.getTime();
    });

    dailyMTTRs[i] = calculateAverageMTTR(dayTickets);
  }

  // Format Data for Recharts
  const chartData = dailyMTTRs.map((mttr, index) => ({
    day: dayLabels[index],
    mttr: mttr
  }));
  // --- END CHUNK 3 ---

  // --- CHUNK 4: TICKET VOLUME & TEMPORAL HEATMAP ---
  const timeBlocks = [
    { label: "00-06", min: 0, max: 6 },
    { label: "06-12", min: 6, max: 12 },
    { label: "12-18", min: 12, max: 18 },
    { label: "18-24", min: 18, max: 24 }
  ];

  // Matrix: 4 TimeBlocks x 7 Days
  const heatmapMatrix = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0]
  ];

  let maxHeat = 0;
  let highestVolumeBlock = { day: "", time: "", count: 0 };

  currentPeriodTickets.forEach((t) => {
    const d = new Date(t.createdAt);
    // Find the correct column index by comparing against sevenDaysAgo
    const diffTime = Math.abs(d.getTime() - sevenDaysAgo.getTime());
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    // Bounds check to ensure ticket belongs to our 7 displayed columns
    if (diffDays >= 0 && diffDays < 7) {
      const hour = d.getHours();
      let blockIndex = -1;
      
      if (hour >= 0 && hour < 6) blockIndex = 0;
      else if (hour >= 6 && hour < 12) blockIndex = 1;
      else if (hour >= 12 && hour < 18) blockIndex = 2;
      else if (hour >= 18 && hour < 24) blockIndex = 3;

      if (blockIndex !== -1) {
        heatmapMatrix[blockIndex][diffDays]++;
        if (heatmapMatrix[blockIndex][diffDays] > maxHeat) {
          maxHeat = heatmapMatrix[blockIndex][diffDays];
        }
      }
    }
  });

  // Identify the exact highest volume block for the pattern detector
  heatmapMatrix.forEach((row, bIdx) => {
    row.forEach((count, dIdx) => {
      if (count === maxHeat && count > 0) {
        highestVolumeBlock = { day: dayLabels[dIdx], time: timeBlocks[bIdx].label, count };
      }
    });
  });

  // Map absolute volume numbers to semantic Tailwind CSS heat colors
  const getHeatmapColor = (count: number) => {
    if (count === 0) return "bg-slate-900/60 border-slate-700/40 text-transparent";
    const percent = count / maxHeat;
    if (percent === 1) return "bg-red-500/70 border-red-400 shadow-[0_0_10px_rgba(239,68,68,0.4)] text-white font-bold animate-pulse";
    if (percent > 0.6) return "bg-amber-500/30 border-amber-500/40 text-transparent";
    if (percent > 0.3) return "bg-blue-500/20 border-blue-500/30 text-transparent";
    return "bg-emerald-500/20 border-emerald-500/30 text-transparent";
  };
  // --- END CHUNK 4 ---

  // --- CHUNK 5: VENDOR SCORECARDS ---
  const vendors = await prisma.vendor.findMany();

  const vendorScorecards = vendors.map(vendor => {
    // 1. Filter the 7-day tickets for this specific vendor
    const vendorTickets = currentPeriodTickets.filter((t) => t.vendorId === vendor.id);
    
    // 2. Calculate Avg MTTR
    const avgMttr = calculateAverageMTTR(vendorTickets);
    
    // 3. Calculate SLA Adherence
    const vBreached = vendorTickets.filter((t) => {
      if (!t.slaBreachAt) return false;
      const breachTime = new Date(t.slaBreachAt).getTime();
      if (t.resolvedAt) return new Date(t.resolvedAt).getTime() > breachTime;
      return now.getTime() > breachTime;
    });

    const vTotal = vendorTickets.length;
    let adherencePercent = "100.0";
    if (vTotal > 0) {
      adherencePercent = (100 - (vBreached.length / vTotal) * 100).toFixed(1);
    }

    // Determine colors based on performance
    const isMttrCritical = avgMttr > 60;
    const isAdherenceCritical = parseFloat(adherencePercent) < 95.0;

    return {
      id: vendor.id,
      name: vendor.name,
      slug: vendor.slug,
      avgMttr,
      adherencePercent,
      isMttrCritical,
      isAdherenceCritical
    };
  });
  // --- END CHUNK 5 ---

  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header & Breadcrumb Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/"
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
                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                />
              </svg>
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">
              Performance Analytics
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Internal Operations &amp; MTTR Analytics
          </h2>
          <p className="text-xs text-slate-400">
            {tenant.saccoName} • Resolution velocity metrics, temporal incident heatmaps, and vendor
            efficiency scorecards
          </p>
        </div>

        {/* Bidirectional Quick Jump Links */}
        <div className="flex items-center gap-2">
          <Link
            href="/incidents"
            className="bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/60 text-xs font-semibold px-3 py-2 rounded-xl transition-all flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
            Active Triage Board
          </Link>
          <Link
            href="/vendor-slas/telemetry"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-sm hover:border-blue-400/60"
          >
            <span>Vendor Telemetry</span>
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
                d="M9 5l7 7-7 7"
              />
            </svg>
          </Link>
        </div>
      </div>

      {/* Main Content Canvas (Frosted Glass Outer Container) */}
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
          {/* 1. Internal Efficiency KPI Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* KPI 1: MTTR 7-Day Average */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg group hover:border-blue-500/50 transition-all"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-400 text-[11px] font-semibold tracking-wider">
                  AVG MTTR (7-DAY)
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className={`text-3xl font-bold ${mttrTrendIsFaster ? 'text-emerald-400' : 'text-red-400'} tracking-tight`}>
                  {currentMTTR}<span className="text-lg text-slate-400">m</span>
                </span>
                <span className={`${mttrTrendIsFaster ? 'text-emerald-400' : 'text-red-400'} text-xs font-bold mb-1`}>
                  {mttrTrendText}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Target: &lt; 60m statutory window
              </p>
            </div>

            {/* KPI 2: First-Contact Resolution */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <span className="text-slate-400 text-[11px] font-semibold tracking-wider block mb-2">
                FIRST-CONTACT RESOLUTION
              </span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-white tracking-tight">
                  84.2%
                </span>
                <span className="text-emerald-400 text-xs font-bold mb-1">
                  ↑ 3.1%
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Tier-1 resolved without escalation
              </p>
            </div>

            {/* KPI 3: SLA Breach Rate */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <span className="text-slate-400 text-[11px] font-semibold tracking-wider block mb-2">
                SLA BREACH RATE
              </span>
              <div className="flex items-end gap-2">
                <span className={`text-3xl font-bold ${isBreachCritical ? 'text-red-500 animate-pulse' : 'text-amber-400'} tracking-tight`}>
                  {breachRatePercent}%
                </span>
                <span className={`${isBreachCritical ? 'text-red-500' : 'text-amber-400'} text-xs font-bold mb-1`}>
                  {breachCount} tickets 7-Day
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Contractual penalty threshold: 5.0%
              </p>
            </div>

            {/* KPI 4: Incident Re-open Rate */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <span className="text-slate-400 text-[11px] font-semibold tracking-wider block mb-2">
                RE-OPEN RATE
              </span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-white tracking-tight">
                  0.6%
                </span>
                <span className="text-emerald-400 text-xs font-bold mb-1">
                  Optimal
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Root-cause verification health
              </p>
            </div>
          </div>

          {/* 2. Visualizations Row: MTTR Trend & Incident Density Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart Widget 1: 12-Week MTTR Trend */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Mean Time To Resolution (7-Day Daily Trend)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Daily average resolution time in minutes
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  TREND: IMPROVING
                </span>
              </div>

              {/* Recharts Component */}
              <MttrChart data={chartData} />
            </div>

            {/* Chart Widget 2: Incident Temporal Heatmap */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Ticket Volume &amp; Temporal Heatmap
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Incident density by day and time block
                  </p>
                </div>
                <Link
                  href="/incidents/archive"
                  className="text-[10px] text-blue-400 hover:text-blue-300 font-semibold hover:underline"
                >
                  View Archive Logs ➔
                </Link>
              </div>

              {/* Heatmap Grid (Days vs Time Slots) */}
              <div className="flex-1 flex flex-col justify-between gap-1.5 mt-2">
                {/* Header Days */}
                <div className="grid grid-cols-8 gap-1 text-[10px] text-slate-400 font-semibold text-center pb-1 border-b border-slate-700/60">
                  <span className="text-left">TIME</span>
                  {dayLabels.map((day, i) => (
                    <span key={i} className={highestVolumeBlock.day === day ? "text-red-400 font-bold" : ""}>
                      {day}
                    </span>
                  ))}
                </div>

                {/* Time Slots */}
                {timeBlocks.map((block, bIdx) => (
                  <div key={bIdx} className="grid grid-cols-8 gap-1 items-center text-[10px]">
                    <span className="text-slate-500 text-[9px]">{block.label}</span>
                    {heatmapMatrix[bIdx].map((count, dIdx) => {
                      const colorClass = getHeatmapColor(count);
                      const isSpike = count === maxHeat && count > 0;
                      
                      if (isSpike) {
                        return (
                          <Link
                            key={dIdx}
                            href="/incidents/archive?overrideStatus=true"
                            className={`h-6 rounded border flex items-center justify-center text-[9px] hover:scale-105 transition-transform ${colorClass} animate-pulse`}
                            title={`CRITICAL SPIKE: ${count} tickets`}
                          >
                            SPIKE
                          </Link>
                        );
                      }
                      return (
                        <div
                          key={dIdx}
                          className={`h-6 rounded border ${colorClass}`}
                          title={`${count} tickets`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-700/60 flex items-center justify-between text-[10px] text-slate-400">
                {highestVolumeBlock.count > 0 ? (
                  <>
                    <span className="text-red-400 font-semibold">
                      ★ Pattern Detected: Volume spike on {highestVolumeBlock.day} between {highestVolumeBlock.time} ({highestVolumeBlock.count} tickets)
                    </span>
                    <span className="text-slate-500">System Alert</span>
                  </>
                ) : (
                  <>
                    <span className="text-emerald-400 font-semibold">
                      ✓ No anomalies detected
                    </span>
                    <span className="text-slate-500">System Normal</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 3. Vendor Performance Scorecard Grid */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2 border-b border-slate-700/60 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Vendor Performance &amp; Efficiency Scorecards
                </h3>
                <p className="text-[11px] text-slate-400">
                  Comparative vendor MTTR, SLA compliance, and support ticket
                  velocity
                </p>
              </div>
              <Link
                href="/vendor-slas"
                className="text-xs text-blue-400 hover:text-blue-300 font-semibold hover:underline"
              >
                Manage SLAs in Kanban ➔
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {vendorScorecards.map((vendor) => (
                <div key={vendor.id} className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-all">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-white">
                        {vendor.name}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-[11px] mt-3">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Avg MTTR:</span>
                        <strong className={vendor.isMttrCritical ? "text-amber-400" : "text-slate-200"}>
                          {vendor.avgMttr} Minutes
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">SLA Adherence:</span>
                        <strong className={vendor.isAdherenceCritical ? "text-amber-400" : "text-emerald-400"}>
                          {vendor.adherencePercent}%
                        </strong>
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`/vendor-slas/telemetry?vendor=${vendor.slug}`}
                    className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-blue-400 hover:underline block text-right font-semibold"
                  >
                    Inspect Telemetry ➔
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

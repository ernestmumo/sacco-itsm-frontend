import Link from "next/link";

export default function PerformanceAnalyticsPage() {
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
            Resolution velocity metrics, temporal incident heatmaps, and vendor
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
            <Link
              href="/incidents/archive"
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg group hover:border-blue-500/50 transition-all cursor-pointer"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-400 text-[11px] font-semibold tracking-wider">
                  AVG MTTR (7-DAY)
                </span>
                <svg
                  className="w-4 h-4 text-slate-500 group-hover:text-blue-400 transition-colors"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </div>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-emerald-400 tracking-tight">
                  42<span className="text-lg text-slate-400">m</span>
                </span>
                <span className="text-emerald-400 text-xs font-bold mb-1">
                  ↓ 14% faster
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Target: &lt; 60m statutory window
              </p>
            </Link>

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
                <span className="text-3xl font-bold text-amber-400 tracking-tight">
                  1.8%
                </span>
                <span className="text-amber-400 text-xs font-bold mb-1">
                  2 tickets Q3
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
                    Mean Time To Resolution (12-Week Trend)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Weekly average resolution time in minutes
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  TREND: IMPROVING
                </span>
              </div>

              {/* Line Chart Visual Container */}
              <div className="flex-1 relative h-40 w-full mt-auto bg-slate-900/60 rounded-xl overflow-hidden border border-slate-700/50 p-2">
                <svg
                  viewBox="0 0 100 40"
                  preserveAspectRatio="none"
                  className="w-full h-full opacity-85"
                >
                  {/* Grid Lines */}
                  <line
                    x1="0"
                    y1="10"
                    x2="100"
                    y2="10"
                    stroke="#334155"
                    strokeDasharray="2"
                    strokeWidth="0.5"
                  />
                  <line
                    x1="0"
                    y1="20"
                    x2="100"
                    y2="20"
                    stroke="#334155"
                    strokeDasharray="2"
                    strokeWidth="0.5"
                  />
                  <line
                    x1="0"
                    y1="30"
                    x2="100"
                    y2="30"
                    stroke="#334155"
                    strokeDasharray="2"
                    strokeWidth="0.5"
                  />

                  {/* MTTR Trend Line (Descending from 85m to 42m) */}
                  <path
                    d="M0,8 L9,12 L18,10 L27,18 L36,15 L45,22 L54,20 L63,28 L72,25 L81,31 L90,29 L100,34"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M0,40 L0,8 L9,12 L18,10 L27,18 L36,15 L45,22 L54,20 L63,28 L72,25 L81,31 L90,29 L100,34 L100,40 Z"
                    fill="url(#gradientGreen)"
                    stroke="none"
                  />
                  <defs>
                    <linearGradient
                      id="gradientGreen"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>

              <div className="flex justify-between text-[10px] text-slate-500 mt-3 pt-3 border-t border-slate-700/60">
                <span>W1 (85m)</span>
                <span>W4 (68m)</span>
                <span>W8 (52m)</span>
                <span>W12 (42m)</span>
              </div>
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
                  <span>MON</span>
                  <span>TUE</span>
                  <span>WED</span>
                  <span>THU</span>
                  <span className="text-red-400 font-bold">FRI</span>
                  <span>SAT</span>
                  <span>SUN</span>
                </div>

                {/* Morning Slot */}
                <div className="grid grid-cols-8 gap-1 items-center text-[10px]">
                  <span className="text-slate-500 text-[9px]">06-12</span>
                  <div
                    className="h-6 rounded bg-emerald-500/20 border border-emerald-500/30"
                    title="Low Volume"
                  />
                  <div
                    className="h-6 rounded bg-emerald-500/20 border border-emerald-500/30"
                    title="Low Volume"
                  />
                  <div
                    className="h-6 rounded bg-blue-500/20 border border-blue-500/30"
                    title="Moderate Volume"
                  />
                  <div
                    className="h-6 rounded bg-emerald-500/20 border border-emerald-500/30"
                    title="Low Volume"
                  />
                  <div
                    className="h-6 rounded bg-amber-500/30 border border-amber-500/40"
                    title="High Volume"
                  />
                  <div
                    className="h-6 rounded bg-slate-900/60 border border-slate-700/40"
                    title="Quiet"
                  />
                  <div
                    className="h-6 rounded bg-slate-900/60 border border-slate-700/40"
                    title="Quiet"
                  />
                </div>

                {/* Afternoon Slot (Highlighting Friday Spike) */}
                <div className="grid grid-cols-8 gap-1 items-center text-[10px]">
                  <span className="text-slate-500 text-[9px]">12-18</span>
                  <div
                    className="h-6 rounded bg-blue-500/20 border border-blue-500/30"
                    title="Moderate Volume"
                  />
                  <div
                    className="h-6 rounded bg-blue-500/20 border border-blue-500/30"
                    title="Moderate Volume"
                  />
                  <div
                    className="h-6 rounded bg-amber-500/30 border border-amber-500/40"
                    title="High Volume"
                  />
                  <div
                    className="h-6 rounded bg-amber-500/30 border border-amber-500/40"
                    title="High Volume"
                  />
                  {/* High Intensity Friday Spike */}
                  <Link
                    href="/incidents/archive"
                    className="h-6 rounded bg-red-500/70 border border-red-400 shadow-[0_0_10px_rgba(239,68,68,0.4)] cursor-pointer hover:scale-105 transition-transform flex items-center justify-center font-bold text-[9px] text-white"
                    title="CRITICAL SPIKE: M-Pesa B2C Payday Delays"
                  >
                    SPIKE
                  </Link>
                  <div
                    className="h-6 rounded bg-emerald-500/20 border border-emerald-500/30"
                    title="Low Volume"
                  />
                  <div
                    className="h-6 rounded bg-slate-900/60 border border-slate-700/40"
                    title="Quiet"
                  />
                </div>

                {/* Evening Slot */}
                <div className="grid grid-cols-8 gap-1 items-center text-[10px]">
                  <span className="text-slate-500 text-[9px]">18-24</span>
                  <div
                    className="h-6 rounded bg-slate-900/60 border border-slate-700/40"
                    title="Quiet"
                  />
                  <div
                    className="h-6 rounded bg-emerald-500/20 border border-emerald-500/30"
                    title="Low Volume"
                  />
                  <div
                    className="h-6 rounded bg-emerald-500/20 border border-emerald-500/30"
                    title="Low Volume"
                  />
                  <div
                    className="h-6 rounded bg-blue-500/20 border border-blue-500/30"
                    title="Moderate Volume"
                  />
                  <div
                    className="h-6 rounded bg-amber-500/30 border border-amber-500/40"
                    title="High Volume"
                  />
                  <div
                    className="h-6 rounded bg-slate-900/60 border border-slate-700/40"
                    title="Quiet"
                  />
                  <div
                    className="h-6 rounded bg-slate-900/60 border border-slate-700/40"
                    title="Quiet"
                  />
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-700/60 flex items-center justify-between text-[10px] text-slate-400">
                <span className="text-red-400 font-semibold">
                  ★ Pattern Detected: M-Pesa delays spike Friday 14:00 - 17:00
                  EAT
                </span>
                <span className="text-slate-500">Payday B2C Load</span>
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

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Scorecard 1: Safaricom */}
              <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">
                      Safaricom M-Pesa
                    </span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      GRADE A
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11px] mt-3">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Avg MTTR:</span>
                      <strong className="text-slate-200">18 Minutes</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">SLA Adherence:</span>
                      <strong className="text-emerald-400">99.4%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Q3 Ticket Count:</span>
                      <strong className="text-slate-200">42 Incidents</strong>
                    </div>
                  </div>
                </div>
                <Link
                  href="/vendor-slas/telemetry"
                  className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-blue-400 hover:underline block text-right font-semibold"
                >
                  Inspect Telemetry ➔
                </Link>
              </div>

              {/* Scorecard 2: Fintech CBS */}
              <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">
                      Fintech CBS Core
                    </span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      GRADE A+
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11px] mt-3">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Avg MTTR:</span>
                      <strong className="text-slate-200">24 Minutes</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">SLA Adherence:</span>
                      <strong className="text-emerald-400">100.0%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Q3 Ticket Count:</span>
                      <strong className="text-slate-200">12 Incidents</strong>
                    </div>
                  </div>
                </div>
                <Link
                  href="/vendor-slas/telemetry"
                  className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-blue-400 hover:underline block text-right font-semibold"
                >
                  Inspect Telemetry ➔
                </Link>
              </div>

              {/* Scorecard 3: USSD Gateway */}
              <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">
                      USSD Gateway
                    </span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      GRADE B-
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11px] mt-3">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Avg MTTR:</span>
                      <strong className="text-amber-400">70 Minutes</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">SLA Adherence:</span>
                      <strong className="text-amber-400">92.1%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Q3 Ticket Count:</span>
                      <strong className="text-slate-200">88 Incidents</strong>
                    </div>
                  </div>
                </div>
                <Link
                  href="/vendor-slas/telemetry"
                  className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-blue-400 hover:underline block text-right font-semibold"
                >
                  Inspect Telemetry ➔
                </Link>
              </div>

              {/* Scorecard 4: Central Switch */}
              <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">
                      Central Switch
                    </span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      GRADE A
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11px] mt-3">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Avg MTTR:</span>
                      <strong className="text-slate-200">32 Minutes</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">SLA Adherence:</span>
                      <strong className="text-emerald-400">98.8%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Q3 Ticket Count:</span>
                      <strong className="text-slate-200">19 Incidents</strong>
                    </div>
                  </div>
                </div>
                <Link
                  href="/vendor-slas/telemetry"
                  className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-blue-400 hover:underline block text-right font-semibold"
                >
                  Inspect Telemetry ➔
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

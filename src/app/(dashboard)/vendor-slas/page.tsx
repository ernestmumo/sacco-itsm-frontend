import Link from "next/link";

export default function VendorSLAsPage() {
  return (
    <div
      className="border rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between bg-slate-800/50 backdrop-blur-md border-slate-700/40"
      style={{
        boxShadow:
          "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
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
            <button
              className="bg-blue-600 text-white font-semibold text-xs px-3.5 py-2 rounded-xl shadow-sm transition-all focus:outline-none"
              type="button"
            >
              All Vendors (10)
            </button>
            <button
              className="bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-white border border-slate-700/40 text-xs px-3.5 py-2 rounded-xl transition-all focus:outline-none"
              type="button"
            >
              Safaricom API (3)
            </button>
            <button
              className="bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-white border border-slate-700/40 text-xs px-3.5 py-2 rounded-xl transition-all focus:outline-none"
              type="button"
            >
              Fintech Core / CBS (4)
            </button>
            <button
              className="bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-white border border-slate-700/40 text-xs px-3.5 py-2 rounded-xl transition-all focus:outline-none"
              type="button"
            >
              USSD Gateway (2)
            </button>
            <button
              className="bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-white border border-slate-700/40 text-xs px-3.5 py-2 rounded-xl transition-all focus:outline-none"
              type="button"
            >
              Central Switch (1)
            </button>
          </div>

          {/* Search & Live SLA Metric */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <input
                className="bg-slate-800/50 border border-slate-700/40 text-slate-300 text-xs rounded-xl px-3.5 py-2 placeholder-slate-500 w-64 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
                placeholder="Search ticket or vendor..."
                type="text"
              />
              <svg
                className="w-4 h-4 text-slate-500 absolute right-3 top-2.5 pointer-events-none"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="hidden sm:flex items-center gap-2 bg-slate-800/50 border border-slate-700/40 px-3 py-2 rounded-xl text-xs text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-slate-300 font-medium">SLA: 98.5%</span>
            </div>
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 overflow-x-auto pb-2">
          {/* Column 1: Pending Assignment */}
          <div className="flex flex-col gap-3 bg-slate-900/40 border border-slate-700/30 rounded-2xl p-3.5">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Pending Assignment
                </span>
              </div>
              <span className="text-[11px] bg-slate-800 text-slate-400 font-medium px-2 py-0.5 rounded-full border border-slate-700/40">
                2
              </span>
            </div>

            {/* Card 1 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-slate-500/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-blue-400 font-semibold text-xs">
                  #INC-1051
                </span>
                <span className="bg-slate-500/20 text-slate-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  LOW
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                USSD Gateway Timeout
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    Telecom Hub
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">
                  SLA Remaining:
                </span>
                <span className="text-blue-400 font-medium text-xs">
                  03:22:10
                </span>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-slate-500/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-blue-400 font-semibold text-xs">
                  #INC-1053
                </span>
                <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  MEDIUM
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                SMS OTP Rate Limiting
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    Safaricom API
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">
                  SLA Remaining:
                </span>
                <span className="text-blue-400 font-medium text-xs">
                  02:45:00
                </span>
              </div>
            </div>
          </div>

          {/* Column 2: Active SLA Countdown */}
          <div className="flex flex-col gap-3 bg-slate-900/40 border border-slate-700/30 rounded-2xl p-3.5">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Active Countdown
                </span>
              </div>
              <span className="text-[11px] bg-amber-500/20 text-amber-300 font-medium px-2 py-0.5 rounded-full border border-amber-500/30">
                3
              </span>
            </div>

            {/* Card 1 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-amber-400/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-blue-400 font-semibold text-xs">
                  #INC-1040
                </span>
                <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  MEDIUM
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                CBS Batch Sync Failure
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    Fintech Core
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">SLA Timer:</span>
                <span className="text-amber-300 font-bold text-xs flex items-center gap-1.5 animate-pulse">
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
                  01:45:10
                </span>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-amber-400/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-blue-400 font-semibold text-xs">
                  #INC-1044
                </span>
                <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  MEDIUM
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                USSD Session Dropping
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    USSD Gateway
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">SLA Timer:</span>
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
                  01:12:35
                </span>
              </div>
            </div>

            {/* Card 3 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-amber-400/50 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-blue-400 font-semibold text-xs">
                  #INC-1048
                </span>
                <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  MEDIUM
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                RTGS Inbound Webhook Lag
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    Central Switch
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">SLA Timer:</span>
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
                  00:54:19
                </span>
              </div>
            </div>
          </div>

          {/* Column 3: Breached / Escalated */}
          <div className="flex flex-col gap-3 bg-slate-900/40 border border-red-500/20 rounded-2xl p-3.5">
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
            <div className="bg-red-500/10 backdrop-blur-md border border-red-500/40 hover:border-red-400 rounded-2xl p-4 shadow-lg shadow-red-500/10 transition-all flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-red-400 font-bold text-xs">
                  #INC-1042
                </span>
                <span className="bg-red-500/20 text-red-300 px-2 py-0.5 rounded text-[10px] font-bold">
                  CRITICAL
                </span>
              </div>
              <div className="text-white font-semibold text-xs leading-snug">
                M-Pesa B2C Float Delay
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-medium">
                    Safaricom API
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-red-300 text-[11px] font-medium">
                  SLA Overdue:
                </span>
                <span className="text-red-400 font-bold text-xs animate-pulse flex items-center gap-1">
                  <svg
                    className="w-3.5 h-3.5 text-red-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  -00:14:22
                </span>
              </div>
              <div className="mt-1 pt-2 border-t border-red-500/20 flex items-center justify-between">
                <span className="text-[10px] text-red-300 font-medium truncate">
                  Escalated: Tier-3 On-Call
                </span>
                <button
                  className="bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[10px] font-semibold px-2 py-1 rounded transition-colors focus:outline-none"
                  type="button"
                >
                  Page
                </button>
              </div>
            </div>
          </div>

          {/* Column 4: Resolved Today */}
          <div className="flex flex-col gap-3 bg-slate-900/40 border border-slate-700/30 rounded-2xl p-3.5">
            <div className="flex items-center justify-between px-1 py-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Resolved Today
                </span>
              </div>
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 font-medium px-2 py-0.5 rounded-full border border-emerald-500/30">
                4
              </span>
            </div>

            {/* Card 1 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-emerald-500/40 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5 opacity-90 hover:opacity-100">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-semibold text-xs">
                  #INC-1035
                </span>
                <span className="bg-slate-500/20 text-slate-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  LOW
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                Member Portal SSO Error
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    Internal Auth
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">
                  Resolution Time:
                </span>
                <span className="text-emerald-400 font-semibold text-xs flex items-center gap-1">
                  <svg
                    className="w-3 h-3 text-emerald-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M5 13l4 4L19 7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  42 mins
                </span>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/40 hover:border-emerald-500/40 rounded-2xl p-4 shadow-md transition-all flex flex-col gap-2.5 opacity-90 hover:opacity-100">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-semibold text-xs">
                  #INC-1032
                </span>
                <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-semibold">
                  MEDIUM
                </span>
              </div>
              <div className="text-white font-medium text-xs leading-snug">
                Balance Query DB Stale Read
              </div>
              <div className="text-slate-400 text-[11px] flex items-center justify-between border-t border-slate-700/30 pt-2 mt-0.5">
                <span>
                  Vendor:{" "}
                  <strong className="text-slate-300 font-normal">
                    Fintech Core
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400 text-[11px]">
                  Resolution Time:
                </span>
                <span className="text-emerald-400 font-semibold text-xs flex items-center gap-1">
                  <svg
                    className="w-3 h-3 text-emerald-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M5 13l4 4L19 7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  1h 15m
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom System Diagnostic Telemetry Strip */}
      <div className="relative z-10 pt-6 mt-6 border-t border-slate-700/40 flex flex-wrap items-center justify-between text-[11px] font-medium text-slate-400 uppercase tracking-wider gap-3">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            LATENCY: 14MS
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

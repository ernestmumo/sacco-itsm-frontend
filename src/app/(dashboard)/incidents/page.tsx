import Link from "next/link";

export default function IncidentsPage() {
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
            {/* 1. Top Metrics Dashboard */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">
              {/* Metric 1: Critical (P1) */}
              <div className="bg-slate-900/60 border border-red-500/30 rounded-2xl p-4 flex items-center justify-between shadow-[0_0_15px_rgba(239,68,68,0.1)] hover:border-red-500/50 transition-colors">
                <div>
                  <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-1">
                    CRITICAL (P1)
                  </p>
                  <p className="text-2xl font-bold text-red-400 animate-pulse">
                    2
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center text-red-400">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                </div>
              </div>

              {/* Metric 2: Unassigned */}
              <div className="bg-slate-900/60 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between hover:border-amber-500/50 transition-colors">
                <div>
                  <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-1">
                    UNASSIGNED
                  </p>
                  <p className="text-2xl font-bold text-amber-400">4</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-400">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                    />
                  </svg>
                </div>
              </div>

              {/* Metric 3: Active Incidents */}
              <div className="bg-slate-900/60 border border-blue-500/30 rounded-2xl p-4 flex items-center justify-between hover:border-blue-500/50 transition-colors">
                <div>
                  <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-1">
                    ACTIVE (ALL)
                  </p>
                  <p className="text-2xl font-bold text-blue-400">14</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-400">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
              </div>

              {/* Metric 4: System MTTR */}
              {/* Metric 4: System MTTR (Now Clickable) */}
              <Link
                href="/analytics"
                className="bg-slate-900/60 border border-emerald-500/30 rounded-2xl p-4 flex items-center justify-between hover:border-emerald-500/50 transition-colors cursor-pointer group"
              >
                <div>
                  <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-1">
                    MTTR (7-DAY)
                  </p>
                  <p className="text-2xl font-bold text-emerald-400 group-hover:underline">
                    42m
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
              </Link>
            </div>

            {/* 2. Controls, Filter Tabs & Navigation Link to Archive */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-slate-700/50 pb-5 mb-6 gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <button className="bg-blue-600 text-white font-medium px-4 py-2 rounded-xl text-xs shadow-md shadow-blue-600/20 transition-all">
                  All Active (14)
                </button>
                <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50 px-4 py-2 rounded-xl text-xs transition-colors">
                  Assigned to Me (2)
                </button>
                <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50 px-4 py-2 rounded-xl text-xs transition-colors flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-500" /> Breached
                  (1)
                </button>
              </div>

              {/* Search & Navigation Link */}
              <div className="flex items-center gap-3 w-full md:w-auto">
                <div className="relative w-full md:w-64">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                  </span>
                  <input
                    type="text"
                    placeholder="Search active..."
                    className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs pl-9 pr-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-full placeholder-slate-500 transition-all"
                  />
                </div>

                {/* Direct Link to Archive Page */}
                <Link
                  href="/incidents/archive"
                  className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
                >
                  <span>Historical Archive</span>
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

                  {/* Row 1: CRITICAL Incident */}
                  <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center hover:bg-slate-800/30 transition-colors group">
                    <div className="col-span-2 flex flex-col">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-white font-bold text-xs flex items-center gap-2 hover:text-blue-400 transition-colors"
                      >
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />{" "}
                        #INC-1055
                      </Link>
                      <span className="text-red-400 text-[10px] mt-1 font-semibold bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded w-max">
                        P1 - CRITICAL
                      </span>
                    </div>
                    <div className="col-span-4 flex flex-col pr-4">
                      <span className="text-slate-200 text-sm font-medium leading-snug">
                        M-Pesa B2C Float Sync Failure
                      </span>
                      <div className="flex gap-2 mt-1.5">
                        <span className="text-[9px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/50">
                          Core Banking
                        </span>
                        <span className="text-[9px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/50">
                          Safaricom API
                        </span>
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center">
                      <span className="text-amber-400 text-[11px] font-semibold bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                        <svg
                          className="w-3 h-3"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                        INVESTIGATING
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                        EN
                      </div>
                      <span className="text-slate-300 text-xs">E. Njoroge</span>
                    </div>
                    <div className="col-span-1 text-right flex flex-col items-end">
                      <span className="text-red-400 font-bold text-xs">
                        00:08:14
                      </span>
                      <span className="text-slate-500 text-[10px]">
                        remaining
                      </span>
                    </div>
                    <div className="col-span-1 text-right">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-blue-400 hover:text-blue-300 text-xs font-semibold px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors border border-blue-500/20 inline-block"
                      >
                        Open
                      </Link>
                    </div>
                  </div>

                  {/* Row 2: HIGH Incident */}
                  <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center hover:bg-slate-800/30 transition-colors group">
                    <div className="col-span-2 flex flex-col">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-white font-bold text-xs flex items-center gap-2 hover:text-blue-400 transition-colors"
                      >
                        <span className="w-2 h-2 rounded-full bg-amber-500" />{" "}
                        #INC-1054
                      </Link>
                      <span className="text-amber-400 text-[10px] mt-1 font-semibold bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded w-max">
                        P2 - HIGH
                      </span>
                    </div>
                    <div className="col-span-4 flex flex-col pr-4">
                      <span className="text-slate-200 text-sm font-medium leading-snug">
                        USSD Gateway Session Dropping
                      </span>
                      <div className="flex gap-2 mt-1.5">
                        <span className="text-[9px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/50">
                          Telecom Node 2
                        </span>
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center">
                      <span className="text-slate-400 text-[11px] font-semibold bg-slate-800 border border-slate-600/50 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                        UNASSIGNED
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-2">
                      <span className="text-slate-500 text-xs italic">--</span>
                    </div>
                    <div className="col-span-1 text-right flex flex-col items-end">
                      <span className="text-amber-400 font-bold text-xs">
                        00:45:00
                      </span>
                      <span className="text-slate-500 text-[10px]">
                        remaining
                      </span>
                    </div>
                    <div className="col-span-1 text-right">
                      <Link
                        href="/incidents/INC-1054"
                        className="text-blue-400 hover:text-blue-300 text-xs font-semibold px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors border border-blue-500/20 inline-block"
                      >
                        Open
                      </Link>
                    </div>
                  </div>

                  {/* Row 3: MEDIUM Incident */}
                  <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center hover:bg-slate-800/30 transition-colors group">
                    <div className="col-span-2 flex flex-col">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-white font-bold text-xs flex items-center gap-2 hover:text-blue-400 transition-colors"
                      >
                        <span className="w-2 h-2 rounded-full bg-blue-500" />{" "}
                        #INC-1051
                      </Link>
                      <span className="text-blue-400 text-[10px] mt-1 font-semibold bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded w-max">
                        P3 - MEDIUM
                      </span>
                    </div>
                    <div className="col-span-4 flex flex-col pr-4">
                      <span className="text-slate-200 text-sm font-medium leading-snug">
                        EFT/RTGS Inbound Webhook Lag
                      </span>
                      <div className="flex gap-2 mt-1.5">
                        <span className="text-[9px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/50">
                          CBK Switch
                        </span>
                        <span className="text-[9px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/50">
                          Database
                        </span>
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center">
                      <span className="text-purple-400 text-[11px] font-semibold bg-purple-500/10 border border-purple-500/30 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                        <svg
                          className="w-3 h-3"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M13 10V3L4 14h7v7l9-11h-7z"
                          />
                        </svg>
                        ESCALATED
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
                        CO
                      </div>
                      <span className="text-slate-300 text-xs">C. Ochieng</span>
                    </div>
                    <div className="col-span-1 text-right flex flex-col items-end">
                      <span className="text-blue-400 font-bold text-xs">
                        03:12:45
                      </span>
                      <span className="text-slate-500 text-[10px]">
                        remaining
                      </span>
                    </div>
                    <div className="col-span-1 text-right">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-blue-400 hover:text-blue-300 text-xs font-semibold px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors border border-blue-500/20 inline-block"
                      >
                        Open
                      </Link>
                    </div>
                  </div>

                  {/* Row 4: LOW Incident (Resolved) */}
                  <div className="grid grid-cols-12 gap-4 px-5 py-4 items-center hover:bg-slate-800/30 transition-colors group opacity-60 hover:opacity-100">
                    <div className="col-span-2 flex flex-col">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-white font-bold text-xs flex items-center gap-2 hover:text-blue-400 transition-colors"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />{" "}
                        #INC-1049
                      </Link>
                      <span className="text-slate-400 text-[10px] mt-1 font-semibold bg-slate-800 border border-slate-700/50 px-1.5 py-0.5 rounded w-max">
                        P4 - LOW
                      </span>
                    </div>
                    <div className="col-span-4 flex flex-col pr-4">
                      <span className="text-slate-300 text-sm font-medium leading-snug">
                        Member Portal Password Reset Error
                      </span>
                      <div className="flex gap-2 mt-1.5">
                        <span className="text-[9px] text-slate-500 bg-slate-800/50 px-1.5 py-0.5 rounded border border-slate-700/30">
                          Auth Gateway
                        </span>
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center">
                      <span className="text-emerald-400 text-[11px] font-semibold bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                        <svg
                          className="w-3 h-3"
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
                        RESOLVED
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                        AU
                      </div>
                      <span className="text-slate-400 text-xs">Admin User</span>
                    </div>
                    <div className="col-span-1 text-right flex flex-col items-end">
                      <span className="text-emerald-400 font-bold text-xs">
                        Cleared
                      </span>
                      <span className="text-slate-500 text-[10px]">
                        10m ago
                      </span>
                    </div>
                    <div className="col-span-1 text-right">
                      <Link
                        href="/incidents/INC-1055"
                        className="text-slate-400 hover:text-slate-300 text-xs font-semibold px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded transition-colors border border-slate-700/50"
                      >
                        View
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Bottom System Status / Pagination Strip */}
            <div className="mt-6 border-t border-slate-700/40 pt-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 gap-3">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  INCIDENT QUEUE POLLING:{" "}
                  <strong className="text-emerald-400">LIVE</strong>
                </span>
                <span>
                  LAST UPDATE:{" "}
                  <strong className="text-slate-300">Just now</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button className="px-2 py-1 rounded bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700/50 transition-colors">
                  Prev
                </button>
                <span className="px-2">Page 1 of 3</span>
                <button className="px-2 py-1 rounded bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700/50 transition-colors">
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

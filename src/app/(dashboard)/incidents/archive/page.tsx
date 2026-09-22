import Link from "next/link";

export default function IncidentArchivePage() {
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
            <strong className="text-white">1,248</strong>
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
          {/* 1. Heavy Filter Control Matrix */}
          <section className="bg-slate-900/60 border border-slate-700/50 rounded-2xl p-4 shadow-inner flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <svg
                  className="w-4 h-4 text-blue-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                  />
                </svg>
                Archive Query &amp; Search Matrix
              </span>
              <button
                type="button"
                className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors font-semibold"
              >
                Reset All Filters
              </button>
            </div>

            {/* Filter Inputs Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {/* Search Keyword */}
              <div className="flex flex-col gap-1.5 col-span-1 sm:col-span-2 lg:col-span-1">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Search Query / ID
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="ID, Title, Root Cause..."
                    className="w-full bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-all"
                  />
                </div>
              </div>

              {/* Vendor Selector */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Vendor / Gateway
                </label>
                <select className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all">
                  <option value="all">All Vendors (10)</option>
                  <option value="safaricom">Safaricom API</option>
                  <option value="cbs">Fintech Core / CBS</option>
                  <option value="ussd">USSD Gateway</option>
                  <option value="central_switch">Central Switch / RTGS</option>
                </select>
              </div>

              {/* Severity Selector */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Severity Level
                </label>
                <select className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all">
                  <option value="all">All Severities</option>
                  <option value="p1">P1 - Critical</option>
                  <option value="p2">P2 - High</option>
                  <option value="p3">P3 - Medium</option>
                  <option value="p4">P4 - Low</option>
                </select>
              </div>

              {/* Resolution Status Selector */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Resolution Type
                </label>
                <select className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all">
                  <option value="all">All Statuses</option>
                  <option value="resolved">Resolved &amp; Verified</option>
                  <option value="workaround">Workaround Applied</option>
                  <option value="vendor_fix">Vendor Patch Deployed</option>
                  <option value="closed">Closed / Archived</option>
                </select>
              </div>

              {/* Date Range Selector */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Time Period
                </label>
                <select className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all">
                  <option value="q3_2026">Q3 2026 (Current)</option>
                  <option value="q2_2026">Q2 2026</option>
                  <option value="q1_2026">Q1 2026</option>
                  <option value="2025">Full Year 2025</option>
                  <option value="custom">Custom Date Range...</option>
                </select>
              </div>
            </div>
          </section>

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
                  <div className="col-span-1">CLOSED DATE</div>
                  <div className="col-span-1 text-right">ACTION</div>
                </div>

                {/* Row 1 */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center text-xs hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 flex flex-col">
                    <span className="text-white font-bold">#INC-1022</span>
                    <span className="text-red-400 text-[10px] font-semibold bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded w-max mt-1">
                      P1 - CRITICAL
                    </span>
                  </div>
                  <div className="col-span-4 flex flex-col pr-4">
                    <span className="text-slate-200 font-medium leading-snug">
                      M-Pesa B2C Callback Timeout Spike
                    </span>
                    <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                      Root Cause: Telco API TLS handshake degradation during
                      peak hours.
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block">
                      Safaricom API
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col">
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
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
                      RESOLVED (18m)
                    </span>
                    <span className="text-slate-500 text-[10px]">
                      SLA Met (15m Threshold overrun waived)
                    </span>
                  </div>
                  <div className="col-span-1 text-slate-400 whitespace-nowrap">
                    Sep 12, 2026
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                    >
                      Details
                    </button>
                  </div>
                </div>

                {/* Row 2 */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center text-xs hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 flex flex-col">
                    <span className="text-white font-bold">#INC-1018</span>
                    <span className="text-amber-400 text-[10px] font-semibold bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded w-max mt-1">
                      P2 - HIGH
                    </span>
                  </div>
                  <div className="col-span-4 flex flex-col pr-4">
                    <span className="text-slate-200 font-medium leading-snug">
                      CBS Database Lock Contention on Batch Sync
                    </span>
                    <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                      Root Cause: Unindexed query in night balance
                      reconciliation job.
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block">
                      Fintech Core
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col">
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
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
                      CLOSED (45m)
                    </span>
                    <span className="text-slate-500 text-[10px]">
                      Index Rebuilt by DBA
                    </span>
                  </div>
                  <div className="col-span-1 text-slate-400 whitespace-nowrap">
                    Aug 28, 2026
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                    >
                      Details
                    </button>
                  </div>
                </div>

                {/* Row 3 */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/30 items-center text-xs hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 flex flex-col">
                    <span className="text-white font-bold">#INC-0994</span>
                    <span className="text-blue-400 text-[10px] font-semibold bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded w-max mt-1">
                      P3 - MEDIUM
                    </span>
                  </div>
                  <div className="col-span-4 flex flex-col pr-4">
                    <span className="text-slate-200 font-medium leading-snug">
                      USSD Menu Session Hang on Loan Query
                    </span>
                    <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                      Root Cause: Gateway memory leak on unclosed sessions.
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block">
                      USSD Gateway
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col">
                    <span className="text-amber-400 font-semibold flex items-center gap-1">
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
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      WORKAROUND (1h 10m)
                    </span>
                    <span className="text-slate-500 text-[10px]">
                      Auto-flush cron scheduled
                    </span>
                  </div>
                  <div className="col-span-1 text-slate-400 whitespace-nowrap">
                    Aug 14, 2026
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                    >
                      Details
                    </button>
                  </div>
                </div>

                {/* Row 4 */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 items-center text-xs hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 flex flex-col">
                    <span className="text-white font-bold">#INC-0980</span>
                    <span className="text-amber-400 text-[10px] font-semibold bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded w-max mt-1">
                      P2 - HIGH
                    </span>
                  </div>
                  <div className="col-span-4 flex flex-col pr-4">
                    <span className="text-slate-200 font-medium leading-snug">
                      RTGS Clearing Reversal Telemetry Lag
                    </span>
                    <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                      Root Cause: Ingress firewall buffer overflow on inter-bank
                      switch.
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block">
                      Central Switch
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col">
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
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
                      RESOLVED (32m)
                    </span>
                    <span className="text-slate-500 text-[10px]">
                      Buffer enlarged &amp; restarted
                    </span>
                  </div>
                  <div className="col-span-1 text-slate-400 whitespace-nowrap">
                    Jul 30, 2026
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                    >
                      Details
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Pagination Controls Footer */}
            <div className="bg-slate-900/80 border-t border-slate-700/60 px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div className="text-slate-400 flex items-center gap-2">
                <span>
                  Showing <strong className="text-white">1 - 4</strong> of{" "}
                  <strong className="text-white">1,248</strong> records
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold shadow-sm"
                >
                  1
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700/60 transition-colors"
                >
                  2
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700/60 transition-colors"
                >
                  3
                </button>
                <span className="text-slate-500 px-1">...</span>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700/60 transition-colors"
                >
                  312
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700/60 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

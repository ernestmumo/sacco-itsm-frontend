import Link from "next/link";

export default function VendorTelemetryPage() {
  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header / Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/vendor-slas"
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
              Vendor SLA Kanban
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">
              Historical Telemetry
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Vendor &amp; API Telemetry Deep-Dive
          </h2>
          <p className="text-xs text-slate-400">
            30-day historical endpoint health, latency graphs, and webhook
            failure logs
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/60 border border-slate-700/50 px-3 py-1.5 rounded-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            LIVE DATA STREAMING
          </span>
          <Link
            href="/vendor-slas"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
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
            <span>Vendor SLA Kanban</span>
          </Link>
        </div>
      </div>

      {/* Main Content Canvas (Outer Frosted Glass Container) */}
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
          {/* 1. Target System Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-700/50 pb-4">
            <button className="bg-blue-600 text-white font-bold text-xs rounded-xl px-4 py-2 shadow-lg shadow-blue-600/30 flex items-center gap-2 whitespace-nowrap">
              Safaricom M-Pesa API
            </button>
            <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl px-4 py-2 border border-slate-700/50 transition-all whitespace-nowrap">
              Fintech CBS Core
            </button>
            <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl px-4 py-2 border border-slate-700/50 transition-all whitespace-nowrap">
              USSD Gateway
            </button>
            <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl px-4 py-2 border border-slate-700/50 transition-all whitespace-nowrap">
              Central Switch (RTGS)
            </button>
          </div>

          {/* 2. Top Metric Cards (Elevated Inner Glass Cards) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                30-DAY UPTIME
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  99.98%
                </span>
                <span className="text-emerald-400 text-xs font-bold flex items-center mb-1">
                  ↑ 0.02%
                </span>
              </div>
            </div>

            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                AVG ENDPOINT LATENCY
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  142<span className="text-lg text-slate-500">ms</span>
                </span>
                <span className="text-amber-400 text-xs font-bold flex items-center mb-1">
                  +12ms peak
                </span>
              </div>
            </div>

            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                WEBHOOK SUCCESS RATE
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  99.10%
                </span>
                <span className="text-red-400 text-xs font-bold flex items-center mb-1">
                  ↓ 0.4%
                </span>
              </div>
            </div>
          </div>

          {/* 3. Visualizations Row (Elevated Glass Chart Containers) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart Container 1: 30-Day Uptime Bar */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-slate-200">
                  30-Day API Reliability
                </h3>
                <span className="text-[10px] bg-slate-900/80 text-slate-400 px-2.5 py-1 rounded-lg border border-slate-700/60">
                  Daily Aggregation
                </span>
              </div>
              <div className="flex-1 flex items-end justify-between gap-1 h-32 mt-auto">
                {[...Array(30)].map((_, i) => {
                  const isOutage = i === 12;
                  const isDip = i === 24;
                  const height = isOutage ? "h-2" : isDip ? "h-12" : "h-24";
                  const color = isOutage
                    ? "bg-red-500"
                    : isDip
                      ? "bg-amber-400"
                      : "bg-emerald-500";
                  return (
                    <div
                      key={i}
                      className={`w-full rounded-t-sm opacity-80 hover:opacity-100 transition-opacity cursor-pointer ${height} ${color}`}
                      title={`Day ${i + 1}: ${isOutage ? "Outage Detected" : "Healthy"}`}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 mt-3 pt-3 border-t border-slate-700/60">
                <span>Aug 23</span>
                <span>Sep 7</span>
                <span>Sep 22 (Today)</span>
              </div>
            </div>

            {/* Chart Container 2: Endpoint Latency Line Chart */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-slate-200">
                  Endpoint Latency (24h)
                </h3>
                <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2.5 py-1 rounded-lg border border-blue-500/30">
                  Live Polling
                </span>
              </div>
              <div className="flex-1 relative h-32 w-full mt-auto bg-slate-900/60 rounded-xl overflow-hidden border border-slate-700/50">
                <svg
                  viewBox="0 0 100 30"
                  preserveAspectRatio="none"
                  className="w-full h-full opacity-80"
                >
                  <path
                    d="M0,25 L10,23 L20,24 L30,15 L40,10 L50,18 L60,20 L70,5 L80,22 L90,24 L100,23"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M0,30 L0,25 L10,23 L20,24 L30,15 L40,10 L50,18 L60,20 L70,5 L80,22 L90,24 L100,23 L100,30 Z"
                    fill="url(#gradientBlue)"
                    stroke="none"
                  />
                  <defs>
                    <linearGradient
                      id="gradientBlue"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute top-[10%] left-[70%] w-2 h-2 bg-amber-400 rounded-full ring-2 ring-slate-900 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 mt-3 pt-3 border-t border-slate-700/60">
                <span>00:00</span>
                <span>08:00</span>
                <span>16:00</span>
                <span>Now</span>
              </div>
            </div>
          </div>

          {/* 4. Webhook Failure Logs (Glass Table Widget) */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
              <h3 className="text-sm font-bold text-slate-200">
                Recent Webhook Delivery Failures
              </h3>
              <button className="text-xs bg-slate-900/80 hover:bg-slate-700/60 text-slate-300 px-3 py-1.5 rounded-xl transition-colors border border-slate-700/60">
                Export Payload Logs
              </button>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[768px]">
                {/* Table Header */}
                <div className="grid grid-cols-12 gap-4 pb-2.5 border-b border-slate-700/60 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  <div className="col-span-2">TIMESTAMP</div>
                  <div className="col-span-3">ENDPOINT / EVENT</div>
                  <div className="col-span-2">HTTP STATUS</div>
                  <div className="col-span-4">PAYLOAD ERROR</div>
                  <div className="col-span-1 text-right">RETRY</div>
                </div>

                {/* Row 1 */}
                <div className="grid grid-cols-12 gap-4 py-3 border-b border-slate-700/30 items-center text-xs text-slate-300 hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 text-slate-400">14:22:05 EAT</div>
                  <div className="col-span-3 flex flex-col">
                    <span className="font-semibold text-slate-200 truncate">
                      /api/v1/b2c/result
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      B2C_PAYMENT_COMPLETED
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded text-[10px] font-bold">
                      504 GATEWAY TIMEOUT
                    </span>
                  </div>
                  <div className="col-span-4 text-[10px] font-mono text-slate-400 truncate">
                    {"{ 'error': 'Upstream connection reset by peer' }"}
                  </div>
                  <div className="col-span-1 text-right">
                    <button className="text-blue-400 hover:text-blue-300 hover:underline">
                      Retry
                    </button>
                  </div>
                </div>

                {/* Row 2 */}
                <div className="grid grid-cols-12 gap-4 py-3 border-b border-slate-700/30 items-center text-xs text-slate-300 hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 text-slate-400">09:14:12 EAT</div>
                  <div className="col-span-3 flex flex-col">
                    <span className="font-semibold text-slate-200 truncate">
                      /api/v1/c2b/validation
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      C2B_VALIDATION_REQ
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded text-[10px] font-bold">
                      401 UNAUTHORIZED
                    </span>
                  </div>
                  <div className="col-span-4 text-[10px] font-mono text-slate-400 truncate">
                    {"{ 'error': 'Invalid signature or expired token' }"}
                  </div>
                  <div className="col-span-1 text-right">
                    <button className="text-blue-400 hover:text-blue-300 hover:underline">
                      Retry
                    </button>
                  </div>
                </div>

                {/* Row 3 */}
                <div className="grid grid-cols-12 gap-4 py-3 items-center text-xs text-slate-300 hover:bg-slate-700/20 transition-colors">
                  <div className="col-span-2 text-slate-400">02:45:59 EAT</div>
                  <div className="col-span-3 flex flex-col">
                    <span className="font-semibold text-slate-200 truncate">
                      /api/v1/b2c/queue-timeout
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      B2C_TIMEOUT
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded text-[10px] font-bold">
                      500 INTERNAL SERVER
                    </span>
                  </div>
                  <div className="col-span-4 text-[10px] font-mono text-slate-400 truncate">
                    {"{ 'error': 'Database lock wait timeout exceeded' }"}
                  </div>
                  <div className="col-span-1 text-right">
                    <button className="text-blue-400 hover:text-blue-300 hover:underline">
                      Retry
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

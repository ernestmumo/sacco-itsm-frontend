import Link from "next/link";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function IncidentDetailPage({ params }: PageProps) {
  const { id } = await params;

  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header & Breadcrumb Navigation Bar */}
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
            <span className="text-slate-200 font-semibold">Workspace</span>
          </div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white tracking-tight">
              Ticket #{id.toUpperCase()}
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30">
              P1 - CRITICAL
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button className="bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 text-xs font-semibold px-3 py-2 rounded-xl transition-all">
            Reassign Agent
          </button>
          <button className="bg-purple-600/80 hover:bg-purple-500 text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-md transition-all">
            Escalate to Vendor
          </button>
          <button className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-lg shadow-emerald-600/30 transition-all">
            Mark Resolved
          </button>
        </div>
      </div>

      {/* Main Content Canvas */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-red-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* 1. Incident Overview Header Card */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col md:flex-row justify-between gap-4"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div>
              <h3 className="text-base font-bold text-white mb-1">
                M-Pesa B2C Float Sync Failure
              </h3>
              <p className="text-xs text-slate-400">
                Target Endpoint:{" "}
                <span className="text-slate-200">/api/v1/b2c/result</span>
              </p>
            </div>
            <div className="flex items-center gap-6 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  Assignee
                </span>
                <span className="text-slate-200 font-semibold">E. Njoroge</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  Contractual SLA
                </span>
                <span className="text-red-400 font-bold">
                  00:08:14 remaining
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  Vendor Status
                </span>
                <span className="text-amber-400 font-semibold">
                  Investigating
                </span>
              </div>
            </div>
          </div>

          {/* 2. Payload & Timeline Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Raw Diagnostic Error Payload Trace */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Diagnostic Ingress Log Trace
                </h4>
                <span className="text-[10px] bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded">
                  HTTP 504
                </span>
              </div>
              <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 font-mono text-xs text-emerald-400 overflow-x-auto shadow-inner flex-1">
                <pre>{`{
  "timestamp": "2026-09-22T08:24:12Z",
  "incident_id": "${id}",
  "vendor": "Safaricom_Mpesa_B2C",
  "http_status": 504,
  "gateway_response": {
    "error_code": "TELCO_TIMEOUT_PEER_RESET",
    "message": "TLS Handshake reset by upstream node 196.201.214.12",
    "retries_exhausted": 3,
    "float_ledger_locked": true
  }
}`}</pre>
              </div>
            </div>

            {/* Right: Incident Audit Trail & Notes */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">
                Activity Timeline &amp; Escalation Notes
              </h4>

              <div className="space-y-4 flex-1 text-xs">
                <div className="flex gap-3 border-l-2 border-blue-500 pl-3">
                  <div className="flex flex-col">
                    <span className="text-slate-200 font-semibold">
                      Assigned to E. Njoroge
                    </span>
                    <span className="text-slate-400 text-[10px]">
                      08:16 AM EAT - System Dispatch
                    </span>
                  </div>
                </div>

                <div className="flex gap-3 border-l-2 border-amber-500 pl-3">
                  <div className="flex flex-col">
                    <span className="text-amber-300 font-semibold">
                      Vendor Bridge Opened
                    </span>
                    <span className="text-slate-400 text-[10px]">
                      08:18 AM EAT - Automated Telemetry Trigger
                    </span>
                  </div>
                </div>

                <div className="flex gap-3 border-l-2 border-slate-600 pl-3">
                  <div className="flex flex-col">
                    <span className="text-slate-300">
                      Investigating network route degradation at Safaricom
                      DC-02.
                    </span>
                    <span className="text-slate-500 text-[10px]">
                      08:21 AM EAT by E. Njoroge
                    </span>
                  </div>
                </div>
              </div>

              {/* Add Note Input */}
              <div className="mt-4 pt-3 border-t border-slate-700/60 flex gap-2">
                <input
                  type="text"
                  placeholder="Add resolution note or action log..."
                  className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500 flex-1 placeholder-slate-500"
                />
                <button className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-3 py-2 rounded-xl transition-all">
                  Post
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col w-full">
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
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col font-mono">
          {/* 1. Internal Navigation Bar (Settings Sections Horizontal Pill Selector) */}
          <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between border-b border-slate-700/50 pb-5 gap-4">
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {/* Active Pill: [SLA & Escalation Rules] */}
              <button className="bg-blue-600 text-white font-bold text-xs rounded-xl px-4 py-2 shadow-lg shadow-blue-600/30 flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap">
                <svg
                  className="w-3.5 h-3.5 text-blue-200"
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
                <span>SLA &amp; Escalation Rules</span>
              </button>

              {/* Inactive Pill: [Team & RBAC] */}
              <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl px-4 py-2 border border-slate-700/50 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <svg
                  className="w-3.5 h-3.5 text-slate-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
                <span>Team &amp; RBAC</span>
              </button>

              {/* Inactive Pill: [Security & CBK Audit] */}
              <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl px-4 py-2 border border-slate-700/50 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <svg
                  className="w-3.5 h-3.5 text-slate-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  />
                </svg>
                <span>Security &amp; CBK Audit</span>
              </button>

              {/* Inactive Pill: [Vendor API Integrations] */}
              <button className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl px-4 py-2 border border-slate-700/50 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <svg
                  className="w-3.5 h-3.5 text-slate-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                <span>Vendor API Integrations</span>
              </button>
            </div>

            {/* Environment Pill */}
            <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-400 bg-slate-900/60 border border-slate-700/60 px-3 py-1.5 rounded-xl whitespace-nowrap">
              <span className="text-slate-500">ENV:</span>
              <span className="text-blue-400 font-bold">
                PRODUCTION-SACCO-CLUSTER-01
              </span>
            </div>
          </div>

          {/* 2. Main Settings Grid (2 Columns with gap-8) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
            {/* LEFT COLUMN: SLA Contract Thresholds (Elevated Depth Card) */}
            <div className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col justify-between">
              <div>
                {/* Header */}
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-700/60">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shadow-sm">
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
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-wide">
                        Contractual SLA Timers
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Strict regulatory resolution countdown thresholds
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900/70 text-slate-300 border border-slate-700/60 whitespace-nowrap hidden sm:block">
                    SASRA REF: S-88
                  </span>
                </div>

                {/* Input Fields with Soft Priority Pills & Elevated Inputs */}
                <div className="space-y-4">
                  {/* Field 1: CRITICAL Priority Deadline */}
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-red-500/30 hover:border-red-500/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-1 rounded text-xs font-semibold">
                          CRITICAL
                        </span>
                        <span className="text-xs font-semibold text-slate-200">
                          Priority Deadline
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider hidden sm:block">
                        M-Pesa Core / CBS Outage
                      </span>
                    </div>
                    <div className="bg-slate-900/50 border border-slate-600/50 rounded-lg px-4 py-2.5 text-white font-medium flex items-center justify-between shadow-inner">
                      <span className="text-sm font-semibold tracking-wide text-white">
                        15 Minutes
                      </span>
                      <div className="flex items-center gap-1.5 text-slate-400 text-xs">
                        <svg
                          className="w-3.5 h-3.5 text-red-400"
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
                        <span className="text-slate-400 text-[11px]">
                          Fixed
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2">
                      Triggers immediate executive incident bridge when counter
                      exceeds 00:15:00.
                    </p>
                  </div>

                  {/* Field 2: MEDIUM Priority Deadline */}
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-amber-500/30 hover:border-amber-500/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-1 rounded text-xs font-semibold">
                          MEDIUM
                        </span>
                        <span className="text-xs font-semibold text-slate-200">
                          Priority Deadline
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider hidden sm:block">
                        Batch Sync Delays / USSD
                      </span>
                    </div>
                    <div className="bg-slate-900/50 border border-slate-600/50 rounded-lg px-4 py-2.5 text-white font-medium flex items-center justify-between shadow-inner">
                      <span className="text-sm font-semibold tracking-wide text-white">
                        02 Hours
                      </span>
                      <div className="flex items-center gap-1.5 text-slate-400 text-xs">
                        <svg
                          className="w-3.5 h-3.5 text-amber-400"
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
                        <span className="text-slate-400 text-[11px]">
                          Tier-2
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2">
                      Automated vendor ticket escalation triggers at 50%
                      threshold mark (01:00:00).
                    </p>
                  </div>

                  {/* Field 3: LOW Priority Deadline */}
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-600/40 hover:border-slate-500/60 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-slate-500/20 text-slate-300 border border-slate-500/30 px-2 py-1 rounded text-xs font-semibold">
                          LOW
                        </span>
                        <span className="text-xs font-semibold text-slate-200">
                          Priority Deadline
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider hidden sm:block">
                        Non-Blocking Reporting &amp; UI
                      </span>
                    </div>
                    <div className="bg-slate-900/50 border border-slate-600/50 rounded-lg px-4 py-2.5 text-white font-medium flex items-center justify-between shadow-inner">
                      <span className="text-sm font-semibold tracking-wide text-white">
                        12 Hours
                      </span>
                      <div className="flex items-center gap-1.5 text-slate-400 text-xs">
                        <svg
                          className="w-3.5 h-3.5 text-slate-400"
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
                        <span className="text-slate-400 text-[11px]">
                          Standard
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2">
                      General maintenance and non-financial data log review
                      timeline.
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-700/60 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  SLA Precision Clock:{" "}
                  <strong className="text-slate-200">
                    Microsecond NTP Synced
                  </strong>
                </span>
                <span className="text-emerald-400 font-bold">
                  ● Active Watchdogs (3)
                </span>
              </div>
            </div>

            {/* RIGHT COLUMN: Automated Escalation Triggers (Elevated Depth Card) */}
            <div className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col justify-between">
              <div>
                {/* Header */}
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-700/60">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-sm">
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
                          d="M13 10V3L4 14h7v7l9-11h-7z"
                        />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-wide">
                        Automated Breach Actions
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Autonomous workflow triggers and telemetry dispatch
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/50 hidden sm:block">
                    DISPATCH LIVE
                  </span>
                </div>

                {/* Toggles List with Clean Emerald Glow and White Slider Handle */}
                <div className="space-y-4">
                  {/* Toggle 1: Auto-SMS On-Call Vendor Engineer on Breach */}
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50 flex items-center justify-between group hover:border-slate-600/70 transition-all">
                    <div className="pr-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <h4 className="text-xs font-bold text-white">
                          Auto-SMS On-Call Vendor Engineer on Breach
                        </h4>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-800/40 w-max">
                          TELCO GATEWAY
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Dispatches automated critical SMS alerts to primary
                        &amp; secondary Safaricom &amp; CBS on-call engineers.
                      </p>
                    </div>
                    {/* Clean Soft Emerald Accent Toggle with white circle handle shifted right */}
                    <div className="flex items-center flex-shrink-0">
                      <div className="relative w-12 h-6 bg-emerald-500 rounded-full cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.3)] transition-all">
                        <div className="absolute right-1 top-0.5 w-5 h-5 bg-white rounded-full shadow-md flex items-center justify-center transition-all">
                          <svg
                            className="w-3 h-3 text-emerald-500"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Toggle 2: Auto-Escalate to Tier-3 Support at 50% SLA Time */}
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50 flex items-center justify-between group hover:border-slate-600/70 transition-all">
                    <div className="pr-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <h4 className="text-xs font-bold text-white">
                          Auto-Escalate to Tier-3 Support at 50% SLA Time
                        </h4>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40 w-max">
                          PRE-EMPTIVE
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Re-routes unresolved incident tickets directly to Lead
                        Systems Architects before statutory SLA breach occurs.
                      </p>
                    </div>
                    {/* Clean Soft Emerald Accent Toggle with white circle handle shifted right */}
                    <div className="flex items-center flex-shrink-0">
                      <div className="relative w-12 h-6 bg-emerald-500 rounded-full cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.3)] transition-all">
                        <div className="absolute right-1 top-0.5 w-5 h-5 bg-white rounded-full shadow-md flex items-center justify-center transition-all">
                          <svg
                            className="w-3 h-3 text-emerald-500"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Toggle 3: Log SLA Breach directly to SASRA Audit Trail */}
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50 flex items-center justify-between group hover:border-slate-600/70 transition-all">
                    <div className="pr-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <h4 className="text-xs font-bold text-white">
                          Log SLA Breach directly to SASRA Audit Trail
                        </h4>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 w-max">
                          STATUTORY
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Immutable SHA-256 cryptographic logging of breach events
                        into regulatory compliance export ledger.
                      </p>
                    </div>
                    {/* Clean Soft Emerald Accent Toggle with white circle handle shifted right */}
                    <div className="flex items-center flex-shrink-0">
                      <div className="relative w-12 h-6 bg-emerald-500 rounded-full cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.3)] transition-all">
                        <div className="absolute right-1 top-0.5 w-5 h-5 bg-white rounded-full shadow-md flex items-center justify-center transition-all">
                          <svg
                            className="w-3 h-3 text-emerald-500"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-700/60 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  SMS Gateway Health:{" "}
                  <strong className="text-emerald-400">99.98% Delivered</strong>
                </span>
                <span className="text-blue-400 font-bold">
                  Telemetry Relay: Tier-3 DC
                </span>
              </div>
            </div>
          </div>

          {/* 3. Bottom Card - Security & Access Policies (Elevated Depth Card) */}
          <div className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.08)]">
            {/* Header & Directives Info */}
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-5 mb-5 border-b border-slate-700/60 gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-sm">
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
                      d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide flex flex-col sm:flex-row sm:items-center gap-2">
                    CBK Cybersecurity Directives
                    <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-0.5 rounded-full w-max">
                      MANDATORY COMPLIANCE
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Central Bank of Kenya Prudential Guideline CBK/PG/07
                    enforcement matrices
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="text-slate-500">LAST AUDIT VERIFICATION:</span>
                <span className="text-slate-200 font-bold bg-slate-900/60 px-2.5 py-1 rounded-lg border border-slate-700/60">
                  AUG 31, 2026
                </span>
              </div>
            </div>

            {/* Settings List (3 Interactive Policy Columns/Boxes with soft status pills) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
              {/* Policy 1: Enforce Mandatory 2FA [ENABLED] */}
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-700/60 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-200">
                    Enforce Mandatory 2FA
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.3)]">
                    ENABLED
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mb-3">
                  Hardware TOTP or FIDO2 security keys enforced for all
                  engineering &amp; SACCO admin access.
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-800/80">
                  <span>Method: WebAuthn / TOTP</span>
                  <span className="text-blue-400 cursor-pointer hover:underline">
                    Configure
                  </span>
                </div>
              </div>

              {/* Policy 2: Idle Session Timeout [15 MINS] */}
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-700/60 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-200">
                    Idle Session Timeout
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    15 MINS
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mb-3">
                  Automatic credential flush and biometric re-authentication
                  when console is left inactive.
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-800/80">
                  <span>Threshold: Strict Banking</span>
                  <span className="text-blue-400 cursor-pointer hover:underline">
                    Edit Duration
                  </span>
                </div>
              </div>

              {/* Policy 3: Local IP Whitelisting [ACTIVE - KE SUBNETS ONLY] */}
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-700/60 flex flex-col justify-between hover:border-slate-600 transition-all">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-200">
                    Local IP Whitelisting
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.3)]">
                    ACTIVE - KE SUBNETS
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mb-3">
                  Geo-fenced ingress filtering limited strictly to licensed
                  Kenyan financial ISP subnets.
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-800/80">
                  <span>Subnets: 196.201.214.0/24</span>
                  <span className="text-blue-400 cursor-pointer hover:underline">
                    View CIDRs
                  </span>
                </div>
              </div>
            </div>

            {/* Action Footer: Primary button [ Save Configuration Changes ] */}
            <div className="pt-4 border-t border-slate-700/60 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <svg
                  className="w-4 h-4 text-emerald-400 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <span>
                  All changes are cryptographically hashed and signed to SASRA
                  audit logs upon commit.
                </span>
              </div>
              <div className="flex items-center gap-3 w-full md:w-auto">
                <button className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-700/60 border border-slate-700/60 transition-all cursor-pointer whitespace-nowrap">
                  Discard Revisions
                </button>
                <button className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2.5 rounded-xl font-bold text-xs shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer w-full md:w-auto whitespace-nowrap">
                  <svg
                    className="w-4 h-4 text-white"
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
                  <span>Save Configuration Changes</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Telemetry Status Line */}
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-700/40 pt-4">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>
                  CONFIG SYNC:{" "}
                  <strong className="text-slate-400">
                    CLUSTER TIER-3 NAIROBI
                  </strong>
                </span>
              </span>
              <span>
                LATENCY: <strong className="text-slate-400">12ms</strong>
              </span>
            </div>
            <div>
              <span>
                ENCRYPTION:{" "}
                <strong className="text-slate-400">AES-256 GCM</strong>
              </span>
              <span className="mx-2 text-slate-700 hidden sm:inline">|</span>
              <span className="block sm:inline mt-1 sm:mt-0">
                SASRA REGULATORY ENGINE:{" "}
                <strong className="text-emerald-400 font-bold">
                  COMPLIANT
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

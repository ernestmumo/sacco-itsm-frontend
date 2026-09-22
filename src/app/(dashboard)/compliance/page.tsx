export default function CompliancePage() {
    return (
      <div className="flex flex-col w-full">
        {/* Ambient Backdrop Glows relative to content canvas */}
        <div className="relative w-full">
          <div className="absolute -top-12 left-1/3 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none -z-10" />
          <div className="absolute top-1/2 -right-16 w-80 h-80 rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none -z-10" />
  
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
  
            <div className="relative z-10 flex flex-col gap-6">
              {/* 1. Audit Readiness Score Banner Card */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg relative overflow-hidden">
                <div className="absolute -right-20 -top-20 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
                  {/* Left Meta & Metric Area */}
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-xs font-mono uppercase tracking-wider font-semibold">
                        Q3 2026 REGULATORY COMPLIANCE
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span className="text-emerald-400 text-[11px] font-mono font-medium">
                        LIVE TELEMETRY
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 flex-shrink-0">
                        <svg
                          className="w-6 h-6"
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
                      <div className="text-3xl font-bold text-emerald-400 tracking-tight font-mono">
                        99.4%{" "}
                        <span className="text-slate-200 text-xl font-semibold">
                          AUDIT READINESS
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-300 text-xs font-mono mt-2 leading-relaxed">
                      All data localized within East Africa. Zero regulatory infractions logged for Q3.
                    </p>
                    {/* Telemetry Chips */}
                    <div className="flex flex-wrap items-center gap-2 mt-4">
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        DATA LOCALIZATION:{" "}
                        <strong className="text-white font-semibold">
                          KENYA (TIER 3 DC)
                        </strong>
                      </span>
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        ENCRYPTION:{" "}
                        <strong className="text-white font-semibold">
                          AES-256 GCM
                        </strong>
                      </span>
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        RETENTION:{" "}
                        <strong className="text-white font-semibold">
                          7 YEARS STATUTORY
                        </strong>
                      </span>
                    </div>
                  </div>
  
                  {/* Export PDF Button */}
                  <div className="flex-shrink-0 w-full lg:w-auto">
                    <button
                      className="w-full lg:w-auto bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-bold px-5 py-3.5 rounded-xl shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-400 font-mono group"
                      type="button"
                    >
                      <svg
                        className="w-4 h-4 text-blue-200 group-hover:translate-y-0.5 transition-transform"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                      <span>[ ↓ Export Full Compliance PDF ]</span>
                    </button>
                  </div>
                </div>
              </section>
  
              {/* 2. Regulatory Framework Filter Tabs & Search Bar */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 shadow-lg flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className="bg-blue-600 text-white font-medium px-4 py-2 rounded-xl text-xs shadow-md shadow-blue-600/20 font-mono transition-all"
                    type="button"
                  >
                    All Frameworks (12)
                  </button>
                  <button
                    className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50 px-4 py-2 rounded-xl text-xs font-mono transition-colors"
                    type="button"
                  >
                    SASRA Prudential Guidelines (5)
                  </button>
                  <button
                    className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50 px-4 py-2 rounded-xl text-xs font-mono transition-colors"
                    type="button"
                  >
                    CBK Cybersecurity (4)
                  </button>
                  <button
                    className="bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50 px-4 py-2 rounded-xl text-xs font-mono transition-colors"
                    type="button"
                  >
                    Data Protection Act (3)
                  </button>
                </div>
  
                {/* Search Input */}
                <div className="relative w-full md:w-72">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                    <svg
                      className="w-3.5 h-3.5"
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
                  </span>
                  <input
                    className="bg-slate-800/60 border border-slate-700/50 text-slate-200 text-xs pl-9 pr-4 py-2 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-full placeholder-slate-500 font-mono transition-all"
                    placeholder="Search framework or regulation..."
                    type="text"
                  />
                </div>
              </section>
  
              {/* 3. Compliance Logs Data Table Container */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden shadow-lg">
                <div className="overflow-x-auto">
                  <div className="min-w-[960px]">
                    {/* Table Header */}
                    <div className="uppercase text-slate-400 text-xs font-semibold tracking-wider bg-slate-900/50 border-b border-slate-700/50 py-3.5 px-5 grid grid-cols-12 gap-4 items-center font-mono select-none">
                      <div className="col-span-2">REPORT ID</div>
                      <div className="col-span-4">REGULATORY REPORT TITLE</div>
                      <div className="col-span-2">STANDARD / CLAUSE</div>
                      <div className="col-span-2">STATUS</div>
                      <div className="col-span-1">AUDIT DATE</div>
                      <div className="col-span-1 text-right">ACTION</div>
                    </div>
  
                    {/* Row 1: SASRA Quarterly Report */}
                    <div className="hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 py-4 px-5 grid grid-cols-12 gap-4 items-center text-xs font-mono">
                      <div className="col-span-2 text-slate-300 font-medium flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span>#REP-2026-Q3</span>
                      </div>
                      <div className="col-span-4 flex flex-col">
                        <span className="text-white font-medium text-sm leading-snug">
                          SASRA Quarterly Asset &amp; IT Security Report
                        </span>
                        <span className="text-slate-400 text-[11px] mt-0.5 leading-normal">
                          Quarterly mandatory filing submitted to Sacco Societies Regulatory Authority
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block w-max">
                          SASRA Sec. 42
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold px-3 py-1 rounded-full flex items-center gap-1.5 w-max">
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M5 13l4 4L19 7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.5"
                            />
                          </svg>
                          <span>VERIFIED &amp; SIGNED</span>
                        </span>
                      </div>
                      <div className="col-span-1 text-slate-400 font-mono whitespace-nowrap">
                        Sep 01, 2026
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          className="text-blue-400 hover:text-blue-300 font-medium hover:underline flex items-center justify-end gap-1 group transition-colors"
                          type="button"
                        >
                          <span>View</span>
                          <svg
                            className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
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
                        </button>
                      </div>
                    </div>
  
                    {/* Row 2: CBK Incident Log */}
                    <div className="hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 py-4 px-5 grid grid-cols-12 gap-4 items-center text-xs font-mono">
                      <div className="col-span-2 text-slate-300 font-medium flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-blue-400" />
                        <span>#REP-2026-08</span>
                      </div>
                      <div className="col-span-4 flex flex-col">
                        <span className="text-white font-medium text-sm leading-snug">
                          CBK Core Banking Uptime &amp; Incident Log
                        </span>
                        <span className="text-slate-400 text-[11px] mt-0.5 leading-normal">
                          Monthly inter-bank switch &amp; clearing SLA telemetry verification
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block w-max">
                          CBK/PG/07
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="bg-blue-500/10 border border-blue-500/30 text-blue-400 font-bold px-3 py-1 rounded-full flex items-center gap-1.5 w-max">
                          <svg
                            className="w-3.5 h-3.5"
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
                          <span>AUDIT READY</span>
                        </span>
                      </div>
                      <div className="col-span-1 text-slate-400 font-mono whitespace-nowrap">
                        Aug 31, 2026
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          className="text-blue-400 hover:text-blue-300 font-medium hover:underline flex items-center justify-end gap-1 group transition-colors"
                          type="button"
                        >
                          <span>View</span>
                          <svg
                            className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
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
                        </button>
                      </div>
                    </div>
  
                    {/* Row 3: Data Sovereignty Audit */}
                    <div className="hover:bg-slate-700/20 transition-colors py-4 px-5 grid grid-cols-12 gap-4 items-center text-xs font-mono">
                      <div className="col-span-2 text-slate-300 font-medium flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span>#REP-2026-07</span>
                      </div>
                      <div className="col-span-4 flex flex-col">
                        <span className="text-white font-medium text-sm leading-snug">
                          Data Sovereignty &amp; PII Encryption Audit
                        </span>
                        <span className="text-slate-400 text-[11px] mt-0.5 leading-normal">
                          Member biometric and financial data cryptographic storage review
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block w-max">
                          DPA 2019
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold px-3 py-1 rounded-full flex items-center gap-1.5 w-max">
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.5"
                            />
                          </svg>
                          <span>COMPLIANT</span>
                        </span>
                      </div>
                      <div className="col-span-1 text-slate-400 font-mono whitespace-nowrap">
                        Aug 15, 2026
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          className="text-blue-400 hover:text-blue-300 font-medium hover:underline flex items-center justify-end gap-1 group transition-colors"
                          type="button"
                        >
                          <span>View</span>
                          <svg
                            className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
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
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
  
                {/* 4. Bottom Status & Telemetry Strip inside table footer */}
                <div className="bg-slate-900/60 border-t border-slate-700/50 px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
                  <div className="text-slate-400 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                    <span>3 OF 12 STATUTORY FILINGS SHOWN</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400">
                    <svg
                      className="w-3.5 h-3.5 text-emerald-400 animate-spin"
                      fill="none"
                      stroke="currentColor"
                      style={{ animationDuration: "8s" }}
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                    <span>
                      AUTOMATED AUDIT SYNC:{" "}
                      <strong className="text-emerald-400 font-medium">
                        ACTIVE (RUNS EVERY 6 HOURS)
                      </strong>
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    );
  }
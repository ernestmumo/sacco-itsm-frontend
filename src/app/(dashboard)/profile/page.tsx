import Link from "next/link";

export default function ProfilePage() {
  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header / Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">My Profile</span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Agent Profile &amp; Preferences
          </h2>
          <p className="text-xs text-slate-400">
            Manage your contact endpoints and incident alert routing rules
          </p>
        </div>

        <Link
          href="/"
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
          <span>Dashboard</span>
        </Link>
      </div>

      {/* Main Content Canvas (Outer Frosted Glass Container) */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow: "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-indigo-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          
          {/* Card 1: Identity & Contact Hub */}
          <div 
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-6 shadow-lg flex flex-col md:flex-row gap-8"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            {/* Avatar & Role Section */}
            <div className="flex flex-col items-center justify-center md:border-r border-slate-700/60 md:pr-8">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-2xl shadow-lg shadow-blue-600/30 mb-4 select-none">
                AU
              </div>
              <h3 className="text-base font-bold text-white">Admin User</h3>
              <span className="text-[10px] text-blue-300 bg-blue-900/40 border border-blue-700/50 px-2.5 py-1 rounded-full mt-1.5">
                System Admin
              </span>
            </div>

            {/* Contact Information Form */}
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Email Address */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400 flex items-center justify-between">
                  Primary Email
                  <span className="text-[9px] text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg> Verified
                  </span>
                </label>
                <input 
                  type="email" 
                  defaultValue="admin@saccoconnect.co.ke"
                  className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs rounded-xl px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-all w-full"
                />
              </div>

              {/* SMS Target Number */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400 flex items-center justify-between">
                  SMS Mobile Target
                  <span className="text-[9px] text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg> Verified
                  </span>
                </label>
                <input 
                  type="tel" 
                  defaultValue="+254 712 345 678"
                  className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs rounded-xl px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-all w-full"
                />
              </div>

              {/* Agent Timezone */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Agent Timezone
                </label>
                <select className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs rounded-xl px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-all w-full">
                  <option value="EAT">Africa/Nairobi (EAT)</option>
                  <option value="UTC">Coordinated Universal Time (UTC)</option>
                </select>
              </div>

              {/* Read-Only Security MVP State */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase font-semibold text-slate-400">
                  Account Security (2FA)
                </label>
                <div className="bg-slate-900/40 border border-slate-700/30 text-slate-400 text-xs rounded-xl px-4 py-2.5 w-full flex items-center gap-2 cursor-not-allowed">
                  <svg className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  Managed globally by System Admin
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Personal Notification Routing Matrix */}
          <div 
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-6 shadow-lg flex flex-col"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <div className="mb-6">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                Personal Alert Routing Matrix
              </h3>
              <p className="text-[11px] text-slate-400 mt-1">
                Configure which communication channels trigger based on incident severity.
              </p>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[700px] border border-slate-700/60 rounded-xl overflow-hidden bg-slate-900/40">
                {/* Matrix Header */}
                <div className="grid grid-cols-12 gap-4 px-5 py-3 border-b border-slate-700/60 bg-slate-800/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <div className="col-span-3">INCIDENT SEVERITY</div>
                  <div className="col-span-3 text-center">IN-APP PUSH</div>
                  <div className="col-span-3 text-center">EMAIL NOTIFICATION</div>
                  <div className="col-span-3 text-center">SMS GATEWAY</div>
                </div>

                {/* Critical Row */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/40 items-center hover:bg-slate-800/30 transition-colors">
                  <div className="col-span-3 flex items-center gap-2">
                    <span className="bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                      CRITICAL
                    </span>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] opacity-50 cursor-not-allowed">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] opacity-50 cursor-not-allowed">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] cursor-pointer hover:ring-2 ring-emerald-500/30 transition-all">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                </div>

                {/* High Row */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/40 items-center hover:bg-slate-800/30 transition-colors">
                  <div className="col-span-3 flex items-center gap-2">
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                      HIGH
                    </span>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] cursor-pointer hover:ring-2 ring-emerald-500/30 transition-all">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] cursor-pointer hover:ring-2 ring-emerald-500/30 transition-all">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-slate-700 rounded-full cursor-pointer hover:ring-2 ring-slate-600 transition-all">
                      <div className="absolute left-1 top-0.5 w-4 h-4 bg-slate-400 rounded-full shadow-sm" />
                    </div>
                  </div>
                </div>

                {/* Medium Row */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/40 items-center hover:bg-slate-800/30 transition-colors">
                  <div className="col-span-3 flex items-center gap-2">
                    <span className="bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                      MEDIUM
                    </span>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] cursor-pointer hover:ring-2 ring-emerald-500/30 transition-all">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] cursor-pointer hover:ring-2 ring-emerald-500/30 transition-all">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-slate-700 rounded-full cursor-pointer hover:ring-2 ring-slate-600 transition-all">
                      <div className="absolute left-1 top-0.5 w-4 h-4 bg-slate-400 rounded-full shadow-sm" />
                    </div>
                  </div>
                </div>

                {/* Low Row */}
                <div className="grid grid-cols-12 gap-4 px-5 py-4 items-center hover:bg-slate-800/30 transition-colors">
                  <div className="col-span-3 flex items-center gap-2">
                    <span className="bg-slate-700/50 text-slate-300 border border-slate-600/50 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                      LOW
                    </span>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-slate-700 rounded-full cursor-pointer hover:ring-2 ring-slate-600 transition-all">
                      <div className="absolute left-1 top-0.5 w-4 h-4 bg-slate-400 rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)] cursor-pointer hover:ring-2 ring-emerald-500/30 transition-all">
                      <div className="absolute right-1 top-0.5 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-10 h-5 bg-slate-700 rounded-full cursor-pointer hover:ring-2 ring-slate-600 transition-all">
                      <div className="absolute left-1 top-0.5 w-4 h-4 bg-slate-400 rounded-full shadow-sm" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Matrix Footer Note & Action */}
            <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-[10px] text-slate-500 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Critical push and email alerts are locked to &apos;ON&apos; by global system policy.
              </span>
              <button className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg shadow-blue-600/30 transition-all w-full sm:w-auto">
                Save Profile Preferences
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
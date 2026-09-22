"use client";

export default function LoginPage() {
  return (
    <main className="w-full min-h-screen flex items-center justify-center p-6 bg-[#0d1321] text-[#dde2f6]">
      <div className="flex flex-col w-full h-[calc(100vh-4rem)] max-w-7xl mx-auto overflow-hidden rounded-xl shadow-2xl bg-[#080e1c]">
        <div className="flex flex-col lg:flex-row w-full h-full">
          {/* Left Side: 40% Width (Mesh Gradient & Brand Identity) */}
          <div className="relative w-full lg:w-[40%] h-64 lg:h-full bg-[#191f2e] flex flex-col justify-between p-8 lg:p-12 overflow-hidden">
            {/* Background Mesh & Circuit Pattern Simulation */}
            <div className="absolute inset-0 bg-gradient-to-br from-[#0A1128] via-[#1E293B] to-[#0d1321] opacity-90 z-0"></div>
            <div className="absolute inset-0 bg-[radial-gradient(#2563EB_1px,transparent_1px)] [background-size:16px_16px] opacity-10 z-0"></div>
            
            {/* Ambient Glow */}
            <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl z-0 pointer-events-none"></div>

            {/* Top Branding */}
            <div className="relative z-10 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#242a39] flex items-center justify-center p-2 shadow-inner">
                <img
                  className="w-full h-full object-contain"
                  alt="SACCO Connect Logo"
                  src="https://lh3.googleusercontent.com/aida/AEtjO1XyGXZQWbag-9Cgn-WEDHxrhNJlNILFM1I8Xe0OJaS1n6gse-zoVxNMDGh8no4RYBY4LAQO8ZnqCe57y-axpIHbmu1MvHwWOa0J2hqIUjDAziIxmT_l5A5ax93FaYEuiJq08efeof-AgyYAnEkfYFYYFwY-rlAYGsCHUhJXFoT-XSJK6vVM5y7euw0slWj-t4OYnrsTv_-GdfJOsEv4j-fIc3J7IjGTuMfduDU_aYmQ"
                />
              </div>
              <span className="text-lg font-semibold tracking-wider text-[#dde2f6]">SACCO Connect</span>
            </div>

            {/* Center Content / Mission */}
            <div className="relative z-10 my-auto py-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#242a39]/80 text-[#b4c5ff] mb-6 text-xs border border-[#434655]/30">
                <span className="text-emerald-500">●</span> ALL SYSTEMS OPERATIONAL
              </div>
              <h1 className="text-3xl font-bold text-[#dde2f6] mb-4">Enterprise ITSM &amp; SLA Tracking</h1>
              <p className="text-sm text-[#8d90a0] max-w-sm">
                High-throughput telemetry, automated incident response, and rigorous SLA compliance monitoring for mission-critical operations.
              </p>
            </div>

            {/* Bottom Security Badge */}
            <div className="relative z-10 pt-4 flex items-center gap-3 text-[#8d90a0] text-xs">
              <span className="material-symbols-outlined text-[#b4c5ff] text-base">verified_user</span>
              <span>SECURE TLS 1.3 // ISO-27001 COMPLIANT</span>
            </div>
          </div>

          {/* Right Side: 60% Width (Login Form) */}
          <div className="w-full lg:w-[60%] h-full bg-[#080e1c] flex flex-col justify-center items-center p-8 lg:p-16 overflow-y-auto">
            <div className="w-full max-w-md mx-auto bg-[#191f2e]/80 border border-white/10 rounded-xl p-8 shadow-2xl border-t-2 border-t-emerald-500">
              {/* Header */}
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-[#dde2f6] mb-2">Welcome back</h2>
                <p className="text-sm text-[#8d90a0]">Enter your credentials to access the enterprise console</p>
              </div>

              {/* Form */}
              <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
                {/* Workspace ID */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#dde2f6]">Workspace ID</label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8d90a0] text-base">domain</span>
                    <input
                      className="w-full bg-[#242a39] text-[#dde2f6] text-sm px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10"
                      placeholder="e.g. acme-corp"
                      type="text"
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#dde2f6]">Email Address</label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8d90a0] text-base">mail</span>
                    <input
                      className="w-full bg-[#242a39] text-[#dde2f6] text-sm px-4 py-3 rounded-lg border border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/25 transition-all placeholder:text-[#8d90a0]/50 pl-10"
                      placeholder="name@company.com"
                      type="email"
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-[#dde2f6]">Password</label>
                    <a className="text-xs text-[#b4c5ff] hover:underline" href="#">Forgot password?</a>
                  </div>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8d90a0] text-base">lock</span>
                    <input
                      className="w-full bg-[#242a39] text-[#dde2f6] text-sm px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10 pr-16"
                      placeholder="••••••••••••"
                      type="password"
                    />
                    <button className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#b4c5ff] hover:underline font-semibold" type="button">SHOW</button>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  className="w-full bg-[#2563eb] hover:bg-blue-600 text-white text-sm font-medium py-3.5 px-4 rounded-lg shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center gap-2 mt-2"
                  type="submit"
                >
                  <span>Sign In</span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>

                <div className="relative flex py-2 items-center">
                  <div className="flex-grow border-t border-[#434655]/30"></div>
                  <span className="flex-shrink mx-4 text-xs text-[#8d90a0]">OR</span>
                  <div className="flex-grow border-t border-[#434655]/30"></div>
                </div>

                <button
                  className="w-full bg-[#242a39] hover:bg-[#2f3544] text-[#dde2f6] text-sm font-medium py-3.5 px-4 rounded-lg border border-[#434655]/30 transition-all flex items-center justify-center gap-2"
                  type="button"
                >
                  <span className="material-symbols-outlined text-sm">vpn_key</span>
                  <span>Sign in with Enterprise SSO</span>
                </button>
              </form>

              {/* Footer Note */}
              <div className="mt-8 pt-6 border-t border-[#434655]/20 text-center">
                <p className="text-xs text-[#8d90a0]">Protected by Enterprise SSO and Multi-Factor Authentication.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
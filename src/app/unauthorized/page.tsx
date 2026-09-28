import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-[#0d1321] text-[#dde2f6] flex flex-col items-center justify-center font-mono" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <div className="max-w-md w-full bg-[#080e1c] p-8 rounded-xl border border-red-500/20 shadow-2xl text-center">
        <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold mb-4 tracking-wider">SECURITY CLEARANCE DENIED</h1>
        <p className="text-[#8d90a0] mb-8 text-[13px] leading-relaxed">
          Your current Role-Based Access Control (RBAC) level does not permit entry into this zone. This incident has been logged.
        </p>
        <Link 
          href="/"
          className="inline-flex items-center gap-2 bg-[#242a39] hover:bg-[#2f3544] text-[#dde2f6] px-6 py-3 rounded-lg border border-[#434655]/30 transition-all font-semibold tracking-wider text-[12px]"
        >
          <span>Return to Dashboard</span>
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
             <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
          </svg>
        </Link>
      </div>
    </div>
  );
}

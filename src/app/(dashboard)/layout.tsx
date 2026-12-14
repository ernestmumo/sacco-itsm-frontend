import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import CronSimulator from "@/components/CronSimulator";
import { prisma } from "@/lib/prisma";
import { Toaster } from "react-hot-toast";
import { requireTenantPageSession } from "@/lib/tenant";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Defense-in-Depth Server Check: verifies ADMIN role, saccoId, and active SACCO workspace
  const tenant = await requireTenantPageSession("ADMIN");

  return (
    <div className="h-screen bg-slate-50 font-mono relative text-slate-800 antialiased selection:bg-blue-500 selection:text-white flex flex-col lg:flex-row overflow-hidden">
      <CronSimulator />
      {/* Toast Notification Provider */}
      <Toaster 
        position="top-right" 
        toastOptions={{ 
          style: { 
            background: '#1e293b', 
            color: '#f8fafc', 
            border: '1px solid #334155',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '13px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
          } 
        }} 
      />

      {/* Ambient Background Blur Orbs */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-blue-400/20 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-[600px] h-[600px] rounded-full bg-emerald-400/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-[650px] h-[650px] rounded-full bg-indigo-400/10 blur-[140px] pointer-events-none" />
      </div>

      {/* Floating Sidebar */}
      <Sidebar
        saccoName={tenant.saccoName}
        saccoSlug={tenant.saccoSlug}
        userName={tenant.name}
        userRole={tenant.role}
      />

      {/* Right Column Canvas */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto relative z-10 no-scrollbar">
        <Header
          vendors={await prisma.vendor.findMany({ select: { id: true, name: true } })}
          saccoName={tenant.saccoName}
          saccoSlug={tenant.saccoSlug}
        />

        {/* Main Canvas Area */}
        <main className="p-4 sm:p-6 sm:pr-8 relative z-10 flex-1 flex flex-col">
          <div className="flex-1 w-full bg-[#0f1422]/90 backdrop-blur-2xl border border-slate-700/50 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden flex flex-col">
            {/* Ambient Glowing Blur Orb for Glass Refraction */}
            <div className="absolute w-[500px] h-[500px] bg-blue-600/10 blur-[120px] pointer-events-none rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            
            <div className="relative z-10 flex-1 flex flex-col w-full overflow-x-hidden no-scrollbar">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

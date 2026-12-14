import MemberSidebar from "@/components/MemberSidebar";
import { Toaster } from "react-hot-toast";
import { requireTenantPageSession } from "@/lib/tenant";

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tenant = await requireTenantPageSession("MEMBER");
  return (
    <div className="min-h-screen bg-slate-50 font-mono relative overflow-x-hidden text-slate-800 antialiased selection:bg-blue-500 selection:text-white">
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

      {/* Floating Shell Components */}
      <MemberSidebar
        saccoName={tenant.saccoName}
        saccoSlug={tenant.saccoSlug}
        userName={tenant.name}
      />

      {/* Main Canvas Area */}
      <main className="mt-20 md:mt-8 ml-[288px] mr-4 mb-4 relative z-10 flex flex-col min-h-[calc(100vh-2.5rem)]">
        <div className="w-full flex-1 bg-slate-900/40 backdrop-blur-xl border border-slate-700/40 rounded-3xl p-6 shadow-2xl relative overflow-hidden flex flex-col">
          {/* Ambient Glowing Blur Orb for Glass Refraction */}
          <div className="absolute w-96 h-96 bg-blue-600/10 blur-[100px] pointer-events-none rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          
          <div className="relative z-10 w-full flex-1 flex flex-col">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

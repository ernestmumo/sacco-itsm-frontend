import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { prisma } from "@/lib/prisma";
import { Toaster } from "react-hot-toast";


export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 font-mono relative overflow-x-hidden text-slate-800 antialiased selection:bg-blue-500 selection:text-white">
      {/* Toast Notification Provider */}
      <Toaster position="top-right" toastOptions={{ style: { background: '#1e293b', color: '#fff' } }} />

      {/* Ambient Background Blur Orbs */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-blue-400/20 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-[600px] h-[600px] rounded-full bg-emerald-400/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-[650px] h-[650px] rounded-full bg-indigo-400/10 blur-[140px] pointer-events-none" />
      </div>

      {/* Floating Shell Components */}
      <Sidebar />
      <Header vendors={await prisma.vendor.findMany({ select: { id: true, name: true } })} />


      {/* Main Canvas Area */}
      <main className="mt-28 ml-[288px] mr-4 mb-4 relative z-10">
        {children}
      </main>
    </div>
  );
}

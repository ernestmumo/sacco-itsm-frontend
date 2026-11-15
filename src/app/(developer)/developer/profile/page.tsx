import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import SignOutButton from "./SignOutButton";

export default async function DeveloperProfilePage() {
  const session = await getServerSession(devAuthOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch directly from DB to ensure data is perfectly in sync
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      employeeId: true,
      // Intentionally omitting phoneNumber
    }
  });

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto space-y-6 font-mono p-8">
      
      {/* Header section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Developer Profile</h1>
          <p className="text-sm text-slate-400 mt-1">Manage your credentials and active portal session.</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-slate-800/60 backdrop-blur-md border border-slate-700/50 rounded-3xl p-8 shadow-xl flex flex-col">
        
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-700/50">
          <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center font-bold text-4xl shadow-[0_0_15px_rgba(124,58,237,0.5)] select-none">
            {user.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h2 className="text-3xl font-bold text-white tracking-tight">{user.name}</h2>
            <div className="flex items-center gap-3 mt-2">
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-violet-500/10 text-violet-400 border-violet-500/20 uppercase tracking-wide">
                {user.role} PRIVILEGES
              </span>
              <span className="text-xs text-slate-500">{user.id}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase mb-1 tracking-wider">Email Address</p>
            <p className="text-slate-200 text-lg font-medium">{user.email}</p>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 uppercase mb-1 tracking-wider">Employee ID</p>
            <p className="text-slate-200 text-lg font-medium">{user.employeeId || "Not configured"}</p>
          </div>
        </div>

        {/* Sign out section */}
        <div className="mt-12 pt-8 border-t border-slate-700/50">
          <p className="text-sm text-slate-400 mb-4">Securely terminate your current session on this device.</p>
          <SignOutButton />
        </div>

      </div>
    </div>
  );
}

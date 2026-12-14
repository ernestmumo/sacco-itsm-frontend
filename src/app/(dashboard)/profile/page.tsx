export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import { getStellarAccountUrl, shortenPublicKey } from "@/lib/utils";
import { redirect } from "next/navigation";
import SignOutButton from "./SignOutButton";

export default async function AdminProfilePage() {
  const tenant = await requireTenantPageSession("ADMIN");

  // Fetch directly from DB to ensure employeeId and profile details are in sync
  const user = await prisma.user.findUnique({
    where: { id: tenant.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      role: true,
      employeeId: true,
    },
  });

  if (!user) {
    redirect("/login?error=unauthorized_admin");
  }

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto space-y-6 font-mono p-6">
      
      {/* Header section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">System Profile</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your {tenant.saccoName} administrator credentials and active session.
          </p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-md border border-slate-200 dark:border-slate-600/30 rounded-3xl p-8 shadow-[0_8px_30px_rgb(0,0,0,0.06)] dark:shadow-lg flex flex-col">
        
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-200 dark:border-slate-700/50">
          <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-4xl shadow-md select-none">
            {user.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">{user.name}</h2>
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 uppercase tracking-wide">
                {user.role} PRIVILEGES
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full border bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30 uppercase tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                {tenant.saccoName}
              </span>
              <span className="text-xs text-slate-500">{user.id}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">Email Address</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium">{user.email}</p>
          </div>
          
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">Phone Number</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium">{user.phoneNumber || "Not configured"}</p>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">Employee ID</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium">{user.employeeId || "Not configured"}</p>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1 tracking-wider">SACCO Workspace</p>
            <p className="text-slate-900 dark:text-slate-200 text-lg font-medium flex items-center gap-2">
              <span>{tenant.saccoName}</span>
              <span className="text-xs text-slate-400 font-mono">({tenant.saccoSlug})</span>
            </p>
          </div>
        </div>

        {/* Read-Only SACCO Treasury Settlement Account Card */}
        <div className="mt-8 bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
              SACCO Treasury Settlement Account (Stellar Testnet)
            </span>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider bg-emerald-500/15 border-emerald-500/30 text-emerald-300">
              Custodial Vault Active
            </span>
          </div>

          <div className="bg-slate-900/70 border border-slate-700/70 rounded-xl p-3 font-mono text-xs text-slate-200 break-all select-all">
            {tenant.treasuryPublicKey}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-400 font-mono">
              Treasury Key: {shortenPublicKey(tenant.treasuryPublicKey)}
            </span>
            <a
              href={getStellarAccountUrl(tenant.treasuryPublicKey)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition-colors"
            >
              View Treasury on Stellar.Expert ↗
            </a>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-slate-700/40">
            All member deposits, loan disbursements, and administrative dispute refunds for{" "}
            <strong className="text-slate-300">{tenant.saccoName}</strong> settle atomically against this isolated Stellar Treasury account.
          </p>
        </div>

        {/* Sign out section */}
        <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-700/50">
          <p className="text-sm text-slate-500 mb-2">Securely terminate your current session on this device.</p>
          <SignOutButton />
        </div>

      </div>
    </div>
  );
}
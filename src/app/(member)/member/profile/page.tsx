export const dynamic = "force-dynamic";

import { ensureMemberOnChainWallet } from "@/lib/member-wallet";
import { requireTenantPageSession } from "@/lib/tenant";
import { getStellarAccountUrl, shortenPublicKey } from "@/lib/utils";
import {
  CopyStellarKeyButton,
  MemberSignOutButton,
} from "./MemberProfileActions";

export default async function MemberProfilePage() {
  const tenant = await requireTenantPageSession("MEMBER");
  const wallet = await ensureMemberOnChainWallet(tenant.userId);

  const nameParts = tenant.name.trim().split(/\s+/);
  const initials =
    nameParts.length > 1
      ? `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase()
      : tenant.name.substring(0, 2).toUpperCase();

  return (
    <div className="w-full max-w-2xl mx-auto py-8">
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-8 shadow-xl">
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-700/50">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-3xl shadow-lg select-none">
            {initials}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {tenant.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="text-xs font-semibold text-blue-300 bg-blue-500/10 border border-blue-500/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                {tenant.role}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {tenant.saccoName}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-6 mb-8">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Email Address
            </label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium">
              {tenant.email}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Registered Phone Number
            </label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium">
              {tenant.phoneNumber || "Not provided"}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              SACCO Workspace
            </label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium flex items-center justify-between gap-2">
              <span>{tenant.saccoName}</span>
              <span className="text-xs text-slate-400 font-mono">
                {tenant.saccoSlug}
              </span>
            </div>
          </div>

          {/* Read-Only Custodial Stellar Settlement Account Card */}
          <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                  Stellar Settlement Account (Custodial)
                </span>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                  wallet.stellarAccountActive
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                    : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                }`}
              >
                {wallet.stellarAccountActive
                  ? "Active on Testnet"
                  : "Pending Activation"}
              </span>
            </div>

            <div className="bg-slate-900/70 border border-slate-700/70 rounded-xl p-3 font-mono text-xs text-slate-200 break-all select-all">
              {wallet.stellarPublicKey}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-400 font-mono">
                Account: {shortenPublicKey(wallet.stellarPublicKey)}
              </span>
              <div className="flex items-center gap-2">
                <CopyStellarKeyButton publicKey={wallet.stellarPublicKey} />
                <a
                  href={getStellarAccountUrl(wallet.stellarPublicKey)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition-colors"
                >
                  View on Stellar.Expert ↗
                </a>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-slate-700/40">
              Your settlement account is securely custodied by{" "}
              <strong className="text-slate-300">{tenant.saccoName}</strong>.
              Your public key is safe to share or inspect on the Stellar public
              ledger; signing keys never leave the server vault.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <MemberSignOutButton />
        </div>
      </div>
    </div>
  );
}

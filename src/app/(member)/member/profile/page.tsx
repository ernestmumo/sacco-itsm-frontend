"use client";

import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function MemberProfilePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    await signOut({ callbackUrl: "/login" });
  };

  if (status === "loading") {
    return <div className="p-8 text-white">Loading profile...</div>;
  }

  if (!session?.user) {
    return <div className="p-8 text-red-400">Please log in to view this page.</div>;
  }

  const user = session.user as any;

  return (
    <div className="w-full max-w-2xl mx-auto py-8">
      <div className="bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-8 shadow-xl">
        <div className="flex items-center gap-6 mb-8 pb-8 border-b border-slate-700/50">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-3xl shadow-lg select-none">
            {user.name?.substring(0, 2).toUpperCase() || "GU"}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">{user.name || "Guest User"}</h1>
            <p className="text-slate-400 font-medium">{user.role}</p>
          </div>
        </div>

        <div className="space-y-6 mb-10">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Email Address</label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium">
              {user.email}
            </div>
          </div>
          
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Registered Phone Number</label>
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl py-3 px-4 text-white font-medium">
              {user.phoneNumber || "Not provided"}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleSignOut}
            disabled={isLoggingOut}
            className="flex items-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-bold py-3 px-6 rounded-xl transition-colors border border-red-500/20 hover:border-red-500/40 disabled:opacity-50"
          >
            {isLoggingOut ? (
              "Signing out..."
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
                Sign Out
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";

export default function SignOutButton() {
  return (
    <button 
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="mt-6 bg-slate-800 hover:bg-red-600 border border-slate-700 hover:border-red-500 text-slate-300 hover:text-white px-6 py-3 rounded-xl font-bold flex items-center gap-3 transition-all shadow-lg w-fit"
    >
      <LogOut className="w-5 h-5" />
      Secure Sign Out
    </button>
  );
}

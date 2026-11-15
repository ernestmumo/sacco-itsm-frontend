"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";


export function SimulateFailureButton() {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const handleSimulate = async () => {
    setIsPending(true);
    try {
      const res = await fetch("/api/debug/simulate-failure", { method: "POST" });
      if (res.ok) {
        router.refresh(); // Refresh the ledger immediately
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsPending(false);
    }
  };

  if (process.env.NODE_ENV === "production") return null;

  return (
    <button
      onClick={handleSimulate}
      disabled={isPending}
      className="mt-4 text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 px-4 py-2 rounded-lg hover:bg-rose-500/20 transition-all disabled:opacity-50 flex items-center gap-2"
    >
      <span>⚡</span> Simulate FAILED Transactions
    </button>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

export function SimulateFailureButton() {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const handleSimulate = async () => {
    setIsPending(true);
    const toastId = toast.loading(
      "Submitting over-balance tx to Stellar Horizon Testnet..."
    );

    try {
      const res = await fetch("/api/debug/simulate-failure", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        diagnostics?: {
          txResultCode?: string;
          opResultCodes?: string[];
        };
      };

      if (!res.ok) {
        toast.error(data.error || "Chaos simulation failed.", { id: toastId });
        return;
      }

      const txCode = data.diagnostics?.txResultCode || "tx_failed";
      const opCodes = Array.isArray(data.diagnostics?.opResultCodes)
        ? data.diagnostics.opResultCodes.join(", ")
        : "";
      const detail = opCodes ? `${txCode} • ${opCodes}` : txCode;

      toast.success(`Horizon rejected chaos tx (${detail}). Logged for triage.`, {
        id: toastId,
        duration: 5000,
      });
      router.refresh();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Chaos simulation failed.";
      toast.error(message, { id: toastId });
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
      {isPending ? (
        <>
          <svg
            className="animate-spin h-3.5 w-3.5 text-rose-400"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          <span>Submitting Horizon Chaos Tx...</span>
        </>
      ) : (
        <>
          <span>⚡</span>
          <span>Simulate Horizon Chaos Failure</span>
        </>
      )}
    </button>
  );
}

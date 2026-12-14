"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { formatKsh, shortenPublicKey } from "@/lib/utils";

interface ReconciliationPayload {
  scope: "MEMBER" | "TREASURY";
  targetLabel: string;
  publicKey: string | null;
  explorerUrl: string | null;
  horizonUrl: string | null;
  dbWithdrawableBalance: number | null;
  onChainKesBalance: number | null;
  onChainXlmBalance: number | null;
  accountExists: boolean;
  hasKesTrustline: boolean;
  deltaKes: number | null;
  status: "MATCHED" | "DRIFT" | "UNPROVISIONED";
  checkedAt: string;
}

export default function BalanceReconcilerCard({
  ticketId,
}: {
  ticketId: string;
}) {
  const [data, setData] = useState<ReconciliationPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchInitial() {
      try {
        const res = await fetch(
          `/api/dev/reconcile-balance?ticketId=${encodeURIComponent(ticketId)}`,
          { cache: "no-store" }
        );
        const payload = (await res.json().catch(() => ({}))) as
          | ReconciliationPayload
          | { error?: string };

        if (cancelled) return;

        if (!res.ok) {
          setError(
            "error" in payload && typeof payload.error === "string"
              ? payload.error
              : `Horizon reconciliation failed (${res.status})`
          );
          setData(null);
        } else {
          setData(payload as ReconciliationPayload);
          setError(null);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to contact balance reconciliation endpoint."
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchInitial();

    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  const handleManualReverify = async () => {
    setIsRefreshing(true);
    setError(null);
    const toastId = toast.loading("Querying live Stellar Horizon Testnet...");

    try {
      const res = await fetch(
        `/api/dev/reconcile-balance?ticketId=${encodeURIComponent(ticketId)}`,
        { cache: "no-store" }
      );
      const payload = (await res.json().catch(() => ({}))) as
        | ReconciliationPayload
        | { error?: string };

      if (!res.ok) {
        const message =
          "error" in payload && typeof payload.error === "string"
            ? payload.error
            : `Horizon reconciliation failed (${res.status})`;
        setError(message);
        toast.error(message, { id: toastId });
        return;
      }

      const reconciled = payload as ReconciliationPayload;
      setData(reconciled);
      toast.success(
        reconciled.status === "MATCHED"
          ? "Live Horizon verification: MATCHED ✓"
          : reconciled.status === "DRIFT"
            ? "Live Horizon verification: DRIFT DETECTED"
            : "Wallet not yet provisioned on-chain",
        { id: toastId }
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to reach Stellar Horizon Testnet.";
      setError(message);
      toast.error(message, { id: toastId });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyKey = async (publicKey: string) => {
    try {
      await navigator.clipboard.writeText(publicKey);
      toast.success("Public key copied");
    } catch {
      toast.error("Failed to copy public key");
    }
  };

  const renderStatusPill = () => {
    if (isLoading) {
      return (
        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-700/60 border border-slate-600/50 text-slate-300 uppercase tracking-wider">
          Querying Horizon...
        </span>
      );
    }
    if (error || !data) {
      return (
        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-300 uppercase tracking-wider">
          Horizon Unavailable
        </span>
      );
    }
    if (data.status === "MATCHED") {
      return (
        <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 uppercase tracking-wider shadow-[0_0_12px_rgba(16,185,129,0.2)]">
          MATCHED ✓
        </span>
      );
    }
    if (data.status === "DRIFT") {
      return (
        <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-red-500/20 border border-red-400/40 text-red-300 uppercase tracking-wider animate-pulse">
          DRIFT DETECTED
        </span>
      );
    }
    return (
      <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 uppercase tracking-wider">
        UNPROVISIONED
      </span>
    );
  };

  return (
    <div
      className="bg-slate-800/70 backdrop-blur-md border border-indigo-500/30 rounded-2xl p-5 shadow-lg space-y-4"
      style={{
        boxShadow:
          "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
      }}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700/60 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-400" />
              Live On-Chain Balance Reconciler
            </h4>
            {renderStatusPill()}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {data
              ? data.scope === "MEMBER"
                ? `PostgreSQL FOSA vs Live Stellar Horizon Testnet • ${data.targetLabel}`
                : `SACCO Treasury Live On-Chain Liquidity • ${data.targetLabel}`
              : "Verifying PostgreSQL ledger parity against Stellar Horizon Testnet"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualReverify}
          disabled={isLoading || isRefreshing}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <span className={isRefreshing ? "animate-spin inline-block" : ""}>
            ↻
          </span>
          {isRefreshing ? "Verifying..." : "Re-Verify Live on Horizon"}
        </button>
      </div>

      {/* Body */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
          <div className="h-20 rounded-xl bg-slate-900/60 border border-slate-700/50" />
          <div className="h-20 rounded-xl bg-slate-900/60 border border-slate-700/50" />
          <div className="h-20 rounded-xl bg-slate-900/60 border border-slate-700/50" />
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-xs text-red-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleManualReverify}
            className="text-red-200 underline hover:text-white shrink-0 font-semibold"
          >
            Retry
          </button>
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.scope === "MEMBER" ? (
              <>
                <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    PostgreSQL FOSA (DB)
                  </p>
                  <p className="text-xl font-bold text-white mt-1">
                    {formatKsh(data.dbWithdrawableBalance ?? 0)}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    MemberWallet.withdrawableBalance
                  </p>
                </div>

                <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                    Live Horizon On-Chain KES
                  </p>
                  <p className="text-xl font-bold text-indigo-200 mt-1">
                    {data.onChainKesBalance !== null
                      ? formatKsh(data.onChainKesBalance)
                      : "N/A"}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Delta:{" "}
                    <span
                      className={
                        data.status === "MATCHED"
                          ? "text-emerald-400 font-bold"
                          : "text-red-400 font-bold"
                      }
                    >
                      {data.deltaKes !== null
                        ? `${data.deltaKes >= 0 ? "+" : ""}${data.deltaKes.toFixed(2)} KES`
                        : "—"}
                    </span>
                  </p>
                </div>
              </>
            ) : (
              <div className="md:col-span-2 bg-slate-900/60 border border-slate-700/60 rounded-xl p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                  SACCO Treasury Live On-Chain KES
                </p>
                <p className="text-xl font-bold text-indigo-200 mt-1">
                  {data.onChainKesBalance !== null
                    ? formatKsh(data.onChainKesBalance)
                    : "N/A"}
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Pure infrastructure / vendor ticket — reconciling tenant
                  Treasury liquidity directly on Horizon.
                </p>
              </div>
            )}

            <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                On-Chain XLM Reserve &amp; Trustline
              </p>
              <p className="text-xl font-bold text-slate-100 mt-1">
                {data.onChainXlmBalance !== null
                  ? `${data.onChainXlmBalance.toFixed(2)} XLM`
                  : "N/A"}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                    data.hasKesTrustline
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-red-500/10 border-red-500/30 text-red-300"
                  }`}
                >
                  {data.hasKesTrustline
                    ? "KES Trustline Active"
                    : "No KES Trustline"}
                </span>
              </div>
            </div>
          </div>

          {/* Public Key + Explorer Links Footer */}
          {data.publicKey && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-700/50 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400 text-[11px]">Account:</span>
                <code
                  title={data.publicKey}
                  className="bg-slate-900/80 border border-slate-700/70 px-2.5 py-1 rounded-lg text-slate-200 font-mono text-[11px] select-all"
                >
                  {shortenPublicKey(data.publicKey, 8, 6)}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyKey(data.publicKey!)}
                  className="text-[11px] text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 rounded-lg transition-colors"
                >
                  Copy
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {data.explorerUrl && (
                  <a
                    href={data.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-300 hover:text-white text-[11px] font-semibold transition-colors"
                  >
                    Stellar.Expert ↗
                  </a>
                )}
                {data.horizonUrl && (
                  <a
                    href={data.horizonUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-200 hover:text-white text-[11px] font-semibold transition-colors"
                  >
                    Horizon JSON ↗
                  </a>
                )}
                <span className="text-[10px] text-slate-500 ml-1">
                  Checked{" "}
                  {new Date(data.checkedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

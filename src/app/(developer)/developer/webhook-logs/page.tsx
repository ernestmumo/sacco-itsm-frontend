export const dynamic = "force-dynamic";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import Link from "next/link";

type WebhookLogWithVendor = {
  id: string;
  timestamp: Date;
  eventType: string;
  targetEndpoint: string;
  payload: Prisma.JsonValue;
  errorMessage: string;
  statusCode: string | null;
  resolved: boolean;
  vendor: { id: string; name: string };
};

function parsePayloadObject(raw: Prisma.JsonValue): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

// ─── Helper: HTTP Status Color ─────────────────────────────────────────────────
// This helper maps an HTTP status code string to a Tailwind color class.
// 2xx = success (green), 4xx = client error (amber), 5xx = server error (red),
// null/unknown = neutral grey.
function getStatusColor(code: string | null): string {
  if (!code) return "bg-slate-700 text-slate-300";
  const num = parseInt(code);
  if (num >= 200 && num < 300) return "bg-emerald-500/20 text-emerald-400";
  if (num >= 400 && num < 500) return "bg-amber-500/20 text-amber-400";
  if (num >= 500) return "bg-red-500/20 text-red-400";
  return "bg-slate-700 text-slate-300";
}

function getIntegrationStatus(logs: { statusCode: number }[]) {
  if (logs.length === 0) return { label: "NO DATA" };
  const recent = logs.slice(0, 10);
  const failures = recent.filter((l) => l.statusCode >= 400).length;
  const failureRate = failures / recent.length;

  if (failureRate === 0)  return { label: "OPERATIONAL" };
  if (failureRate < 0.3) return { label: "DEGRADED" };
  return                        { label: "OUTAGE" };
}

// ─── The Page (Server Component) ──────────────────────────────────────────────
// This page accepts a special "searchParams" prop from Next.js.
// When a developer visits /developer/webhook-logs?vendor=abc123&resolved=false,
// Next.js automatically parses the URL query string and passes it into the page
// as { vendor: "abc123", resolved: "false" } — ready to use with zero parsing
// code on our end.
export default async function WebhookLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ vendor?: string; resolved?: string }>;
}) {
  const tenant = await requireTenantPageSession("DEVELOPER");
  const unwrappedSearchParams = await searchParams;
  const vendorFilter = unwrappedSearchParams.vendor || undefined;
  const resolvedFilter =
    unwrappedSearchParams.resolved === "true"
      ? true
      : unwrappedSearchParams.resolved === "false"
      ? false
      : undefined;

  // ── Parallel Data Fetching (Tenant-Scoped) ──────────────────────────────────
  const [webhookLogs, vendors, selectedVendorTelemetry] = await Promise.all([
    prisma.webhookLog.findMany({
      where: {
        AND: [
          {
            OR: [{ saccoId: tenant.saccoId }, { saccoId: null }],
          },
        ],
        vendorId: vendorFilter,
        resolved: resolvedFilter,
      },
      include: {
        vendor: { select: { id: true, name: true } },
      },
      orderBy: { timestamp: "desc" },
      take: 100,
    }),

    // A separate query for all vendors, used to populate the filter dropdown.
    // We only select the minimum fields needed (id and name), not the full
    // vendor object with all its relations — this is called a "projection"
    // and it keeps the query fast.
    prisma.vendor.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),

    vendorFilter 
      ? prisma.vendor.findUnique({
          where: { id: vendorFilter },
          include: {
            telemetryLogs: {
              orderBy: { timestamp: "desc" },
              take: 10,
              select: { statusCode: true }
            }
          }
        })
      : Promise.resolve(null)
  ]);

  const vendorStatus = selectedVendorTelemetry 
    ? getIntegrationStatus(selectedVendorTelemetry.telemetryLogs)
    : null;

  // ── Aggregate Summary Stats ───────────────────────────────────────────────
  const totalLogs = webhookLogs.length;
  const openCount = webhookLogs.filter((l) => !l.resolved).length;
  const resolvedCount = webhookLogs.filter((l) => l.resolved).length;
  const uniqueEventTypes = new Set(webhookLogs.map((l) => l.eventType)).size;

  return (
    <div className="p-6 space-y-6">

      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div>
        {/* Breadcrumb navigation: clickable "API Overview" links back to the
            developer home page. This is a common UX pattern for deep pages. */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-2 font-medium tracking-wider">
          <Link href="/developer" className="hover:text-violet-400 transition-colors">
            API Overview
          </Link>
          <span>/</span>
          <span className="text-slate-300">Webhook Logs</span>
        </div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Webhook Event Logs</h1>
        <p className="text-sm text-slate-400 mt-1">
          {tenant.saccoName} • Inspect incoming webhook payloads, Horizon XDR failure traces, and track resolution.
        </p>
      </div>

      {/* ── Summary KPI Strip ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Events", value: totalLogs, color: "text-white" },
          { label: "Open Failures", value: openCount, color: openCount > 0 ? "text-red-400" : "text-emerald-400" },
          { label: "Resolved", value: resolvedCount, color: "text-emerald-400" },
          { label: "Unique Event Types", value: uniqueEventTypes, color: "text-violet-400" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-medium">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* ── Filter Bar ───────────────────────────────────────────────────────────
          Server-Side Filter Panel using Next.js <Link> query parameters.
          When the developer clicks "Stellar Horizon Network", the browser navigates
          to /developer/webhook-logs?vendor=<vendor-id> and re-renders on the server.
      ──────────────────────────────────────────────────────────────────────── */}
      <div
        className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 flex flex-wrap gap-3 items-center"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
      >
        <span className="text-xs text-slate-400 font-semibold uppercase tracking-widest mr-2">Filter by:</span>

        {/* ── Vendor Filter Pills ── */}
        <div className="flex flex-wrap gap-2">
          {/* "All Vendors" resets the filter by removing the vendor param from the URL.
              We check if vendorFilter is undefined to know if this pill is "active". */}
          <Link
            href="/developer/webhook-logs"
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              !vendorFilter
                ? "bg-violet-600 text-white shadow-md shadow-violet-500/30"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            All Vendors
          </Link>
          {vendors.map((v) => (
            // Each vendor pill links to the same page with ?vendor=<id> appended.
            // We preserve the resolved filter when switching vendors by including
            // the resolved param if it's currently active.
            <Link
              key={v.id}
              href={`/developer/webhook-logs?vendor=${v.id}${resolvedFilter !== undefined ? `&resolved=${resolvedFilter}` : ""}`}
              className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
                vendorFilter === v.id
                  ? "bg-violet-600 text-white shadow-md shadow-violet-500/30"
                  : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
              }`}
            >
              {v.name}
            </Link>
          ))}
        </div>

        {/* Divider */}
        <div className="w-px h-5 bg-slate-600/40 mx-1 hidden md:block" />

        {/* ── Status Filter Pills ── */}
        <div className="flex gap-2">
          <Link
            href={`/developer/webhook-logs${vendorFilter ? `?vendor=${vendorFilter}` : ""}`}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              resolvedFilter === undefined
                ? "bg-slate-500 text-white"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            All Status
          </Link>
          <Link
            href={`/developer/webhook-logs?${vendorFilter ? `vendor=${vendorFilter}&` : ""}resolved=false`}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              resolvedFilter === false
                ? "bg-red-500/80 text-white"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            Open Only
          </Link>
          <Link
            href={`/developer/webhook-logs?${vendorFilter ? `vendor=${vendorFilter}&` : ""}resolved=true`}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-all ${
              resolvedFilter === true
                ? "bg-emerald-500/80 text-white"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-600/60"
            }`}
          >
            Resolved Only
          </Link>
        </div>
      </div>

      {vendorStatus && (vendorStatus.label === "OUTAGE" || vendorStatus.label === "DEGRADED") && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
            <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h3 className="text-red-400 font-bold text-sm tracking-wide uppercase">Integration {vendorStatus.label} Detected</h3>
            <p className="text-slate-300 text-sm mt-1 leading-relaxed">
              Active telemetry monitoring indicates that <strong>{selectedVendorTelemetry?.name}</strong> is currently experiencing an outage. 
              Because the vendor is down, they are not sending incoming webhooks to SACCO Connect. 
              <br/><br/>
              <em>You will not see any new webhook logs here until the vendor&apos;s service is restored and they resume sending payloads.</em>
            </p>
          </div>
        </div>
      )}

      {/* ── Logs Table ─────────────────────────────────────────────────────────── */}
      <div
        className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
      >
        {webhookLogs.length === 0 ? (
          // Empty state: shown when no logs match the current filter.
          // This is much better UX than showing an empty table with column headers
          // and no rows — the developer immediately knows "nothing matched" and why.
          <div className="p-16 text-center">
            <svg className="w-10 h-10 text-slate-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-slate-400 text-sm">No webhook events match the current filters.</p>
            <Link href="/developer/webhook-logs" className="text-violet-400 text-xs mt-2 inline-block hover:underline">
              Clear all filters
            </Link>
          </div>
        ) : (
          // The `overflow-x-auto` on a wrapper allows the table to scroll
          // horizontally on small screens instead of breaking the layout.
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="border-b border-slate-700/60 text-[10px] text-slate-400 uppercase tracking-widest">
                  <th className="text-left px-5 py-3.5 font-semibold">Timestamp</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Vendor</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Event Type</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Endpoint</th>
                  <th className="text-left px-5 py-3.5 font-semibold">HTTP</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Status</th>
                  <th className="text-left px-5 py-3.5 font-semibold">Payload / XDR Trace</th>
                </tr>
              </thead>
              <tbody>
                {(webhookLogs as WebhookLogWithVendor[]).map((log, i) => {
                  const payloadObj = parsePayloadObject(log.payload);
                  const txResultCode =
                    typeof payloadObj?.txResultCode === "string"
                      ? payloadObj.txResultCode
                      : null;
                  const opResultCodes = Array.isArray(payloadObj?.opResultCodes)
                    ? payloadObj.opResultCodes.filter(
                        (c): c is string => typeof c === "string" && c.trim().length > 0
                      )
                    : [];
                  const memo =
                    typeof payloadObj?.memo === "string" ? payloadObj.memo : null;
                  const resultXdr =
                    typeof payloadObj?.resultXdr === "string"
                      ? payloadObj.resultXdr
                      : null;

                  return (
                    <tr
                      key={log.id}
                      className={`border-b border-slate-700/30 transition-colors hover:bg-violet-500/5 align-top ${
                        i % 2 === 0 ? "bg-slate-900/20" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5 text-slate-400 text-xs whitespace-nowrap font-mono">
                        <span className="block text-slate-300">{new Date(log.timestamp).toLocaleDateString()}</span>
                        <span className="block text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </td>

                      <td className="px-5 py-3.5">
                        <span className="text-xs font-semibold text-slate-200 bg-slate-700/50 px-2 py-1 rounded-lg whitespace-nowrap">
                          {log.vendor.name}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <code className="text-xs bg-slate-900/60 text-violet-300 px-2 py-1 rounded font-mono border border-slate-700/50">
                          {log.eventType}
                        </code>
                      </td>

                      <td className="px-5 py-3.5 text-slate-400 font-mono text-xs truncate max-w-[180px]">
                        {log.targetEndpoint}
                      </td>

                      <td className="px-5 py-3.5">
                        <span className={`text-[11px] font-bold px-2 py-1 rounded-md font-mono ${getStatusColor(log.statusCode)}`}>
                          {log.statusCode ?? "???"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                            log.resolved
                              ? "bg-emerald-500/20 text-emerald-400"
                              : "bg-red-500/20 text-red-400"
                          }`}
                        >
                          {log.resolved ? "RESOLVED" : "OPEN"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 max-w-[320px]">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          {txResultCode && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-red-500/15 border border-red-500/30 text-red-300">
                              {txResultCode}
                            </span>
                          )}
                          {opResultCodes.map((op, idx) => (
                            <span
                              key={`${op}-${idx}`}
                              className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300"
                            >
                              {op}
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-300 line-clamp-2 mb-1">
                          {log.errorMessage}
                        </p>
                        <details className="text-[10px] font-mono">
                          <summary className="cursor-pointer text-violet-400 hover:text-violet-300 select-none font-semibold">
                            Inspect XDR / Payload
                          </summary>
                          <div className="mt-2 p-2.5 rounded-lg bg-slate-950/90 border border-slate-700/70 space-y-2 text-slate-300">
                            {memo && (
                              <div>
                                <span className="text-slate-500">Memo: </span>
                                <span className="text-indigo-300">{memo}</span>
                              </div>
                            )}
                            {resultXdr && (
                              <div>
                                <span className="text-slate-500 block mb-0.5">result_xdr (Base64):</span>
                                <pre className="text-[10px] text-amber-300 bg-slate-900 p-2 rounded overflow-x-auto select-all whitespace-pre-wrap break-all">
                                  {resultXdr}
                                </pre>
                              </div>
                            )}
                            <div>
                              <span className="text-slate-500 block mb-0.5">Raw Payload:</span>
                              <pre className="text-[10px] text-slate-400 bg-slate-900 p-2 rounded overflow-x-auto max-h-36 whitespace-pre-wrap break-all">
                                {JSON.stringify(log.payload, null, 2)}
                              </pre>
                            </div>
                          </div>
                        </details>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Table Footer: Result count */}
        {webhookLogs.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-700/40 flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Showing <span className="text-slate-300 font-semibold">{webhookLogs.length}</span> events
              {totalLogs === 100 && (
                <span className="ml-1 text-amber-400">(limit reached — refine your filter to see more)</span>
              )}
            </p>
            <Link
              href="/developer"
              className="text-xs text-slate-400 hover:text-violet-400 transition-colors font-medium"
            >
              ← Back to Overview
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

import { prisma } from "@/lib/prisma";
import Link from "next/link";

// ─── Type Helper ──────────────────────────────────────────────────────────────
// Prisma returns deeply nested objects. We define a small local type to describe
// the shape of the data we fetch, so TypeScript can help us avoid runtime errors.
type VendorWithDetails = {
  id: string;
  name: string;
  category: string;
  status: string;
  telemetryLogs: { statusCode: number; latencyMs: number }[];
  webhookLogs: { resolved: boolean }[];
};

// ─── Helper: Derive Operational Status ────────────────────────────────────────
// This pure function takes a vendor's recent telemetry logs and computes
// a human-readable status and a color class. A "pure function" means it has
// zero side effects — it receives data in, returns data out. No database calls,
// no state mutations, no DOM access. This makes it trivially testable.
function getIntegrationStatus(logs: { statusCode: number }[]) {
  if (logs.length === 0) return { label: "NO DATA", color: "text-slate-400", dot: "bg-slate-400" };
  const recent = logs.slice(0, 10); // Look at the last 10 pings only
  const failures = recent.filter((l) => l.statusCode >= 400).length;
  const failureRate = failures / recent.length;

  if (failureRate === 0)  return { label: "OPERATIONAL", color: "text-emerald-600", dot: "bg-emerald-500" };
  if (failureRate < 0.3) return { label: "DEGRADED",    color: "text-amber-600",   dot: "bg-amber-500" };
  return                        { label: "OUTAGE",       color: "text-red-600",     dot: "bg-red-500" };
}

// ─── The Page (Server Component) ──────────────────────────────────────────────
// This is an async Server Component. The "async" keyword is what makes this
// different from every React component you may have written before. In Next.js
// App Router, page.tsx files can be async functions. This means Next.js will
// await all database queries BEFORE rendering a single pixel of HTML.
// The result: the developer sees a fully populated page on first load.
// No loading spinners. No skeleton screens. Real data, immediately.
export default async function DeveloperHomePage() {

  // ── Database Queries ────────────────────────────────────────────────────────
  // We run two parallel database queries using Promise.all().
  // "Parallel" means they both fire at the exact same time and we wait
  // for BOTH to finish before proceeding. If we awaited them sequentially
  // (one then the other), total wait time = query1_time + query2_time.
  // With Promise.all(), total wait time = max(query1_time, query2_time).
  // On a production database, this can be the difference between a 200ms and
  // a 400ms page load.
  const [vendors, recentWebhookLogs] = await Promise.all([
    prisma.vendor.findMany({
      include: {
        // Include the 20 most recent telemetry pings per vendor.
        // "orderBy: { timestamp: 'desc' }" means newest first.
        // "take: 20" limits the result — we don't need all 10,000 historical
        // pings to compute a current status; just the recent ones.
        telemetryLogs: {
          orderBy: { timestamp: "desc" },
          take: 20,
          select: { statusCode: true, latencyMs: true },
        },
        // Include all webhook log failure counts per vendor.
        webhookLogs: {
          select: { resolved: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    // A separate query for the 8 most recent webhook events across ALL vendors,
    // for the "Recent Activity" feed at the bottom of the page.
    prisma.webhookLog.findMany({
      take: 8,
      orderBy: { timestamp: "desc" },
      include: {
        vendor: { select: { name: true } },
      },
    }),
  ]);

  // ── Aggregate Statistics ─────────────────────────────────────────────────────
  // These are simple computations derived from the fetched data.
  // We compute them here in the Server Component, not in the JSX template,
  // to keep our UI code clean and readable.
  const totalWebhooks = vendors.reduce((sum, v) => sum + v.webhookLogs.length, 0);
  const unresolvedWebhooks = vendors.reduce(
    (sum, v) => sum + v.webhookLogs.filter((w) => !w.resolved).length,
    0
  );
  const operationalCount = vendors.filter(
    (v) => getIntegrationStatus(v.telemetryLogs).label === "OPERATIONAL"
  ).length;

  return (
    <div className="p-6 space-y-8">

      {/* ── Page Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-400 font-medium tracking-widest uppercase mb-1">
            Dev Portal / Overview
          </p>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Integration Health Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time status of all SACCO Connect API integrations and webhook pipelines.
          </p>
        </div>
        <Link
          href="/developer/webhook-logs"
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all shadow-md shadow-violet-500/20"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
          View All Logs
        </Link>
      </div>

      {/* ── KPI Summary Strip ─────────────────────────────────────────────────── 
          Three "Key Performance Indicator" cards that give an instant overview
          of the integration health without requiring the developer to read
          any detailed tables. This is the "at a glance" summary row.
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            label: "Integrations Operational",
            value: `${operationalCount} / ${vendors.length}`,
            icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
            color: "text-emerald-400",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Total Webhook Events",
            value: totalWebhooks.toLocaleString(),
            icon: "M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
            color: "text-violet-400",
            bg: "bg-violet-500/10",
          },
          {
            label: "Unresolved Failures",
            value: unresolvedWebhooks.toString(),
            icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
            color: unresolvedWebhooks > 0 ? "text-red-400" : "text-emerald-400",
            bg: unresolvedWebhooks > 0 ? "bg-red-500/10" : "bg-emerald-500/10",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex items-center gap-4"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <div className={`w-12 h-12 rounded-xl ${kpi.bg} flex items-center justify-center flex-shrink-0`}>
              <svg className={`w-6 h-6 ${kpi.color}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={kpi.icon} />
              </svg>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">{kpi.label}</p>
              <p className="text-2xl font-bold text-white tracking-tight">{kpi.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Integration Status Cards ───────────────────────────────────────────── 
          One card per vendor. Each card shows:
            - The vendor name and category
            - Live operational status (derived from telemetry)
            - Average latency in ms
            - Unresolved webhook failure count
          This gives a developer a complete picture of each integration in ~5 seconds.
      ──────────────────────────────────────────────────────────────────────── */}
      <section>
        <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">
          Integration Status Grid
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {vendors.map((vendor: VendorWithDetails) => {
            const status = getIntegrationStatus(vendor.telemetryLogs);
            const avgLatency =
              vendor.telemetryLogs.length > 0
                ? Math.round(
                    vendor.telemetryLogs.reduce((s, l) => s + l.latencyMs, 0) /
                      vendor.telemetryLogs.length
                  )
                : null;
            const unresolvedCount = vendor.webhookLogs.filter((w) => !w.resolved).length;

            return (
              <div
                key={vendor.id}
                className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg hover:border-violet-500/50 transition-all"
              style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
              >
                {/* Card Header: Name + Status dot */}
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-white text-sm">{vendor.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{vendor.category}</p>
                  </div>
                  <span className={`flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-full bg-slate-100 ${status.color}`}>
                    {/* The pulsing dot is a CSS animation trick — it communicates
                        "this is live data" without any JavaScript polling required. */}
                    <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                    {status.label}
                  </span>
                </div>

                {/* Card Stats Row */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-900/50 rounded-xl p-3">
                    <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">Avg Latency</p>
                    <p className="text-lg font-bold text-white mt-0.5">
                      {avgLatency !== null ? `${avgLatency}ms` : "—"}
                    </p>
                  </div>
                  <div className="bg-slate-900/50 rounded-xl p-3">
                    <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">Open Failures</p>
                    <p className={`text-lg font-bold mt-0.5 ${unresolvedCount > 0 ? "text-red-400" : "text-emerald-400"}`}>
                      {unresolvedCount}
                    </p>
                  </div>
                </div>

                {/* Link to the vendor's detailed webhook logs */}
                <Link
                  href={`/developer/webhook-logs?vendor=${vendor.id}`}
                  className="mt-4 w-full flex items-center justify-center gap-2 text-xs text-violet-600 hover:text-violet-800 font-semibold py-2 rounded-xl bg-violet-50 hover:bg-violet-100 transition-colors"
                >
                  View Webhook Logs
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                  </svg>
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Recent Webhook Activity Feed ──────────────────────────────────────── 
          A reverse-chronological list of the last 8 webhook events across all
          vendors. This is the "developer's news ticker" — the first thing they
          check after logging in to see if anything went wrong overnight.
      ──────────────────────────────────────────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
            Recent Webhook Activity
          </h2>
          <Link href="/developer/webhook-logs" className="text-xs text-violet-400 hover:underline font-medium">
            See all →
          </Link>
        </div>
        <div className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl shadow-lg overflow-hidden"
          style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
        >
          {recentWebhookLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No webhook events recorded yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700/50 text-[11px] text-slate-400 uppercase tracking-widest">
                  <th className="text-left px-5 py-3 font-medium">Vendor</th>
                  <th className="text-left px-5 py-3 font-medium">Event Type</th>
                  <th className="text-left px-5 py-3 font-medium">Endpoint</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {recentWebhookLogs.map((log, i) => (
                  <tr
                    key={log.id}
                    className={`border-b border-slate-700/30 hover:bg-violet-500/5 transition-colors ${i % 2 === 0 ? "bg-slate-900/20" : ""}`}
                  >
                    <td className="px-5 py-3 font-medium text-slate-200">{log.vendor.name}</td>
                    <td className="px-5 py-3">
                      {/* Event type displayed as a monospace code tag — a universal
                          convention for displaying API event names and identifiers. */}
                      <code className="text-xs bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono">
                        {log.eventType}
                      </code>
                    </td>
                    <td className="px-5 py-3 text-slate-400 font-mono text-xs truncate max-w-[180px]">
                      {log.targetEndpoint}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`text-[11px] font-semibold px-2 py-1 rounded-full ${
                          log.resolved
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {log.resolved ? "RESOLVED" : "OPEN"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs whitespace-nowrap">
                      {/* toLocaleString() uses the browser's locale to format the date
                          in a human-readable way (e.g., "9/28/2026, 2:15:30 PM") */}
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

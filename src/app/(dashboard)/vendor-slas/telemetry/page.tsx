export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import TelemetryCharts from "@/components/TelemetryCharts";
import AutoRefresh from "@/components/AutoRefresh";
import ExportButton from "@/components/ExportButton";


export default async function VendorTelemetryPage(props: {
  searchParams: Promise<{ vendor?: string }>;
}) {
  const tenant = await requireTenantPageSession("ADMIN");
  const searchParams = await props.searchParams;

  const vendors = await prisma.vendor.findMany({
    orderBy: { name: "asc" },
  });

  const selectedSlug = searchParams.vendor || vendors[0]?.slug;
  if (!selectedSlug) {
    return (
      <div className="p-10 text-center text-slate-400 font-mono">
        No vendors configured.
      </div>
    );
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const twentyFourHoursAgo = new Date();
  twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

  const tenantWebhookFilter = {
    OR: [{ saccoId: tenant.saccoId }, { saccoId: null }],
  };

  const activeVendor = await prisma.vendor.findUnique({
    where: { slug: selectedSlug },
    include: {
      telemetryLogs: {
        where: { timestamp: { gte: thirtyDaysAgo } },
        orderBy: { timestamp: "asc" },
      },
      webhookLogs: {
        where: tenantWebhookFilter,
        orderBy: { timestamp: "desc" },
        take: 5,
      },
      _count: {
        select: {
          webhookLogs: {
            where: {
              timestamp: { gte: twentyFourHoursAgo },
              ...tenantWebhookFilter,
            },
          },
        },
      },
    },
  });

  if (!activeVendor) return <div>Vendor not found</div>;

  // 1. Calculate Uptime (30 days)
  const totalPings = activeVendor.telemetryLogs.length;
  const healthyPings = activeVendor.telemetryLogs.filter((p) => !p.isDegraded).length;
  const uptime = totalPings > 0 ? ((healthyPings / totalPings) * 100).toFixed(2) : "100.00";

  // 2. Calculate Avg Latency (24 hours)
  const pings24h = activeVendor.telemetryLogs.filter(
    (p) => p.timestamp >= twentyFourHoursAgo
  );
  const avgLatency =
    pings24h.length > 0
      ? Math.round(
        pings24h.reduce((acc, curr) => acc + curr.latencyMs, 0) / pings24h.length
      )
      : 0;

  const peakLatency = pings24h.length > 0
    ? Math.max(...pings24h.map(p => p.latencyMs))
    : 0;

  // 3. 24h Chart Data (Group by hour)
  const hourlyDataMap = new Map<string, { total: number; count: number }>();
  pings24h.forEach((ping) => {
    const hour = ping.timestamp.getHours().toString().padStart(2, "0") + ":00";
    if (!hourlyDataMap.has(hour)) {
      hourlyDataMap.set(hour, { total: 0, count: 0 });
    }
    const bucket = hourlyDataMap.get(hour)!;
    bucket.total += ping.latencyMs;
    bucket.count += 1;
  });

  const chartData = Array.from(hourlyDataMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([time, data]) => ({
      time,
      latency: Math.round(data.total / data.count),
    }));

  // 4. 30-Day Reliability Grid
  const dailyGrid = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];

    const dayPings = activeVendor.telemetryLogs.filter(
      (p) => p.timestamp.toISOString().split("T")[0] === dateStr
    );

    let status = "gray"; // No data
    if (dayPings.length > 0) {
      const hasDegraded = dayPings.some((p) => p.isDegraded);
      status = hasDegraded ? "red" : "green";
    }

    dailyGrid.push({ date: d, status });
  }

  // 5. Total Failed Webhooks 24h
  const failedWebhooks24h = activeVendor._count.webhookLogs;

  return (
    <div className="flex flex-col w-full font-mono">
      <AutoRefresh intervalMs={5000} />
      {/* Top Header / Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/vendor-slas"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Vendor SLA Kanban
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">
              Historical Telemetry
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Vendor &amp; API Telemetry Deep-Dive
          </h2>
          <p className="text-xs text-slate-400">
            {tenant.saccoName} • 30-day historical endpoint health, latency graphs, and webhook
            failure logs
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/60 border border-slate-700/50 px-3 py-1.5 rounded-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            LIVE DATA STREAMING
          </span>
          <Link
            href="/vendor-slas"
            className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
          >
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M15 19l-7-7 7-7"
              />
            </svg>
            <span>Vendor SLA Kanban</span>
          </Link>
        </div>
      </div>

      {/* Main Content Canvas */}
      <div
        className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          {/* 1. Target System Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-700/50 pb-4">
            {vendors.map((v) => (
              <Link
                key={v.id}
                href={`?vendor=${v.slug}`}
                className={`${v.slug === selectedSlug
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 border border-slate-700/50"
                  } font-bold text-xs rounded-xl px-4 py-2 transition-all whitespace-nowrap flex items-center gap-2`}
              >
                {v.name}
              </Link>
            ))}
          </div>

          {/* 2. Top Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                30-DAY UPTIME
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  {uptime}%
                </span>
                {parseFloat(uptime) < 99.0 ? (
                  <span className="text-red-400 text-xs font-bold flex items-center mb-1">
                    Needs Attention
                  </span>
                ) : (
                  <span className="text-emerald-400 text-xs font-bold flex items-center mb-1">
                    Healthy
                  </span>
                )}
              </div>
            </div>

            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                AVG ENDPOINT LATENCY (24h)
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  {avgLatency === 0 ? "-" : avgLatency}
                  <span className="text-lg text-slate-500">ms</span>
                </span>
                {peakLatency > 0 && (
                  <span className="text-amber-400 text-xs font-bold flex items-center mb-1">
                    {peakLatency}ms peak
                  </span>
                )}
              </div>
            </div>

            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <p className="text-slate-400 text-[11px] font-semibold tracking-wider mb-2">
                TOTAL FAILED WEBHOOKS (24h)
              </p>
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold text-white tracking-tight">
                  {failedWebhooks24h}
                </span>
                {failedWebhooks24h > 0 ? (
                  <span className="text-red-400 text-xs font-bold flex items-center mb-1">
                    Action Required
                  </span>
                ) : (
                  <span className="text-emerald-400 text-xs font-bold flex items-center mb-1">
                    Perfect Delivery
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 3. Visualizations Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart Container 1: 30-Day Uptime Grid */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-slate-200">
                  30-Day API Reliability
                </h3>
                <span className="text-[10px] bg-slate-900/80 text-slate-400 px-2.5 py-1 rounded-lg border border-slate-700/60">
                  Daily Aggregation
                </span>
              </div>

              <div className="flex-1 flex items-end justify-between gap-1 h-32 mt-auto">
                {dailyGrid.map((day, i) => {
                  const height = day.status === "red" ? "h-2" : day.status === "gray" ? "h-6" : "h-24";
                  const color = day.status === "red"
                    ? "bg-red-500"
                    : day.status === "gray"
                      ? "bg-slate-700"
                      : "bg-emerald-500";
                  return (
                    <div
                      key={i}
                      className={`w-full rounded-t-sm opacity-80 hover:opacity-100 transition-opacity cursor-pointer ${height} ${color}`}
                      title={`${day.date.toDateString()}: ${day.status === "red" ? "Outage Detected" : day.status === "green" ? "Healthy" : "No Data"
                        }`}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 mt-3 pt-3 border-t border-slate-700/60">
                <span>{dailyGrid[0].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                <span>{dailyGrid[Math.floor(dailyGrid.length / 2)].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                <span>Today</span>
              </div>
            </div>

            {/* Chart Container 2: Endpoint Latency Line Chart */}
            <div
              className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 flex flex-col shadow-lg"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
              }}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-bold text-slate-200">
                  Endpoint Latency (24h)
                </h3>
                <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2.5 py-1 rounded-lg border border-blue-500/30">
                  Live Polling
                </span>
              </div>
              <div className="flex-1 relative h-32 w-full mt-auto rounded-xl overflow-hidden">
                {chartData.length > 0 ? (
                  <TelemetryCharts data={chartData} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-900/60 border border-slate-700/50 rounded-xl">
                    <span className="text-slate-500 text-xs">No telemetry data for the last 24h</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. Webhook Failure Logs */}
          <div
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg flex flex-col"
            style={{
              boxShadow:
                "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
              <h3 className="text-sm font-bold text-slate-200">
                Recent Webhook Delivery Failures
              </h3>
              <ExportButton logs={activeVendor.webhookLogs} vendorSlug={activeVendor.slug} />


            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[768px]">
                {/* Table Header */}
                <div className="grid grid-cols-12 gap-4 pb-2.5 border-b border-slate-700/60 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  <div className="col-span-2">TIMESTAMP</div>
                  <div className="col-span-3">ENDPOINT / EVENT</div>
                  <div className="col-span-2">VENDOR STATUS</div>
                  <div className="col-span-4">PAYLOAD ERROR</div>
                  <div className="col-span-1 text-right">RETRY</div>
                </div>

                {/* Rows */}
                {activeVendor.webhookLogs.length === 0 ? (
                  <div className="py-6 text-center text-slate-500 text-xs">
                    No failed webhooks logged for this vendor.
                  </div>
                ) : (
                  activeVendor.webhookLogs.map((log) => (
                    <div key={log.id} className="grid grid-cols-12 gap-4 py-3 border-b border-slate-700/30 items-center text-xs text-slate-300 hover:bg-slate-700/20 transition-colors">
                      <div className="col-span-2 text-slate-400">
                        {log.timestamp.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </div>
                      <div className="col-span-3 flex flex-col">
                        <span className="font-semibold text-slate-200 truncate">
                          {log.targetEndpoint}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {log.eventType}
                        </span>
                      </div>
                      <div className="col-span-2 flex flex-col items-start gap-1.5">
                        {/* 1. The crisp Status Code Badge */}
                        <span className="bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase shadow-[0_0_8px_rgba(239,68,68,0.2)]">
                          {log.statusCode || "ERR_UNKNOWN"}
                        </span>

                        {/* 2. The human-readable explanation */}
                        <span className="text-[10px] text-slate-400 leading-tight pr-4">
                          {log.errorMessage}
                        </span>
                      </div>

                      <div className="col-span-4 text-[10px] font-mono text-slate-400 truncate">
                        {JSON.stringify(log.payload)}
                      </div>
                      <div className="col-span-1 text-right">
                        <button className="text-blue-400 hover:text-blue-300 hover:underline">
                          Retry
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

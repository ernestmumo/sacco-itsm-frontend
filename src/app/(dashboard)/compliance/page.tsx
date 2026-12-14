export const dynamic = "force-dynamic";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantPageSession } from "@/lib/tenant";
import ComplianceFilters from "@/components/compliance/ComplianceFilters";
import ExportPdfButton from "@/components/compliance/ExportPdfButton";

export default async function CompliancePage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const tenant = await requireTenantPageSession("ADMIN");

  // Await searchParams for Next.js 15/16 compatibility
  const resolvedParams = (await searchParams) || {};
  const currentFramework =
    typeof resolvedParams.framework === "string" ? resolvedParams.framework : "ALL";
  const currentSearch =
    typeof resolvedParams.search === "string" ? resolvedParams.search : "";

  // --- CHUNK 3: TENANT-SCOPED FILTER & SEARCH ENGINE ---
  // 1. Fetch Frameworks & Calculate Aggregated Counts scoped to this SACCO
  const allFrameworks = await prisma.regulatoryFramework.findMany({
    include: {
      _count: {
        select: {
          reports: {
            where: { saccoId: tenant.saccoId },
          },
        },
      },
    },
  });
  const totalReportsCount = await prisma.complianceReport.count({
    where: { saccoId: tenant.saccoId },
  });
  const frameworkCounts = allFrameworks.map((fw) => ({
    id: fw.id,
    abbreviation: fw.abbreviation,
    name: fw.name,
    count: fw._count.reports,
  }));

  // 2. Dynamic Database Query for Reports scoped strictly to this SACCO
  const filterConditions: Prisma.ComplianceReportWhereInput = {
    saccoId: tenant.saccoId,
  };
  if (currentFramework !== "ALL") {
    filterConditions.framework = { abbreviation: currentFramework };
  }

  if (currentSearch) {
    const searchTerms = currentSearch
      .split(" ")
      .filter((term) => term.trim().length > 0);

    // Each word typed by the user MUST exist in either the title, reportCode, or description.
    filterConditions.AND = searchTerms.map((term) => ({
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { reportCode: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
      ],
    }));
  }

  const reports = await prisma.complianceReport.findMany({
    where: filterConditions,
    include: { framework: true },
    orderBy: { auditDate: "desc" },
  });

  const telemetry = await prisma.systemTelemetry.findMany();
  const config = telemetry.reduce<Record<string, string>>((acc, curr) => {
    acc[curr.key] = curr.value;
    return acc;
  }, {});

  const dataLocalization = config["DATA_LOCALIZATION"] || "Not configured";
  const encryptionStandard = config["ENCRYPTION_STANDARD"] || "Not configured";
  const retentionPolicy = config["RETENTION_POLICY"] || "Not configured";

  // --- CHUNK 2: MATHEMATICAL AUDIT ENGINE (TENANT-SCOPED) ---
  // 1. Fetch Security Incidents for this SACCO
  const securityIncidents = await prisma.ticket.findMany({
    where: {
      saccoId: tenant.saccoId,
      isSecurityIncident: true,
    },
  });

  // 2. Fetch Financial Metrics for this SACCO
  const financialMetrics = await prisma.financialMetric.findMany({
    where: {
      saccoId: tenant.saccoId,
      metricType: "LIQUIDITY_RATIO",
    },
  });

  let totalDeductions = 0;
  const now = new Date().getTime();

  securityIncidents.forEach(incident => {
    const timeSinceCreated = now - new Date(incident.createdAt).getTime();
    const hoursSinceCreated = timeSinceCreated / (1000 * 60 * 60);

    // CBK 24-Hour Rule Deduction (-2.5%)
    if (!incident.cbkReportedAt && hoursSinceCreated > 24) {
      totalDeductions += 2.5;
    }

    // DPA 72-Hour Rule Deduction (-5.0%)
    if (incident.containsPII && !incident.dpaNotifiedAt && hoursSinceCreated > 72) {
      totalDeductions += 5.0;
    }
  });

  // SASRA Liquidity Rule Deduction (-10.0% for every breach)
  financialMetrics.forEach(metric => {
    if (metric.isBelowTarget) {
      totalDeductions += 10.0;
    }
  });

  const auditReadiness = Math.max(0, 100.0 - totalDeductions);
  const isHealthy = auditReadiness >= 85.0;
  
  const scoreColorText = isHealthy ? "text-emerald-400" : "text-amber-400";
  const scoreColorBg = isHealthy ? "bg-emerald-500/10" : "bg-amber-500/10";
  const scoreColorBorder = isHealthy ? "border-emerald-500/20" : "border-amber-500/20";
  const indicatorColor = isHealthy ? "bg-emerald-400" : "bg-amber-400";
  const indicatorGlow = isHealthy ? "bg-emerald-500/10" : "bg-amber-500/10";

  let infractionsText = "All data localized within East Africa. Zero regulatory infractions logged for Q3.";
  if (totalDeductions > 0) {
    infractionsText = `CRITICAL: System has detected ${totalDeductions.toFixed(1)}% in automated SLA/Statutory penalty deductions!`;
  }
  // ------------------------------------------

    return (
      <div className="flex flex-col w-full">
        {/* Ambient Backdrop Glows relative to content canvas */}
        <div className="relative w-full">
          <div className="absolute -top-12 left-1/3 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none -z-10" />
          <div className="absolute top-1/2 -right-16 w-80 h-80 rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none -z-10" />
  
          {/* Main Content Canvas (Floating Frosted Glass Container) */}
          <div
            className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
            style={{
              boxShadow:
                "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
            }}
          >
            {/* Ambient Glow Orbs within Canvas Frame */}
            <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
            <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[90px] pointer-events-none" />
  
            <div className="relative z-10 flex flex-col gap-6">
              {/* 1. Audit Readiness Score Banner Card */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-5 shadow-lg relative overflow-hidden">
                <div className={`absolute -right-20 -top-20 w-56 h-56 rounded-full ${indicatorGlow} blur-3xl pointer-events-none`} />
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
                  {/* Left Meta & Metric Area */}
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-xs font-mono uppercase tracking-wider font-semibold">
                        {tenant.saccoName} • Q3 2026 REGULATORY COMPLIANCE
                      </span>
                      <span className={`w-1.5 h-1.5 rounded-full ${indicatorColor}`} />
                      <span className={`${scoreColorText} text-[11px] font-mono font-medium`}>
                        LIVE TELEMETRY
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl ${scoreColorBg} border ${scoreColorBorder} flex items-center justify-center ${scoreColorText} flex-shrink-0 transition-colors duration-500`}>
                        <svg
                          className="w-6 h-6"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                          />
                        </svg>
                      </div>
                      <div className={`text-3xl font-bold ${scoreColorText} tracking-tight font-mono transition-colors duration-500`}>
                        {auditReadiness.toFixed(1)}%{" "}
                        <span className="text-slate-200 text-xl font-semibold">
                          AUDIT READINESS
                        </span>
                      </div>
                    </div>
                    <p className={`${isHealthy ? 'text-slate-300' : 'text-amber-300 font-bold'} text-xs font-mono mt-2 leading-relaxed transition-colors duration-500`}>
                      {infractionsText}
                    </p>
                    {/* Telemetry Chips */}
                    <div className="flex flex-wrap items-center gap-2 mt-4">
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        DATA LOCALIZATION:{" "}
                        <strong className="text-white font-semibold">
                          {dataLocalization}
                        </strong>
                      </span>
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        ENCRYPTION:{" "}
                        <strong className="text-white font-semibold">
                          {encryptionStandard}
                        </strong>
                      </span>
                      <span className="bg-slate-900/60 border border-slate-700/60 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-lg">
                        RETENTION:{" "}
                        <strong className="text-white font-semibold">
                          {retentionPolicy}
                        </strong>
                      </span>
                    </div>
                  </div>
  
                  {/* Export PDF Button */}
                  <div className="flex-shrink-0 w-full lg:w-auto">
                    <ExportPdfButton saccoSlug={tenant.saccoSlug} />
                  </div>
                </div>
              </section>
  
              {/* 2. Regulatory Framework Filter Tabs & Search Bar */}
              <ComplianceFilters 
                frameworks={frameworkCounts}
                totalCount={totalReportsCount}
              />
  
              {/* 3. Compliance Logs Data Table Container */}
              <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden shadow-lg">
                <div className="overflow-x-auto">
                  <div className="min-w-[960px]">
                    {/* Table Header */}
                    <div className="uppercase text-slate-400 text-xs font-semibold tracking-wider bg-slate-900/50 border-b border-slate-700/50 py-3.5 px-5 grid grid-cols-12 gap-4 items-center font-mono select-none">
                      <div className="col-span-2">REPORT ID</div>
                      <div className="col-span-4">REGULATORY REPORT TITLE</div>
                      <div className="col-span-2">STANDARD / CLAUSE</div>
                      <div className="col-span-2">STATUS</div>
                      <div className="col-span-1">AUDIT DATE</div>
                      <div className="col-span-1 text-right">ACTION</div>
                    </div>
  
                    {/* Dynamic Render of Compliance Reports */}
                    {reports.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                        <div className="w-16 h-16 bg-slate-800/50 rounded-full flex items-center justify-center mb-4 border border-slate-700/50 text-slate-500">
                          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                        <h3 className="text-slate-300 font-bold text-lg font-mono">NO RECORDS FOUND</h3>
                        <p className="text-slate-500 text-sm mt-2 max-w-sm">
                          No compliance records match the search term <strong className="text-slate-400">&quot;{currentSearch}&quot;</strong> under the <strong className="text-slate-400">{currentFramework}</strong> framework.
                        </p>
                      </div>
                    ) : (
                      reports.map((report) => {
                        // Determine status colors based on the Enum
                      let statusBg = "bg-slate-500/10";
                      let statusBorder = "border-slate-500/30";
                      let statusText = "text-slate-400";
                      
                      if (report.status === "VERIFIED_SIGNED" || report.status === "COMPLIANT") {
                        statusBg = "bg-emerald-500/10";
                        statusBorder = "border-emerald-500/30";
                        statusText = "text-emerald-400";
                      } else if (report.status === "AUDIT_READY") {
                        statusBg = "bg-blue-500/10";
                        statusBorder = "border-blue-500/30";
                        statusText = "text-blue-400";
                      } else if (report.status === "FLAGGED" || report.status === "NON_COMPLIANT") {
                        statusBg = "bg-red-500/10";
                        statusBorder = "border-red-500/30";
                        statusText = "text-red-400";
                      }

                      return (
                        <div key={report.id} className="hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 py-4 px-5 grid grid-cols-12 gap-4 items-center text-xs font-mono">
                          <div className="col-span-2 text-slate-300 font-medium flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${report.status === 'NON_COMPLIANT' ? 'bg-red-400' : 'bg-slate-400'}`} />
                            <span>#{report.reportCode}</span>
                          </div>
                          <div className="col-span-4 flex flex-col">
                            <span className="text-white font-medium text-sm leading-snug">
                              {report.title}
                            </span>
                            <span className="text-slate-400 text-[11px] mt-0.5 leading-normal truncate">
                              {report.description}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-slate-300 font-mono bg-slate-800/80 border border-slate-700/60 px-2.5 py-1 rounded-md inline-block w-max">
                              {report.clause || "N/A"}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className={`${statusBg} border ${statusBorder} ${statusText} font-bold px-3 py-1 rounded-full flex items-center gap-1.5 w-max`}>
                              <svg
                                className="w-3.5 h-3.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                {report.status === 'VERIFIED_SIGNED' || report.status === 'COMPLIANT' ? (
                                  <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
                                ) : (
                                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                                )}
                              </svg>
                              <span>{report.status.replace("_", " & ")}</span>
                            </span>
                          </div>
                          <div className="col-span-1 text-slate-400 font-mono whitespace-nowrap">
                            {new Date(report.auditDate).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              className="text-blue-400 hover:text-blue-300 font-medium hover:underline flex items-center justify-end gap-1 group transition-colors"
                              type="button"
                            >
                              <span>View</span>
                              <svg
                                className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  d="M9 5l7 7-7 7"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="2"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      );
                    }) )}
                  </div>
                </div>
  
                {/* 4. Bottom Status & Telemetry Strip inside table footer */}
                <div className="bg-slate-900/60 border-t border-slate-700/50 px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
                  <div className="text-slate-400 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                    <span>{reports.length} STATUTORY FILINGS SHOWN</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400">
                    <svg
                      className="w-3.5 h-3.5 text-emerald-400 animate-spin"
                      fill="none"
                      stroke="currentColor"
                      style={{ animationDuration: "8s" }}
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                    <span>
                      AUTOMATED AUDIT SYNC:{" "}
                      <strong className="text-emerald-400 font-medium">
                        ACTIVE (RUNS EVERY 6 HOURS)
                      </strong>
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    );
  }
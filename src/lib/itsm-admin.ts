import { createHash } from "crypto";
import bcrypt from "bcryptjs";
import {
  ActivityType,
  Prisma,
  Role,
  TicketSeverity,
  TicketSource,
  TicketStatus,
} from "@prisma/client";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { SettlementValidationError } from "@/lib/settlement";
import type { TenantContext } from "@/lib/tenant";
import { deriveSeverity, deriveSlaDeadline } from "@/lib/ticket-routing";
import { getStellarAccountUrl, getStellarHorizonBaseUrl } from "@/lib/utils";
import { getOnChainBalances } from "@/lib/vendors/stellar";

// ============================================================================
// SUBPHASE 7B: TENANT-SCOPED ADMIN ROSTER, MEMBER 360, VENDORS & SYSTEM CONFIG
// ============================================================================

export async function listTenantMembers(tenant: TenantContext) {
  return prisma.user.findMany({
    where: {
      role: Role.MEMBER,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      role: true,
      saccoId: true,
      memberWallet: true,
      _count: {
        select: {
          transactions: true,
          memberTickets: true,
          loanAccounts: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });
}

export async function getTenantMemberDetail(
  tenant: TenantContext,
  memberId: string
) {
  const member = await prisma.user.findFirst({
    where: {
      id: memberId,
      saccoId: tenant.saccoId,
      role: Role.MEMBER,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      role: true,
      saccoId: true,
      memberWallet: true,
      transactions: {
        where: { saccoId: tenant.saccoId },
        orderBy: { timestamp: "desc" },
      },
      loanAccounts: {
        orderBy: { createdAt: "desc" },
      },
      memberTickets: {
        where: { saccoId: tenant.saccoId },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!member) {
    throw new SettlementValidationError("Member not found.", 404);
  }

  return member;
}

export async function escalateTenantMemberTransactions(params: {
  tenant: TenantContext;
  memberId: string;
  transactionIds: unknown;
  assigneeId: unknown;
  notes: unknown;
}) {
  const { tenant, memberId, transactionIds, assigneeId, notes } = params;

  const uniqueTxnIds = Array.isArray(transactionIds)
    ? Array.from(
        new Set(
          transactionIds
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean)
        )
      )
    : [];

  if (uniqueTxnIds.length === 0) {
    throw new SettlementValidationError(
      "No valid transactions selected.",
      400
    );
  }

  const cleanAssigneeId =
    typeof assigneeId === "string" ? assigneeId.trim() : "";
  if (!cleanAssigneeId) {
    throw new SettlementValidationError("Assignee is required.", 400);
  }

  const cleanNotes = typeof notes === "string" ? notes.trim() : "";
  if (!cleanNotes) {
    throw new SettlementValidationError("Notes are required.", 400);
  }

  const member = await prisma.user.findFirst({
    where: {
      id: memberId,
      saccoId: tenant.saccoId,
      role: Role.MEMBER,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!member) {
    throw new SettlementValidationError("Member not found.", 404);
  }

  const assignee = await prisma.user.findFirst({
    where: {
      id: cleanAssigneeId,
      saccoId: tenant.saccoId,
      role: Role.DEVELOPER,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!assignee) {
    throw new SettlementValidationError(
      "Assigned developer not found in your SACCO.",
      404
    );
  }

  const validTxCount = await prisma.transaction.count({
    where: {
      id: { in: uniqueTxnIds },
      userId: member.id,
      saccoId: tenant.saccoId,
    },
  });

  if (validTxCount !== uniqueTxnIds.length) {
    throw new SettlementValidationError("Invalid transaction selection.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.create({
      data: {
        saccoId: tenant.saccoId,
        source: TicketSource.SYSTEM,
        category: "TRANSACTION_DISPUTE",
        severity: TicketSeverity.CRITICAL,
        status: TicketStatus.IN_PROGRESS,
        slaBreachAt: deriveSlaDeadline("CRITICAL"),
        memberId: member.id,
        assigneeId: assignee.id,
        summary: `Transaction Investigation: ${uniqueTxnIds.length} flagged transactions for ${member.name}`,
        description: cleanNotes,
        metadata: {
          escalatedTransactionIds: uniqueTxnIds,
          escalatedBy: tenant.userId,
        },
      },
    });

    await tx.ticketActivity.create({
      data: {
        ticketId: ticket.id,
        userId: tenant.userId,
        type: ActivityType.ASSIGNMENT,
        isPublic: false,
        content: `Admin Escalation: ${uniqueTxnIds.length} transaction(s) escalated and assigned to ${assignee.name}.`,
      },
    });

    return ticket;
  });
}

export async function listTenantDevelopers(tenant: TenantContext) {
  return prisma.user.findMany({
    where: {
      role: Role.DEVELOPER,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      name: true,
      email: true,
      employeeId: true,
    },
    orderBy: { name: "asc" },
  });
}

export async function provisionTenantDeveloper(params: {
  tenant: TenantContext;
  name: unknown;
  email: unknown;
  password: unknown;
}) {
  const { tenant, name, email, password } = params;

  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  const rawPassword = typeof password === "string" ? password : "";

  if (!cleanName || !cleanEmail || !rawPassword) {
    throw new SettlementValidationError(
      "Name, email, and password are required.",
      400
    );
  }

  if (rawPassword.length < 6) {
    throw new SettlementValidationError(
      "Password must be at least 6 characters.",
      400
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: cleanEmail },
    select: { id: true },
  });

  if (existingUser) {
    throw new SettlementValidationError(
      "User with this email already exists.",
      409
    );
  }

  const hashedPassword = await bcrypt.hash(rawPassword, 10);

  return prisma.user.create({
    data: {
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      role: Role.DEVELOPER,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      name: true,
      email: true,
      saccoId: true,
    },
  });
}

export async function listTenantVendors(params: {
  tenant: TenantContext;
  category?: string | null;
  query?: string | null;
}) {
  const { tenant, category, query } = params;

  const whereClause: Prisma.VendorWhereInput = {};
  if (category && category.trim()) {
    whereClause.category = category.trim();
  }
  if (query && query.trim()) {
    const q = query.trim();
    whereClause.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
      { category: { contains: q, mode: "insensitive" } },
    ];
  }

  const [vendors, categoryCounts] = await Promise.all([
    prisma.vendor.findMany({
      where: whereClause,
      include: {
        slaContract: true,
        telemetryLogs: {
          orderBy: { timestamp: "desc" },
          take: 1,
        },
        webhookLogs: {
          where: {
            OR: [{ saccoId: tenant.saccoId }, { saccoId: null }],
          },
          orderBy: { timestamp: "desc" },
        },
        tickets: {
          where: { saccoId: tenant.saccoId },
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.vendor.groupBy({
      by: ["category"],
      _count: true,
    }),
  ]);

  return { vendors, categoryCounts };
}

export async function getSystemConfiguration() {
  const existing = await prisma.systemConfiguration.findUnique({
    where: { id: "global_sacco_config" },
  });

  if (existing) {
    return existing;
  }

  return prisma.systemConfiguration.create({
    data: {
      id: "global_sacco_config",
      updatedBy: "SYSTEM_INITIALIZATION",
    },
  });
}

export async function updateSystemConfiguration(params: {
  tenant: TenantContext;
  body: Record<string, unknown>;
}) {
  const { tenant, body } = params;

  let parsedRateLimit: number | undefined;
  if (
    body.apiRateLimitPerMinute !== undefined &&
    body.apiRateLimitPerMinute !== null &&
    body.apiRateLimitPerMinute !== ""
  ) {
    const num = Number(body.apiRateLimitPerMinute);
    if (!Number.isInteger(num) || num < 1 || num > 10_000) {
      throw new SettlementValidationError(
        "apiRateLimitPerMinute must be an integer between 1 and 10000.",
        400
      );
    }
    parsedRateLimit = num;
  }

  const forceCriticalSms =
    typeof body.forceCriticalSms === "boolean"
      ? body.forceCriticalSms
      : undefined;
  const forceCriticalEmail =
    typeof body.forceCriticalEmail === "boolean"
      ? body.forceCriticalEmail
      : undefined;
  const forceHighEmail =
    typeof body.forceHighEmail === "boolean" ? body.forceHighEmail : undefined;
  const maintenanceMode =
    typeof body.maintenanceMode === "boolean"
      ? body.maintenanceMode
      : undefined;
  const africasTalkingUsername =
    typeof body.africasTalkingUsername === "string"
      ? body.africasTalkingUsername.trim()
      : body.africasTalkingUsername === null
        ? null
        : undefined;
  const africasTalkingApiKey =
    typeof body.africasTalkingApiKey === "string"
      ? body.africasTalkingApiKey.trim()
      : body.africasTalkingApiKey === null
        ? null
        : undefined;
  const sendGridApiKey =
    typeof body.sendGridApiKey === "string"
      ? body.sendGridApiKey.trim()
      : body.sendGridApiKey === null
        ? null
        : undefined;

  const updatedBy = `${tenant.email} (${tenant.saccoSlug})`;

  return prisma.systemConfiguration.upsert({
    where: { id: "global_sacco_config" },
    update: {
      forceCriticalSms,
      forceCriticalEmail,
      forceHighEmail,
      apiRateLimitPerMinute: parsedRateLimit,
      maintenanceMode,
      africasTalkingUsername,
      africasTalkingApiKey,
      sendGridApiKey,
      updatedBy,
    },
    create: {
      id: "global_sacco_config",
      forceCriticalSms: forceCriticalSms ?? true,
      forceCriticalEmail: forceCriticalEmail ?? true,
      forceHighEmail: forceHighEmail ?? false,
      apiRateLimitPerMinute: parsedRateLimit ?? 100,
      maintenanceMode: maintenanceMode ?? false,
      africasTalkingUsername: africasTalkingUsername ?? null,
      africasTalkingApiKey: africasTalkingApiKey ?? null,
      sendGridApiKey: sendGridApiKey ?? null,
      updatedBy,
    },
  });
}

// ============================================================================
// SUBPHASE 7C: INCIDENTS, TICKETS, MEMBER REQUESTS, DEV ESCALATIONS & PDF
// ============================================================================

export async function listTenantIncidents(tenant: TenantContext) {
  const tickets = await prisma.ticket.findMany({
    where: { saccoId: tenant.saccoId },
    include: {
      vendor: true,
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
      member: {
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  for (const t of tickets) {
    if (!t.assigneeId && t.status === TicketStatus.IN_PROGRESS) {
      await prisma.ticket.updateMany({
        where: { id: t.id, saccoId: tenant.saccoId },
        data: { status: TicketStatus.OPEN },
      });
      t.status = TicketStatus.OPEN;
    } else if (t.assigneeId && t.status === TicketStatus.OPEN) {
      await prisma.ticket.updateMany({
        where: { id: t.id, saccoId: tenant.saccoId },
        data: { status: TicketStatus.IN_PROGRESS },
      });
      t.status = TicketStatus.IN_PROGRESS;
    }
  }

  return tickets;
}

const VALID_TICKET_SEVERITIES = new Set<string>(Object.values(TicketSeverity));

export async function createTenantManualTicket(params: {
  tenant: TenantContext;
  vendorId: unknown;
  severity: unknown;
  summary: unknown;
  description?: unknown;
}) {
  const { tenant, vendorId, severity, summary, description } = params;

  const cleanVendorId =
    typeof vendorId === "string" ? vendorId.trim() : "";
  const cleanSummary = typeof summary === "string" ? summary.trim() : "";
  const cleanSeverity =
    typeof severity === "string" ? severity.trim().toUpperCase() : "";
  const cleanDescription =
    typeof description === "string" ? description.trim() : "";

  if (!cleanVendorId || !cleanSeverity || !cleanSummary) {
    throw new SettlementValidationError(
      "vendorId, severity, and summary are required.",
      400
    );
  }

  if (!VALID_TICKET_SEVERITIES.has(cleanSeverity)) {
    throw new SettlementValidationError(
      "Invalid severity. Expected LOW, MEDIUM, HIGH, or CRITICAL.",
      400
    );
  }

  const vendor = await prisma.vendor.findUnique({
    where: { id: cleanVendorId },
    select: { id: true },
  });

  if (!vendor) {
    throw new SettlementValidationError("Vendor not found.", 404);
  }

  const validSeverity = cleanSeverity as TicketSeverity;
  const slaHours: Record<TicketSeverity, number> = {
    CRITICAL: 4,
    HIGH: 8,
    MEDIUM: 12,
    LOW: 24,
  };
  const slaBreachAt = new Date(
    Date.now() + slaHours[validSeverity] * 60 * 60 * 1000
  );

  return prisma.ticket.create({
    data: {
      saccoId: tenant.saccoId,
      vendorId: vendor.id,
      source: TicketSource.SYSTEM,
      severity: validSeverity,
      summary: cleanSummary,
      description: cleanDescription,
      slaBreachAt,
    },
  });
}

export async function listMemberRequests(tenant: TenantContext) {
  return prisma.ticket.findMany({
    where: {
      memberId: tenant.userId,
      saccoId: tenant.saccoId,
      source: TicketSource.MEMBER_APP,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function createMemberSupportRequest(params: {
  tenant: TenantContext;
  category?: unknown;
  summary: unknown;
  description: unknown;
  escalatedTransactionIds?: unknown;
}) {
  const { tenant, category, summary, description, escalatedTransactionIds } =
    params;

  const cleanSummary = typeof summary === "string" ? summary.trim() : "";
  const cleanDescription =
    typeof description === "string" ? description.trim() : "";

  if (!cleanSummary || !cleanDescription) {
    throw new SettlementValidationError(
      "Summary and Description are required.",
      400
    );
  }

  const cleanCategory =
    typeof category === "string" && category.trim().length > 0
      ? category.trim()
      : "GENERAL";

  const uniqueTxnIds = Array.isArray(escalatedTransactionIds)
    ? Array.from(
        new Set(
          escalatedTransactionIds
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean)
        )
      )
    : [];

  if (uniqueTxnIds.length > 0) {
    const ownedCount = await prisma.transaction.count({
      where: {
        id: { in: uniqueTxnIds },
        userId: tenant.userId,
        saccoId: tenant.saccoId,
      },
    });

    if (ownedCount !== uniqueTxnIds.length) {
      throw new SettlementValidationError(
        "One or more referenced transactions do not belong to your account.",
        400
      );
    }
  }

  const severity = deriveSeverity(cleanCategory);
  const slaBreachAt = deriveSlaDeadline(severity);

  return prisma.ticket.create({
    data: {
      saccoId: tenant.saccoId,
      memberId: tenant.userId,
      source: TicketSource.MEMBER_APP,
      category: cleanCategory,
      severity,
      slaBreachAt,
      summary: cleanSummary,
      description: cleanDescription,
      metadata:
        uniqueTxnIds.length > 0
          ? { escalatedTransactionIds: uniqueTxnIds }
          : undefined,
    },
  });
}

function extractEscalatedTransactionIds(raw: Prisma.JsonValue | null): string[] {
  if (!raw) return [];
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return [];
    }
  } else if (typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }

  const list = obj?.escalatedTransactionIds;
  if (!Array.isArray(list)) return [];

  return Array.from(
    new Set(
      list
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

export async function getDevEscalatedTransactions(params: {
  tenant: TenantContext;
  ticketId: string;
}) {
  const { tenant, ticketId } = params;

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      saccoId: true,
      assigneeId: true,
      memberId: true,
      metadata: true,
    },
  });

  if (!ticket) {
    throw new SettlementValidationError("Ticket not found.", 404);
  }

  if (ticket.assigneeId !== tenant.userId) {
    throw new SettlementValidationError(
      "Unauthorized: Ticket assigned to another developer.",
      403
    );
  }

  const uniqueTxnIds = extractEscalatedTransactionIds(ticket.metadata);
  if (uniqueTxnIds.length === 0) {
    return [];
  }

  return prisma.transaction.findMany({
    where: {
      id: { in: uniqueTxnIds },
      saccoId: tenant.saccoId,
      ...(ticket.memberId ? { userId: ticket.memberId } : {}),
    },
    orderBy: { timestamp: "desc" },
  });
}

export async function generateTenantCompliancePdf(tenant: TenantContext) {
  const [telemetry, reports, securityIncidents, financialMetrics] =
    await Promise.all([
      prisma.systemTelemetry.findMany(),
      prisma.complianceReport.findMany({
        where: { saccoId: tenant.saccoId },
        include: { framework: true },
        orderBy: { auditDate: "desc" },
      }),
      prisma.ticket.findMany({
        where: { saccoId: tenant.saccoId, isSecurityIncident: true },
      }),
      prisma.financialMetric.findMany({
        where: { saccoId: tenant.saccoId, metricType: "LIQUIDITY_RATIO" },
      }),
    ]);

  const config: Record<string, string> = {};
  for (const row of telemetry) {
    config[row.key] = row.value;
  }

  let totalDeductions = 0;
  const nowMs = Date.now();
  for (const incident of securityIncidents) {
    const hours = (nowMs - new Date(incident.createdAt).getTime()) / 3_600_000;
    if (!incident.cbkReportedAt && hours > 24) totalDeductions += 2.5;
    if (incident.containsPII && !incident.dpaNotifiedAt && hours > 72) {
      totalDeductions += 5.0;
    }
  }
  for (const metric of financialMetrics) {
    if (metric.isBelowTarget) totalDeductions += 10.0;
  }
  const auditReadiness = Math.max(0, 100.0 - totalDeductions);
  const generatedAt = new Date().toISOString();

  const docHash = createHash("sha256")
    .update(
      JSON.stringify({
        saccoId: tenant.saccoId,
        generatedAt,
        auditReadiness,
        reportCodes: reports.map((r) => r.reportCode),
      })
    )
    .digest("hex");

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595.28, 841.89]);
  const { height } = page.getSize();
  let currentY = height - 50;

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    isBold = false,
    color = rgb(0, 0, 0)
  ) => {
    page.drawText(text, {
      x,
      y,
      size,
      font: isBold ? fontBold : font,
      color,
    });
  };

  page.drawText("CONFIDENTIAL", {
    x: 100,
    y: 300,
    size: 60,
    font: fontBold,
    color: rgb(0.9, 0.9, 0.9),
    rotate: degrees(45),
  });

  drawText(`SACCO Connect ITSM - ${tenant.saccoName}`, 40, currentY, 20, true);
  currentY -= 22;
  drawText(
    "Regulatory Compliance & Audit Readiness Report",
    40,
    currentY,
    13,
    false,
    rgb(0.4, 0.4, 0.4)
  );
  currentY -= 20;
  drawText(`Generated By: ${tenant.name} (${tenant.email})`, 40, currentY, 10);
  currentY -= 15;
  drawText(`Timestamp: ${generatedAt}`, 40, currentY, 10);

  currentY -= 30;
  page.drawRectangle({
    x: 40,
    y: currentY - 10,
    width: 515,
    height: 25,
    color: auditReadiness >= 85 ? rgb(0.9, 1, 0.9) : rgb(1, 0.9, 0.9),
  });
  drawText(
    `LIVE AUDIT READINESS SCORE: ${auditReadiness.toFixed(1)}%`,
    50,
    currentY - 2,
    12,
    true
  );

  currentY -= 50;
  drawText("Infrastructure Declaration:", 40, currentY, 12, true);
  currentY -= 15;
  drawText(
    `Data Localization: ${config["DATA_LOCALIZATION"] || "N/A"}`,
    40,
    currentY,
    10
  );
  currentY -= 15;
  drawText(
    `Encryption Standard: ${config["ENCRYPTION_STANDARD"] || "N/A"}`,
    40,
    currentY,
    10
  );
  currentY -= 15;
  drawText(
    `Retention Policy: ${config["RETENTION_POLICY"] || "N/A"}`,
    40,
    currentY,
    10
  );

  currentY -= 40;
  drawText("Formal Audit Ledger (System Generated):", 40, currentY, 12, true);
  currentY -= 20;

  const headers = ["Report ID", "Framework", "Status", "Audit Date"];
  const colX = [40, 160, 320, 440];

  headers.forEach((header, i) => drawText(header, colX[i], currentY, 10, true));
  currentY -= 10;
  page.drawLine({
    start: { x: 40, y: currentY },
    end: { x: 555, y: currentY },
    thickness: 1,
    color: rgb(0.7, 0.7, 0.7),
  });
  currentY -= 15;

  for (const r of reports) {
    if (currentY < 50) {
      page = pdfDoc.addPage([595.28, 841.89]);
      currentY = height - 50;
      headers.forEach((header, i) =>
        drawText(header, colX[i], currentY, 10, true)
      );
      currentY -= 10;
      page.drawLine({
        start: { x: 40, y: currentY },
        end: { x: 555, y: currentY },
        thickness: 1,
        color: rgb(0.7, 0.7, 0.7),
      });
      currentY -= 15;
    }

    drawText(r.reportCode.substring(0, 18), colX[0], currentY, 9);
    drawText(r.framework.abbreviation, colX[1], currentY, 9);
    drawText(r.status, colX[2], currentY, 9);
    drawText(new Date(r.auditDate).toLocaleDateString(), colX[3], currentY, 9);
    currentY -= 15;
  }

  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    p.drawText(
      `Doc Hash: ${docHash.slice(0, 16)}... | Page ${idx + 1} of ${pages.length}`,
      {
        x: 40,
        y: 20,
        size: 8,
        font,
        color: rgb(0.5, 0.5, 0.5),
      }
    );
  });

  const pdfBytes = await pdfDoc.save();
  const filename = `${tenant.saccoSlug}_Compliance_Report_${Date.now()}.pdf`;

  return {
    pdfBytes,
    auditReadiness,
    saccoName: tenant.saccoName,
    saccoSlug: tenant.saccoSlug,
    reportCount: reports.length,
    docHash,
    filename,
  };
}

// ============================================================================
// SUBPHASE 8F: LIVE ON-CHAIN BALANCE RECONCILER (DEVELOPER PORTAL)
// ============================================================================

export interface BalanceReconciliationResult {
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

export async function reconcileDeveloperTicketBalance(
  tenant: TenantContext,
  ticketId: string
): Promise<BalanceReconciliationResult> {
  const cleanTicketId = ticketId.trim();
  if (!cleanTicketId) {
    throw new SettlementValidationError(
      "ticketId query parameter is required.",
      400
    );
  }

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: cleanTicketId,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      saccoId: true,
      assigneeId: true,
      memberId: true,
      metadata: true,
    },
  });

  if (!ticket) {
    throw new SettlementValidationError("Ticket not found.", 404);
  }

  if (ticket.assigneeId !== tenant.userId) {
    throw new SettlementValidationError(
      "Forbidden: Ticket is not assigned to you.",
      403
    );
  }

  // Resolve target member from ticket.memberId or first escalated transaction in this SACCO
  let resolvedMemberId = ticket.memberId;
  if (!resolvedMemberId) {
    const escalatedTxnIds = extractEscalatedTransactionIds(ticket.metadata);
    if (escalatedTxnIds.length > 0) {
      const tx = await prisma.transaction.findFirst({
        where: {
          id: { in: escalatedTxnIds },
          saccoId: tenant.saccoId,
        },
        select: { userId: true },
        orderBy: { timestamp: "desc" },
      });
      resolvedMemberId = tx?.userId ?? null;
    }
  }

  const checkedAt = new Date().toISOString();

  if (resolvedMemberId) {
    const member = await prisma.user.findFirst({
      where: {
        id: resolvedMemberId,
        saccoId: tenant.saccoId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        memberWallet: {
          select: {
            withdrawableBalance: true,
            stellarPublicKey: true,
          },
        },
      },
    });

    if (member) {
      const targetLabel = `${member.name} (${member.email})`;
      const dbWithdrawableBalance = member.memberWallet?.withdrawableBalance ?? 0;
      const publicKey = member.memberWallet?.stellarPublicKey ?? null;

      if (!publicKey) {
        return {
          scope: "MEMBER",
          targetLabel,
          publicKey: null,
          explorerUrl: null,
          horizonUrl: null,
          dbWithdrawableBalance,
          onChainKesBalance: null,
          onChainXlmBalance: null,
          accountExists: false,
          hasKesTrustline: false,
          deltaKes: null,
          status: "UNPROVISIONED",
          checkedAt,
        };
      }

      let onChain;
      try {
        onChain = await getOnChainBalances(publicKey);
      } catch (error) {
        console.error("Horizon Member Balance Reconciliation Error:", error);
        throw new SettlementValidationError(
          "Stellar Horizon Testnet is temporarily unreachable. Please retry.",
          503
        );
      }

      const deltaKes = Number(
        (onChain.kesBalance - dbWithdrawableBalance).toFixed(7)
      );
      const status = Math.abs(deltaKes) < 0.005 ? "MATCHED" : "DRIFT";

      return {
        scope: "MEMBER",
        targetLabel,
        publicKey,
        explorerUrl: getStellarAccountUrl(publicKey),
        horizonUrl: `${getStellarHorizonBaseUrl()}/accounts/${encodeURIComponent(publicKey)}`,
        dbWithdrawableBalance,
        onChainKesBalance: onChain.kesBalance,
        onChainXlmBalance: onChain.xlmBalance,
        accountExists: onChain.exists,
        hasKesTrustline: onChain.hasKesTrustline,
        deltaKes,
        status,
        checkedAt,
      };
    }
  }

  // Fallback: pure vendor / infrastructure incident -> reconcile SACCO Treasury wallet
  const treasuryPublicKey = tenant.treasuryPublicKey;
  let onChain;
  try {
    onChain = await getOnChainBalances(treasuryPublicKey);
  } catch (error) {
    console.error("Horizon Treasury Balance Reconciliation Error:", error);
    throw new SettlementValidationError(
      "Stellar Horizon Testnet is temporarily unreachable. Please retry.",
      503
    );
  }

  return {
    scope: "TREASURY",
    targetLabel: `${tenant.saccoName} Treasury`,
    publicKey: treasuryPublicKey,
    explorerUrl: getStellarAccountUrl(treasuryPublicKey),
    horizonUrl: `${getStellarHorizonBaseUrl()}/accounts/${encodeURIComponent(treasuryPublicKey)}`,
    dbWithdrawableBalance: null,
    onChainKesBalance: onChain.kesBalance,
    onChainXlmBalance: onChain.xlmBalance,
    accountExists: onChain.exists,
    hasKesTrustline: onChain.hasKesTrustline,
    deltaKes: null,
    status: onChain.exists && onChain.hasKesTrustline ? "MATCHED" : "DRIFT",
    checkedAt,
  };
}

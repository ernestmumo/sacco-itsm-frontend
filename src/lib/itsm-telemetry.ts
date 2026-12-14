import {
  Prisma,
  TicketSeverity,
  TicketSource,
  TicketStatus,
  TransactionStatus,
  TransactionType,
  VendorStatus,
} from "@prisma/client";
import { ensureMemberOnChainWallet } from "@/lib/member-wallet";
import { prisma } from "@/lib/prisma";
import { SettlementValidationError } from "@/lib/settlement";
import type { TenantContext } from "@/lib/tenant";
import { africastalkingHealthProbe } from "@/lib/vendors/africastalking";
import { cbsHealthProbe } from "@/lib/vendors/cbs";
import {
  StellarSettlementError,
  buildStellarMemo,
  executeStellarSettlement,
  getOnChainBalances,
  logStellarFailureTelemetry,
  normalizeStellarError,
  stellarHealthProbe,
} from "@/lib/vendors/stellar";

// ============================================================================
// SUBPHASE 7A: TELEMETRY FAN-OUT, STELLAR DIAGNOSTICS, CHAOS & LIVE WEBHOOKS
// ============================================================================

export type VendorProbeFn = () => Promise<{
  statusCode: number;
  latencyMs: number;
}>;

export interface TelemetryVendorResult {
  vendor: string;
  latency: number;
  statusCode: number;
  status: VendorStatus;
  ticketsCreated: string[];
  suppressedFlap?: boolean;
}

export interface TelemetrySweepResult {
  success: true;
  cached: boolean;
  results: TelemetryVendorResult[];
  ticketsCreated: string[];
}

const TELEMETRY_COOLDOWN_MS = 5_000;
const TELEMETRY_TICKET_SLA_MS = 4 * 60 * 60 * 1000; // 4-hour SLA
const CHAOS_OVERBALANCE_KES = 99_999_999;

const SYSTEMIC_CODES = new Set<string>([
  "tx_too_late",
  "tx_insufficient_fee",
  "tx_internal_error",
  "horizon_timeout",
  "horizon_network_error",
]);

const globalForTelemetry = globalThis as unknown as {
  telemetryCronInFlight: Promise<TelemetrySweepResult> | undefined;
  telemetryCronLastRunMs: number | undefined;
  telemetryCronLastResult: TelemetrySweepResult | undefined;
};

const DEFAULT_PROBE_STRATEGY: Record<string, VendorProbeFn> = {
  "stellar-horizon": stellarHealthProbe,
  "ussd-gateway": africastalkingHealthProbe,
  "fintech-cbs": cbsHealthProbe,
};

async function executeTelemetrySweepCore(options?: {
  probeOverrides?: Partial<Record<string, VendorProbeFn>>;
  requireConsecutiveFailures?: boolean;
}): Promise<TelemetrySweepResult> {
  const probeOverrides = options?.probeOverrides;
  const requireConsecutiveFailures = options?.requireConsecutiveFailures ?? true;

  const vendors = await prisma.vendor.findMany({
    where: {
      status: {
        in: [
          VendorStatus.OPERATIONAL,
          VendorStatus.DEGRADED,
          VendorStatus.OUTAGE,
        ],
      },
    },
    include: { slaContract: true },
  });

  const probeTargets = vendors
    .map((vendor) => {
      if (!vendor.slaContract) return null;
      const probeFn =
        probeOverrides?.[vendor.slug] ?? DEFAULT_PROBE_STRATEGY[vendor.slug];
      if (!probeFn) return null;
      return { vendor, slaContract: vendor.slaContract, probeFn };
    })
    .filter(
      (
        item
      ): item is {
        vendor: (typeof vendors)[number];
        slaContract: NonNullable<(typeof vendors)[number]["slaContract"]>;
        probeFn: VendorProbeFn;
      } => item !== null
    );

  // Execute all vendor network probes concurrently (cuts sweep time from sum -> max)
  const probedEntries = await Promise.all(
    probeTargets.map(async (target) => {
      const probeResult = await target.probeFn();
      return { ...target, probeResult };
    })
  );

  let activeSaccos: Array<{ id: string; name: string; slug: string }> | null =
    null;

  const results: TelemetryVendorResult[] = [];
  const allTicketsCreated: string[] = [];

  // Persist TelemetryLogs, Vendor.status transitions, and deduplicated Tickets sequentially
  for (const { vendor, slaContract, probeResult } of probedEntries) {
    const { statusCode: rawStatusCode, latencyMs: actualLatency } = probeResult;

    const isDegraded =
      rawStatusCode >= 500 || actualLatency > slaContract.maxLatencyMs;
    const loggedStatusCode =
      isDegraded && rawStatusCode === 200 ? 504 : rawStatusCode;

    // DB-backed 2-consecutive-sweep hysteresis check (stateless, uses @@index([vendorId, timestamp]))
    let isConfirmedDegraded = isDegraded;
    let suppressedFlap = false;

    if (isDegraded && requireConsecutiveFailures) {
      const previousLog = await prisma.telemetryLog.findFirst({
        where: { vendorId: vendor.id },
        orderBy: { timestamp: "desc" },
        select: { isDegraded: true },
      });

      const wasAlreadyDegraded =
        previousLog?.isDegraded === true ||
        vendor.status === VendorStatus.DEGRADED ||
        vendor.status === VendorStatus.OUTAGE;

      if (!wasAlreadyDegraded) {
        isConfirmedDegraded = false;
        suppressedFlap = true;
      }
    }

    const vendorTicketsCreated: string[] = [];

    if (isConfirmedDegraded) {
      if (!activeSaccos) {
        activeSaccos = await prisma.sacco.findMany({
          where: { isActive: true },
          select: { id: true, name: true, slug: true },
        });
      }

      const slaBreachAt = new Date(Date.now() + TELEMETRY_TICKET_SLA_MS);
      const category =
        vendor.slug === "stellar-horizon"
          ? "STELLAR_SETTLEMENT_FAILURE"
          : "VENDOR_OUTAGE";

      for (const sacco of activeSaccos) {
        const existingTicket = await prisma.ticket.findFirst({
          where: {
            vendorId: vendor.id,
            saccoId: sacco.id,
            status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
          },
          select: { id: true },
        });

        if (!existingTicket) {
          const created = await prisma.ticket.create({
            data: {
              saccoId: sacco.id,
              vendorId: vendor.id,
              source: TicketSource.SYSTEM,
              category,
              severity: TicketSeverity.CRITICAL,
              status: TicketStatus.OPEN,
              slaBreachAt,
              summary: `Automated Alert: ${vendor.name} is DEGRADED. Ping was ${actualLatency}ms (Limit: ${slaContract.maxLatencyMs}ms).`,
              description: `This ticket was automatically generated for ${sacco.name} by the Telemetry Engine due to a sustained SLA breach detection. The live health probe returned status ${loggedStatusCode}.`,
              metadata: {
                vendorSlug: vendor.slug,
                latencyMs: actualLatency,
                maxLatencyMs: slaContract.maxLatencyMs,
                statusCode: loggedStatusCode,
              },
            },
            select: { id: true },
          });
          vendorTicketsCreated.push(created.id);
          allTicketsCreated.push(created.id);
        }
      }
    }

    // Always record raw telemetry truthfully for charts and historical uptime
    await prisma.telemetryLog.create({
      data: {
        vendorId: vendor.id,
        latencyMs: actualLatency,
        statusCode: loggedStatusCode,
        isDegraded,
      },
    });

    const newStatus = isConfirmedDegraded
      ? VendorStatus.DEGRADED
      : VendorStatus.OPERATIONAL;

    if (vendor.status !== newStatus) {
      await prisma.vendor.update({
        where: { id: vendor.id },
        data: { status: newStatus },
      });
    }

    results.push({
      vendor: vendor.slug,
      latency: actualLatency,
      statusCode: loggedStatusCode,
      status: newStatus,
      ticketsCreated: vendorTicketsCreated,
      ...(suppressedFlap ? { suppressedFlap: true } : {}),
    });
  }

  return {
    success: true,
    cached: false,
    results,
    ticketsCreated: allTicketsCreated,
  };
}

export async function runTelemetrySweep(options?: {
  force?: boolean;
  probeOverrides?: Partial<Record<string, VendorProbeFn>>;
  requireConsecutiveFailures?: boolean;
}): Promise<TelemetrySweepResult> {
  const force = Boolean(options?.force);
  const hasOverrides = Boolean(options?.probeOverrides);
  const requireConsecutiveFailures =
    options?.requireConsecutiveFailures ?? !hasOverrides;

  if (hasOverrides) {
    return executeTelemetrySweepCore({
      probeOverrides: options?.probeOverrides,
      requireConsecutiveFailures,
    });
  }

  if (!force) {
    if (globalForTelemetry.telemetryCronInFlight) {
      return globalForTelemetry.telemetryCronInFlight;
    }

    const lastRun = globalForTelemetry.telemetryCronLastRunMs ?? 0;
    if (
      globalForTelemetry.telemetryCronLastResult &&
      Date.now() - lastRun < TELEMETRY_COOLDOWN_MS
    ) {
      return {
        ...globalForTelemetry.telemetryCronLastResult,
        cached: true,
      };
    }
  }

  const runPromise = executeTelemetrySweepCore({ requireConsecutiveFailures })
    .then((result) => {
      globalForTelemetry.telemetryCronLastRunMs = Date.now();
      globalForTelemetry.telemetryCronLastResult = result;
      return result;
    })
    .finally(() => {
      if (globalForTelemetry.telemetryCronInFlight === runPromise) {
        globalForTelemetry.telemetryCronInFlight = undefined;
      }
    });

  globalForTelemetry.telemetryCronInFlight = runPromise;
  return runPromise;
}

export async function getStellarDiagnosticsFeed(tenant: TenantContext) {
  const [probe, logs] = await Promise.all([
    stellarHealthProbe(),
    prisma.webhookLog.findMany({
      where: {
        vendor: { slug: "stellar-horizon" },
        OR: [{ saccoId: tenant.saccoId }, { saccoId: null }],
      },
      orderBy: { timestamp: "desc" },
      take: 25,
    }),
  ]);

  return { probe, logs };
}

export async function ingestStellarDiagnosticAlert(params: {
  tenant: TenantContext | null;
  isSecretAuth: boolean;
  body: Record<string, unknown>;
}) {
  const { tenant, isSecretAuth, body } = params;

  const txResultCode =
    typeof body.txResultCode === "string" ? body.txResultCode.trim() : "";
  if (!txResultCode) {
    throw new SettlementValidationError("txResultCode is required.", 400);
  }

  const opResultCodes = Array.isArray(body.opResultCodes)
    ? body.opResultCodes
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  const resultXdr =
    typeof body.resultXdr === "string" && body.resultXdr.trim().length > 0
      ? body.resultXdr.trim()
      : null;

  const httpStatus =
    typeof body.httpStatus === "number" && Number.isFinite(body.httpStatus)
      ? Math.trunc(body.httpStatus)
      : 500;

  const message =
    typeof body.message === "string" && body.message.trim().length > 0
      ? body.message.trim()
      : `Stellar diagnostic alert (${txResultCode})`;

  const targetEndpoint =
    typeof body.targetEndpoint === "string" &&
    body.targetEndpoint.trim().length > 0
      ? body.targetEndpoint.trim()
      : "/api/webhooks/stellar";

  const memo =
    typeof body.memo === "string" && body.memo.trim().length > 0
      ? body.memo.trim()
      : undefined;
  const fromPublicKey =
    typeof body.fromPublicKey === "string" && body.fromPublicKey.trim().length > 0
      ? body.fromPublicKey.trim()
      : undefined;
  const toPublicKey =
    typeof body.toPublicKey === "string" && body.toPublicKey.trim().length > 0
      ? body.toPublicKey.trim()
      : undefined;
  const amount =
    typeof body.amount === "number" && Number.isFinite(body.amount)
      ? body.amount
      : undefined;

  let targetSaccoIds: string[] = [];

  if (tenant) {
    // Portal callers are strictly locked to their own SACCO
    targetSaccoIds = [tenant.saccoId];
  } else if (isSecretAuth) {
    const reqSaccoId =
      typeof body.saccoId === "string" ? body.saccoId.trim() : "";
    const reqSaccoSlug =
      typeof body.saccoSlug === "string" ? body.saccoSlug.trim() : "";

    if (reqSaccoId || reqSaccoSlug) {
      const sacco = await prisma.sacco.findFirst({
        where: {
          isActive: true,
          ...(reqSaccoId ? { id: reqSaccoId } : { slug: reqSaccoSlug }),
        },
        select: { id: true },
      });

      if (!sacco) {
        throw new SettlementValidationError(
          "Target active SACCO not found.",
          404
        );
      }
      targetSaccoIds = [sacco.id];
    } else {
      const activeSaccos = await prisma.sacco.findMany({
        where: { isActive: true },
        select: { id: true },
      });
      targetSaccoIds = activeSaccos.map((s) => s.id);
    }
  } else {
    throw new SettlementValidationError("Unauthorized.", 403);
  }

  const isSystemic =
    body.isSystemic === true ||
    SYSTEMIC_CODES.has(txResultCode) ||
    httpStatus >= 500 ||
    httpStatus === 429;

  const syntheticError = new StellarSettlementError(message, {
    txResultCode,
    opResultCodes,
    resultXdr,
    httpStatus,
    isSystemic,
  });

  for (const saccoId of targetSaccoIds) {
    await logStellarFailureTelemetry({
      error: syntheticError,
      saccoId,
      targetEndpoint,
      memo,
      fromPublicKey,
      toPublicKey,
      amount,
    });
  }

  return {
    loggedCount: targetSaccoIds.length,
    targetSaccoIds,
    txResultCode,
    isSystemic,
  };
}

export async function simulateUnderfundedHorizonFailure(tenant: TenantContext) {
  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const balances = await getOnChainBalances(wallet.stellarPublicKey);

  if (balances.xlmBalance < 1.5) {
    throw new SettlementValidationError(
      "Insufficient XLM fee headroom on wallet for chaos simulation.",
      400
    );
  }

  const memoText = buildStellarMemo("CHAOS-UF", tenant.userId.slice(0, 8));

  // Intentionally submit an over-balance payment to Horizon WITHOUT touching DB withdrawableBalance
  let stellarErr: StellarSettlementError | null = null;
  try {
    await executeStellarSettlement({
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: tenant.treasuryPublicKey,
      amount: CHAOS_OVERBALANCE_KES,
      memoText,
    });
  } catch (err) {
    stellarErr = normalizeStellarError(err, "Chaos simulation");
  }

  if (!stellarErr) {
    throw new Error(
      "Over-balance chaos transaction unexpectedly succeeded on Horizon."
    );
  }

  const failedTx = await prisma.transaction.create({
    data: {
      userId: tenant.userId,
      saccoId: tenant.saccoId,
      amount: CHAOS_OVERBALANCE_KES,
      type: TransactionType.SHARE_PURCHASE,
      status: TransactionStatus.FAILED,
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: tenant.treasuryPublicKey,
      stellarMemo: memoText,
      assetCode: "KES",
      metadata: {
        simulatedChaos: true,
        failureReason: stellarErr.message,
        txResultCode: stellarErr.txResultCode,
        opResultCodes: stellarErr.opResultCodes,
        resultXdr: stellarErr.resultXdr,
        httpStatus: stellarErr.httpStatus,
      },
    },
  });

  await logStellarFailureTelemetry({
    error: stellarErr,
    saccoId: tenant.saccoId,
    targetEndpoint: "/api/debug/simulate-failure",
    memo: memoText,
    fromPublicKey: wallet.stellarPublicKey,
    toPublicKey: tenant.treasuryPublicKey,
    amount: CHAOS_OVERBALANCE_KES,
  });

  return {
    transaction: failedTx,
    diagnostics: {
      txResultCode: stellarErr.txResultCode,
      opResultCodes: stellarErr.opResultCodes,
      resultXdr: stellarErr.resultXdr,
      httpStatus: stellarErr.httpStatus,
    },
  };
}

function buildPhoneCandidates(rawPhone: string | undefined): string[] {
  if (!rawPhone) return [];
  const trimmed = rawPhone.trim();
  if (!trimmed) return [];

  const set = new Set<string>([trimmed]);
  if (trimmed.startsWith("+")) {
    set.add(trimmed.slice(1));
  } else {
    set.add(`+${trimmed}`);
  }
  if (trimmed.startsWith("0") && trimmed.length >= 10) {
    set.add(`+254${trimmed.slice(1)}`);
    set.add(`254${trimmed.slice(1)}`);
  }
  return Array.from(set);
}

export async function processAfricasTalkingWebhookPayload(
  payload: Record<string, string>
) {
  const vendor = await prisma.vendor.findUnique({
    where: { slug: "ussd-gateway" },
    select: { id: true, name: true },
  });

  if (!vendor) {
    throw new SettlementValidationError(
      "USSD Gateway vendor not found in DB.",
      404
    );
  }

  if (!payload.errorMessage && payload.status !== "Failed") {
    return { healthy: true as const, ticketIds: [] as string[], saccoScoped: false };
  }

  const errorMessage =
    payload.errorMessage || "USSD Session dropped unexpectedly";
  const phoneNumber = payload.phoneNumber || "Unknown Number";
  const slaDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000);

  let resolvedSaccoId: string | null = null;
  let resolvedMemberId: string | null = null;

  const phoneCandidates = buildPhoneCandidates(payload.phoneNumber);
  if (phoneCandidates.length > 0) {
    const matchedUser = await prisma.user.findFirst({
      where: { phoneNumber: { in: phoneCandidates } },
      select: { id: true, saccoId: true },
    });
    if (matchedUser) {
      resolvedSaccoId = matchedUser.saccoId;
      resolvedMemberId = matchedUser.id;
    }
  }

  if (!resolvedSaccoId && (payload.saccoId || payload.saccoSlug)) {
    const sacco = await prisma.sacco.findFirst({
      where: {
        isActive: true,
        ...(payload.saccoId
          ? { id: payload.saccoId.trim() }
          : { slug: payload.saccoSlug.trim() }),
      },
      select: { id: true },
    });
    resolvedSaccoId = sacco?.id ?? null;
  }

  const ticketIds: string[] = [];

  if (resolvedSaccoId) {
    const ticket = await prisma.ticket.create({
      data: {
        saccoId: resolvedSaccoId,
        vendorId: vendor.id,
        memberId: resolvedMemberId,
        source: TicketSource.VENDOR,
        category: "VENDOR_OUTAGE",
        severity: TicketSeverity.MEDIUM,
        summary: `USSD Error on ${phoneNumber}: ${errorMessage}`,
        description: `Raw Payload Received from Africa's Talking:\n\n${JSON.stringify(payload, null, 2)}`,
        status: TicketStatus.OPEN,
        slaBreachAt: slaDeadline,
      },
      select: { id: true },
    });
    ticketIds.push(ticket.id);

    await prisma.webhookLog.create({
      data: {
        vendorId: vendor.id,
        saccoId: resolvedSaccoId,
        eventType: "AT_USSD_CALLBACK",
        targetEndpoint: "/api/webhooks/africastalking",
        payload: payload as Prisma.InputJsonObject,
        errorMessage,
        statusCode: payload.status || "DROPPED",
      },
    });

    return { healthy: false as const, ticketIds, saccoScoped: true };
  }

  // Global unmatched USSD error: fan out 1 deduplicated ticket per active SACCO
  const activeSaccos = await prisma.sacco.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  for (const sacco of activeSaccos) {
    const existing = await prisma.ticket.findFirst({
      where: {
        vendorId: vendor.id,
        saccoId: sacco.id,
        status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
      },
      select: { id: true },
    });
    if (!existing) {
      const ticket = await prisma.ticket.create({
        data: {
          saccoId: sacco.id,
          vendorId: vendor.id,
          source: TicketSource.VENDOR,
          category: "VENDOR_OUTAGE",
          severity: TicketSeverity.MEDIUM,
          summary: `USSD Error on ${phoneNumber}: ${errorMessage}`,
          description: `Raw Payload Received from Africa's Talking:\n\n${JSON.stringify(payload, null, 2)}`,
          status: TicketStatus.OPEN,
          slaBreachAt: slaDeadline,
        },
        select: { id: true },
      });
      ticketIds.push(ticket.id);
    }
  }

  await prisma.webhookLog.create({
    data: {
      vendorId: vendor.id,
      saccoId: null,
      eventType: "AT_USSD_CALLBACK",
      targetEndpoint: "/api/webhooks/africastalking",
      payload: payload as Prisma.InputJsonObject,
      errorMessage,
      statusCode: payload.status || "DROPPED",
    },
  });

  return { healthy: false as const, ticketIds, saccoScoped: false };
}

export async function processFintechCbsWebhookPayload(
  payload: Record<string, unknown>
) {
  const vendor = await prisma.vendor.findUnique({
    where: { slug: "fintech-cbs" },
    select: { id: true, name: true },
  });

  if (!vendor) {
    throw new SettlementValidationError("CBS vendor not found.", 404);
  }

  if (payload.status === "SUCCESS") {
    return { healthy: true as const, ticketIds: [] as string[], saccoScoped: false };
  }

  const errorMessage =
    typeof payload.errorDetails === "string" && payload.errorDetails.trim()
      ? payload.errorDetails.trim()
      : "Unknown Core Banking Error";
  const statusCode =
    typeof payload.status === "string" && payload.status.trim()
      ? payload.status.trim()
      : "500";
  const slaDeadline = new Date(Date.now() + 60 * 60 * 1000);

  let resolvedSaccoId: string | null = null;
  let resolvedMemberId: string | null = null;

  if (typeof payload.memberId === "string" && payload.memberId.trim()) {
    const matchedMember = await prisma.user.findUnique({
      where: { id: payload.memberId.trim() },
      select: { id: true, saccoId: true },
    });
    if (matchedMember) {
      resolvedSaccoId = matchedMember.saccoId;
      resolvedMemberId = matchedMember.id;
    }
  }

  if (
    !resolvedSaccoId &&
    ((typeof payload.saccoId === "string" && payload.saccoId.trim()) ||
      (typeof payload.saccoSlug === "string" && payload.saccoSlug.trim()))
  ) {
    const sacco = await prisma.sacco.findFirst({
      where: {
        isActive: true,
        ...(typeof payload.saccoId === "string" && payload.saccoId.trim()
          ? { id: payload.saccoId.trim() }
          : { slug: String(payload.saccoSlug).trim() }),
      },
      select: { id: true },
    });
    resolvedSaccoId = sacco?.id ?? null;
  }

  const ticketIds: string[] = [];

  if (resolvedSaccoId) {
    const ticket = await prisma.ticket.create({
      data: {
        saccoId: resolvedSaccoId,
        vendorId: vendor.id,
        memberId: resolvedMemberId,
        source: TicketSource.VENDOR,
        category: "VENDOR_OUTAGE",
        severity: TicketSeverity.CRITICAL,
        summary: `CBS Core Error: ${errorMessage}`,
        description: `Raw Payload Received:\n\n${JSON.stringify(payload, null, 2)}`,
        status: TicketStatus.OPEN,
        slaBreachAt: slaDeadline,
      },
      select: { id: true },
    });
    ticketIds.push(ticket.id);

    await prisma.webhookLog.create({
      data: {
        vendorId: vendor.id,
        saccoId: resolvedSaccoId,
        eventType: "CORE_BANKING_CALLBACK",
        targetEndpoint: "/api/webhooks/fintech-cbs",
        payload: payload as Prisma.InputJsonObject,
        errorMessage,
        statusCode,
      },
    });

    return { healthy: false as const, ticketIds, saccoScoped: true };
  }

  // Global CBS outage: fan out 1 deduplicated CRITICAL ticket per active SACCO
  const activeSaccos = await prisma.sacco.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  for (const sacco of activeSaccos) {
    const existing = await prisma.ticket.findFirst({
      where: {
        vendorId: vendor.id,
        saccoId: sacco.id,
        status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
      },
      select: { id: true },
    });

    if (!existing) {
      const ticket = await prisma.ticket.create({
        data: {
          saccoId: sacco.id,
          vendorId: vendor.id,
          source: TicketSource.VENDOR,
          category: "VENDOR_OUTAGE",
          severity: TicketSeverity.CRITICAL,
          summary: `CBS Core Error: ${errorMessage}`,
          description: `Raw Payload Received:\n\n${JSON.stringify(payload, null, 2)}`,
          status: TicketStatus.OPEN,
          slaBreachAt: slaDeadline,
        },
        select: { id: true },
      });
      ticketIds.push(ticket.id);
    }
  }

  await prisma.webhookLog.create({
    data: {
      vendorId: vendor.id,
      saccoId: null,
      eventType: "CORE_BANKING_CALLBACK",
      targetEndpoint: "/api/webhooks/fintech-cbs",
      payload: payload as Prisma.InputJsonObject,
      errorMessage,
      statusCode,
    },
  });

  return { healthy: false as const, ticketIds, saccoScoped: false };
}

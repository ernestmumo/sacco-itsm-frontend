# SACCO Connect: Stellar Horizon Happy-Eyeballs Timeout & Telemetry Engine Fix (`STELLAR_TELEMETRY_NETWORK_FIX.md`)

> **Scope:** 5 files total — **2 new** (`src/lib/node-network.ts`, `src/instrumentation.ts`) and **3 modified** (`src/lib/vendors/stellar.ts`, `src/lib/itsm-telemetry.ts`, `src/app/(dashboard)/page.tsx`)  
> **Affected Subsystems:** `GET /api/cron/telemetry`, `stellarHealthProbe()`, all `@stellar/stellar-sdk` `Horizon.Server` requests (`axios`), `africastalkingHealthProbe()`, Operations Dashboard status cards, and CLI scripts (`prisma/seed.ts`)  
> **Status:** Diagnosed & Specified (Including 2-Consecutive-Sweep Flap Suppression) — Ready to Implement  
> **Verified Against:** Live Node.js `v22.19.0` runtime introspection (`net`, `dns`, Undici `tls.connect`), Next.js `16.3.8` Instrumentation docs (`node_modules/next/dist/docs/app/guides/instrumentation.md`), and codebase audit of `src/lib/vendors/stellar.ts`, `src/lib/itsm-telemetry.ts`, `src/app/api/cron/telemetry/route.ts`, `src/components/CronSimulator.tsx`, `src/app/(dashboard)/page.tsx`, `src/app/(dashboard)/vendor-slas/page.tsx`, `src/app/(dashboard)/vendor-slas/telemetry/page.tsx`, and `STELLAR_PHASE_7_PLAN.md`.

---

## 1. Problem Summary & Observed Evidence

While running `npm run dev` with the Admin Dashboard open, `CronSimulator` (`src/components/CronSimulator.tsx`) polls `GET /api/cron/telemetry` every 10 seconds. Periodically, the server terminal logs:

```text
❌ Stellar Horizon Health Probe Failed: TypeError: fetch failed
    at async stellarHealthProbe (src/lib/vendors/stellar.ts:531:22)
    at async executeTelemetrySweepCore (src/lib/itsm-telemetry.ts:104:7)
    at async GET (src/app/api/cron/telemetry/route.ts:12:20)
  [cause]: AggregateError {
    code: 'ETIMEDOUT',
    [errors]: [
      Error: connect ETIMEDOUT 18.205.242.226:443
      Error: connect ENETUNREACH 64:ff9b::34c9:53c:443 - Local (:::0)
      Error: connect ETIMEDOUT 52.201.5.60:443
      Error: connect ENETUNREACH 64:ff9b::12cd:f2e2:443 - Local (:::0)
    ]
  }
 GET /api/cron/telemetry 200 in 1428ms (next.js: 3ms, application-code: 1425ms)
```

### Intentional Behavior vs. Actual Bug

| Observation | Intentional or Bug? | Explanation |
|---|---|---|
| `GET /api/cron/telemetry` firing every ~10s | **Intentional** | `CronSimulator` (`src/components/CronSimulator.tsx`) simulates a production cron while the Admin Dashboard is open. |
| Occasional `GET /api/cron/telemetry 200 in 20ms` | **Intentional** | `runTelemetrySweep()` (`src/lib/itsm-telemetry.ts`) enforces a 5-second `TELEMETRY_COOLDOWN_MS` cache (`cached: true`). |
| HTTP `200` right after `❌ Stellar Horizon Health Probe Failed` | **Intentional** | `stellarHealthProbe()` catches the error and returns `{ statusCode: 504, latencyMs }`; the cron route returns `200` because the telemetry sweep successfully recorded the failure. |
| Intermittent `AggregateError [ETIMEDOUT, ENETUNREACH]` finishing in `~1.4s` despite `AbortSignal.timeout(5000)` | **Bug (Root Cause)** | Node.js `v22.19.0` aborts healthy TCP handshakes at `250ms` due to Happy Eyeballs + DNS64 `64:ff9b::/96` records, triggering false-positive `504` `TelemetryLog` rows, depressed dashboard uptime (e.g. `75.00%`), `DEGRADED` status flaps, and spurious `CRITICAL` `STELLAR_SETTLEMENT_FAILURE` tickets across every active SACCO. |
| Healthy sweeps taking `1.7s – 2.6s` | **Suboptimal (Telemetry Engine)** | `executeTelemetrySweepCore()` awaits all 3 vendor probes sequentially in a `for` loop (`Stellar + Africa's Talking + CBS`) instead of concurrently. |

---

## 2. Technical Root-Cause Proof

1. **DNS64 Synthetic IPv6 Injection (`64:ff9b::/96`):**
   - `18.205.242.226` in hex is `12.cd.f2.e2` → `64:ff9b::12cd:f2e2`
   - `52.201.5.60` in hex is `34.c9.05.3c` → `64:ff9b::34c9:53c`
   - `64:ff9b::/96` is the RFC 6052 Well-Known Prefix for DNS64/NAT64. The local DNS resolver synthesizes two IPv6 `AAAA` records alongside the two real IPv4 `A` records of `horizon-testnet.stellar.org`. Because the local Linux host has no IPv6 route, every IPv6 attempt fails immediately (`~0ms`) with `ENETUNREACH` (`errno -101`).
2. **Node.js `v22.19.0` Happy Eyeballs `250ms` Cutoff (Directly Verified):**
   - Runtime defaults on this environment:
     - `dns.getDefaultResultOrder()` = `"verbatim"`
     - `net.getDefaultAutoSelectFamily()` = `true`
     - `net.getDefaultAutoSelectFamilyAttemptTimeout()` = `250` ms
   - Because DNS returns **both** IPv4 and IPv6 families, Node.js `net.connect` activates RFC 8305 Happy Eyeballs and enforces a **`250ms` per-address TCP handshake timeout** before abandoning a candidate with a synthetic `ETIMEDOUT`.
   - From East Africa (`UTC+3`) to Stellar Horizon Testnet (`18.205.242.226` / `52.201.5.60`), normal TCP SYN → SYN-ACK RTT sits right around `200–270ms`. Whenever jitter pushes both IPv4 handshakes past `250ms`, all 4 candidates fail in `~500ms` (`2 × 250ms + 2 × 0ms`), bypassing `AbortSignal.timeout(5000)` completely.
3. **Both `fetch` AND `@stellar/stellar-sdk` Inherit `net` Defaults (Directly Verified):**
   - Node 22's built-in Undici `fetch` passes `autoSelectFamily: undefined` and `autoSelectFamilyAttemptTimeout: undefined` to `tls.connect`, inheriting `net.getDefaultAutoSelectFamilyAttemptTimeout()`.
   - `@stellar/stellar-sdk` uses `axios@1.20.0` over Node `https` → `net.connect`, inheriting the exact same defaults.
   - Therefore, raising `net.setDefaultAutoSelectFamilyAttemptTimeout(2000)` + `dns.setDefaultResultOrder("ipv4first")` protects **both** telemetry probes **and** live Stellar settlement/reconciliation transactions process-wide.

---

## 3. Architectural Decision: What to Include vs. Defer

| Layer | Change | Decision | Rationale |
|---|---|---|---|
| **Layer 1 (Root Cause — Runtime Network Defaults)** | `src/lib/node-network.ts` (`dns.setDefaultResultOrder("ipv4first")` + `net.setDefaultAutoSelectFamilyAttemptTimeout(2000)`), invoked from Next.js 16 `src/instrumentation.ts` (`NEXT_RUNTIME === "nodejs"`) and on load in `src/lib/vendors/stellar.ts` | **Include (Mandatory)** | Fixes the root cause across `fetch()` (health probes, SMS) AND `axios` (`Horizon.Server` settlements, balance checks, `prisma/seed.ts`) with zero `NODE_OPTIONS` configuration required. |
| **Layer 2 (Telemetry Engine — Parallel Probing)** | Run all vendor probes concurrently via `Promise.all` inside `executeTelemetrySweepCore()` (`src/lib/itsm-telemetry.ts`), then run DB persistence/ticket fan-out sequentially per vendor | **Include (Recommended)** | Cuts sweep latency from `sum(latencies)` (`~1.7s–2.6s`) down to `max(latencies)` (`~0.8s–1.1s`), prevents concurrent Prisma write contention, and preserves the exact `TelemetrySweepResult` contract and `probeOverrides` hook. |
| **Layer 3A (Probe Hardening — Budgeted Single Transport Retry + Clean Logging)** | In `stellarHealthProbe()` (`src/lib/vendors/stellar.ts`), retry **once** (after `250ms` backoff) ONLY on thrown transport/network errors within a strict `5,000ms` total budget, and log a single concise diagnostic line instead of a 45-line stack trace | **Include (Recommended)** | Absorbs genuine single-packet Wi-Fi/ISP drops without creating false `504`s or `CRITICAL` tickets; still fast-fails on HTTP `500`/`503` (including stale ledgers) and stays `≤ 5s` total. Because retry lives inside `stellarHealthProbe()`, mocked `probeOverrides` tests remain 100% deterministic. |
| **Layer 3B (Telemetry Engine — DB-Backed 2-Consecutive-Sweep Flap/Hysteresis Guard + Dashboard Status Sync)** | Require **2 consecutive degraded sweeps** (verified statelessly via the indexed latest `TelemetryLog` row in PostgreSQL — zero schema migrations) before flipping `Vendor.status = DEGRADED` or fanning out `CRITICAL` tickets, while still logging every raw ping honestly. Align `resolveVendorStatus()` in `src/app/(dashboard)/page.tsx` to read `vendor.status` so `/` and `/vendor-slas` stay 100% synchronized. Default `requireConsecutiveFailures` to `!hasOverrides` so single-call `probeOverrides` tests keep working and flap suppression can also be tested explicitly. | **Include (Recommended for Live Demos & Production SRE)** | Protects live presentations on variable Wi-Fi/mobile networks against **all** single-tick latency spikes (e.g., an Africa's Talking sandbox `2,300ms` spike over its `2,000ms` SLA or a brief Stellar latency blip — which Layer 1 & 3A alone do not prevent because HTTP `200` succeeded slowly). Mirrors real SRE hysteresis (`Prometheus for:` / Datadog multi-evaluation alerting), survives server restarts/serverless cold starts via DB lookup, and still detects real sustained outages within ~20s (2 ticks). |

---

## 4. Exact Atomic Implementation Specs

### 4.1 New File — `src/lib/node-network.ts`

Idempotent Node.js network configurator safe to call from both Next.js instrumentation and standalone CLI scripts (`tsx prisma/seed.ts`):

```ts
import dns from "node:dns";
import net from "node:net";

const MIN_AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS = 2000;

const globalForNodeNetwork = globalThis as unknown as {
  nodeNetworkDefaultsConfigured?: boolean;
};

/**
 * Mitigates Node.js v20/v22 Happy Eyeballs (RFC 8305) false ETIMEDOUT failures
 * on networks where DNS64 synthesizes unreachable 64:ff9b::/96 IPv6 records
 * alongside IPv4 endpoints with >250ms TCP RTT.
 */
export function configureNodeNetworkDefaults(): void {
  if (globalForNodeNetwork.nodeNetworkDefaultsConfigured) {
    return;
  }

  if (typeof dns.setDefaultResultOrder === "function") {
    dns.setDefaultResultOrder("ipv4first");
  }

  if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function") {
    const current =
      typeof net.getDefaultAutoSelectFamilyAttemptTimeout === "function"
        ? net.getDefaultAutoSelectFamilyAttemptTimeout()
        : 250;

    if (current < MIN_AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS) {
      net.setDefaultAutoSelectFamilyAttemptTimeout(
        MIN_AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS
      );
    }
  }

  globalForNodeNetwork.nodeNetworkDefaultsConfigured = true;
}
```

---

### 4.2 New File — `src/instrumentation.ts`

Next.js 16 calls `register()` once before the server handles requests. Guarding with `process.env.NEXT_RUNTIME === "nodejs"` keeps Edge/Proxy bundles clean per Next.js 16 documentation:

```ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { configureNodeNetworkDefaults } = await import("@/lib/node-network");
    configureNodeNetworkDefaults();
  }
}
```

---

### 4.3 Modified File — `src/lib/vendors/stellar.ts`

1. **Top-level network guard** (ensures `npx tsx prisma/seed.ts` and any script importing `stellar.ts` outside Next.js also applies the fix):
   ```ts
   import { configureNodeNetworkDefaults } from "@/lib/node-network";

   configureNodeNetworkDefaults();
   ```
2. **Concise error formatter + budgeted 1-retry inside `stellarHealthProbe()`** (replacing lines 521–561):
   ```ts
   const HEALTH_PROBE_TOTAL_BUDGET_MS = 5_000;
   const HEALTH_PROBE_PER_ATTEMPT_MAX_MS = 3_500;
   const HEALTH_PROBE_RETRY_BACKOFF_MS = 250;

   function summarizeNetworkError(error: unknown): string {
     if (!(error instanceof Error)) {
       return String(error);
     }
     const cause = (error as Error & { cause?: unknown }).cause;
     if (cause && typeof cause === "object") {
       const causeObj = cause as {
         code?: string;
         message?: string;
         errors?: Array<{ code?: string; address?: string; port?: number }>;
       };
       if (Array.isArray(causeObj.errors) && causeObj.errors.length > 0) {
         const details = causeObj.errors
           .map((e) =>
             `${e.code ?? "ERR"}(${e.address ?? "?"}:${e.port ?? "?"})`
           )
           .join(", ");
         return `${error.message} [${causeObj.code ?? "AggregateError"}: ${details}]`;
       }
       if (causeObj.code || causeObj.message) {
         return `${error.message} [${causeObj.code ?? "ERR"}: ${causeObj.message ?? ""}]`;
       }
     }
     return `${error.name}: ${error.message}`;
   }

   export async function stellarHealthProbe(): Promise<{
     statusCode: number;
     latencyMs: number;
   }> {
     configureNodeNetworkDefaults();

     const { horizonUrl } = getStellarConfig();
     const targetUrl = `${horizonUrl}/ledgers?order=desc&limit=1`;
     const startTime = performance.now();
     const deadline = startTime + HEALTH_PROBE_TOTAL_BUDGET_MS;

     let statusCode = 504;
     let lastError: unknown = null;

     for (let attempt = 1; attempt <= 2; attempt += 1) {
       const remainingMs = Math.floor(deadline - performance.now());
       if (remainingMs <= 200) {
         break;
       }

       const attemptTimeoutMs = Math.min(
         HEALTH_PROBE_PER_ATTEMPT_MAX_MS,
         remainingMs
       );

       try {
         const response = await fetch(targetUrl, {
           method: "GET",
           headers: { Accept: "application/json" },
           signal: AbortSignal.timeout(attemptTimeoutMs),
           cache: "no-store",
         });

         statusCode = response.status;

         if (response.ok) {
           const payload = (await response.json()) as {
             _embedded?: { records?: Array<{ closed_at?: string }> };
           };
           const closedAt = payload?._embedded?.records?.[0]?.closed_at;
           const closedAtMs = closedAt ? Date.parse(closedAt) : Number.NaN;

           if (
             !Number.isFinite(closedAtMs) ||
             Date.now() - closedAtMs > LEDGER_FRESHNESS_MAX_AGE_MS
           ) {
             statusCode = 503;
           }
         }

         lastError = null;
         break; // Received an HTTP response (healthy or 4xx/5xx/stale) — do not retry
       } catch (error) {
         lastError = error;
         statusCode = 504;

         const timeLeftAfterError = deadline - performance.now();
         if (
           attempt < 2 &&
           timeLeftAfterError > HEALTH_PROBE_RETRY_BACKOFF_MS + 400
         ) {
           await new Promise((resolve) =>
             setTimeout(resolve, HEALTH_PROBE_RETRY_BACKOFF_MS)
           );
           continue;
         }
         break;
       }
     }

     if (lastError) {
       console.error(
         `❌ Stellar Horizon Health Probe Failed: ${summarizeNetworkError(lastError)}`
       );
     }

     const latencyMs = Math.floor(performance.now() - startTime);
     return { statusCode, latencyMs };
   }
   ```

---

### 4.4 Modified File — `src/lib/itsm-telemetry.ts`

Upgrade `TelemetryVendorResult`, `executeTelemetrySweepCore()`, and `runTelemetrySweep()` with:
1. **Concurrent vendor probing (`Promise.all`)** followed by sequential DB persistence (cuts sweep latency from `sum` → `max` with zero write contention).
2. **DB-backed 2-consecutive-sweep flap suppression (`requireConsecutiveFailures`):**
   - Queries the single most recent `TelemetryLog` for `vendor.id` (covered by `@@index([vendorId, timestamp])` in `prisma/schema.prisma`) **before** inserting the new `TelemetryLog`.
   - Raw telemetry is **always** recorded truthfully in `TelemetryLog` (so latency charts and historical uptime remain accurate).
   - Escalation (`Vendor.status = DEGRADED` + per-SACCO `CRITICAL` ticket fan-out) fires only when `isConfirmedDegraded` is true:
     - Either `!requireConsecutiveFailures` (explicitly bypassed or default when `probeOverrides` is passed for single-call deterministic tests), **OR**
     - `previousLog?.isDegraded === true` (2nd consecutive degraded sweep), **OR**
     - `vendor.status === VendorStatus.DEGRADED || vendor.status === VendorStatus.OUTAGE` (already degraded and still failing).
   - On a single transient blip (Strike 1 while previously healthy): `suppressedFlap: true` is returned, `Vendor.status` remains `OPERATIONAL`, and no `CRITICAL` tickets are created.
   - On any healthy ping (`!isDegraded`): `Vendor.status` immediately recovers to `OPERATIONAL`.

```ts
export interface TelemetryVendorResult {
  vendor: string;
  latency: number;
  statusCode: number;
  status: VendorStatus;
  ticketsCreated: string[];
  suppressedFlap?: boolean;
}
```

```ts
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
```

And in `runTelemetrySweep()`:

```ts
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
  // ... existing cooldown / single-flight guard ...
  const runPromise = executeTelemetrySweepCore({ requireConsecutiveFailures })
    // ...
```

---

### 4.5 Modified File — `src/app/(dashboard)/page.tsx`

Currently, `resolveVendorStatus` (lines 84–93) derives the dashboard card badge directly from `vendor.latestPing.isDegraded`, overriding `vendor.status`. With 2-consecutive-sweep suppression enabled, a suppressed Strike-1 blip would make `/` show `DEGRADED` while `/vendor-slas` (which reads `vendor.status`) shows `OPERATIONAL`.

Update `resolveVendorStatus` so `/` and `/vendor-slas` use the exact same authoritative `vendor.status` maintained by `executeTelemetrySweepCore()`:

```ts
  const resolveVendorStatus = (
    vendor: (typeof processedVendors)[number] | undefined
  ): string => {
    if (!vendor) return "UNKNOWN";
    return vendor.status || "UNKNOWN";
  };
```

---

## 5. Verification Checklist (Exit Gate)

After implementing the 5 files above:

1. **Static Checks:**
   - `npx tsc --noEmit` → exit code `0`, zero errors.
   - `npx eslint src/lib/node-network.ts src/instrumentation.ts src/lib/vendors/stellar.ts src/lib/itsm-telemetry.ts "src/app/(dashboard)/page.tsx"` → exit code `0`, zero warnings/errors.
2. **Runtime Startup Verification:**
   - Restart `npm run dev` (required so Next.js loads the new `src/instrumentation.ts` hook).
   - Confirm `GET /api/cron/telemetry` sweep duration drops from `~1.7s–2.6s` down to `~0.8s–1.3s` (parallel probing).
3. **Network Stability Soak (2–3 minutes on Admin Dashboard):**
   - Observe 12–18 consecutive `GET /api/cron/telemetry 200` sweeps in the terminal.
   - Confirm zero false-positive `AggregateError [ETIMEDOUT, ENETUNREACH]` errors on Stellar Horizon and zero spurious `Automated Alert: Stellar Horizon Network is DEGRADED` tickets.
   - Confirm `Stellar Horizon Network` remains `OPERATIONAL` on both `/` and `/vendor-slas` and its rolling uptime climbs cleanly as new `200` pings accumulate.
4. **2-Consecutive-Sweep Flap Suppression & Regression Checks:**
   - **Strike 1 (transient blip):** With `requireConsecutiveFailures: true` and a single failed `probeOverride`, confirm `TelemetryLog` records `isDegraded: true`, `result.results[...].suppressedFlap === true`, `Vendor.status` remains `OPERATIONAL` on both `/` and `/vendor-slas`, and **0 tickets** are created.
   - **Strike 2 (sustained outage):** On a 2nd consecutive failed sweep, confirm `Vendor.status` flips to `DEGRADED` on both `/` and `/vendor-slas` and **1 `CRITICAL` ticket per active SACCO** is created (and deduplicated on Strike 3).
   - **Recovery:** On the next healthy sweep, confirm `Vendor.status` flips immediately back to `OPERATIONAL`.
   - **Existing Gate 7A Compatibility:** Confirm `runTelemetrySweep({ probeOverrides: { "stellar-horizon": async () => ({ statusCode: 504, latencyMs: 5000 }) } })` (default `requireConsecutiveFailures: false` when overrides are passed) still triggers immediate single-call per-SACCO `CRITICAL` ticket fan-out.
   - **Live Stellar Rail:** Confirm `GET /api/webhooks/stellar` and live Member FOSA/BOSA Stellar transactions continue to succeed cleanly.

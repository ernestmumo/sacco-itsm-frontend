# SACCO Connect: Phase 7 Atomic Blueprint — Multi-Tenant ITSM Telemetry Fan-Out, Horizon XDR Chaos & Full RBAC Lockdown (`STELLAR_PHASE_7_PLAN.md`)

> **Scope:** Phase 7 ONLY — Blockchain Observability / Chaos Testing + Live Vendor Webhooks + Complete Multi-Tenant Access-Control Lockdown across every ITSM API route and Server Action (**22 files total: 2 new, 20 modified** across `src/app/api/`, `src/app/**/actions.ts`, and `src/lib/`)  
> **Parent Blueprint:** `STELLAR_MIGRATION_PLAN_V2.md`  
> **Status:** Planning Complete — Awaiting User Signal Before Executing Subphase 7A  
> **Prerequisites Completed:** Phase 1 (`src/lib/crypto.ts`), Phase 2 (`prisma/schema.prisma`), Phase 3 (`src/lib/vendors/stellar.ts`), Phase 4 (`prisma/seed.ts`), Phase 5 (`src/lib/auth.ts`, `src/lib/tenant.ts`, `src/lib/member-wallet.ts`, `src/proxy.ts`, `/signup`), & Phase 6 (Subphases 6A–6D — all 20 financial/utility/loan/dividend/refund/export routes live-verified on Stellar Testnet)  
> **Verified Live Against:** Full line-by-line forensic inspection of every route in `src/app/api/`, every `actions.ts` Server Action module, `src/lib/vendors/stellar.ts`, `src/lib/ticket-routing.ts`, `prisma/schema.prisma`, UI callers (`CronSimulator.tsx`, `SimulateFailureButton.tsx`, `ExportPdfButton.tsx`, `NewTicketModal.tsx`, `ActivityInput.tsx`, `MemberActivityInput.tsx`, `AssignAgentDropdown.tsx`), and live `npx tsc --noEmit` diagnostics.

---

## 1. Why the Initial 2-Part Split (7A / 7B, 15 Files) Was Incomplete — Split Into **4 Atomic Subphases (7A → 7B → 7C → 7D, 22 Files)**

The previous 2-part split (`Phase 7A` [3 files] + `Phase 7B` [12 files]) rightly identified that **Blockchain Observability / Chaos Testing** and **Multi-Tenant RBAC Lockdown** are two distinct subsystems and caught `api/member/requests/route.ts`. However, a full line-by-line audit of `src/` and `npx tsc --noEmit` revealed **5 omitted active files** (`webhooks/africastalking`, `webhooks/fintech-cbs`, `admin/system-config`, `(member)/member/requests/actions.ts`, and `src/lib/ticket-routing.ts`), a targeted dedup polish in `src/lib/vendors/stellar.ts`, a shared `src/lib/itsm-actions.ts` helper for testable Server Action mutations, and **14 critical security, concurrency, and compilation catches** hidden inside the existing routes.

Furthermore, lumping **15+ RBAC routes & Server Actions** into a single `7B` blast radius mixes four unrelated domains (Admin Roster/Config CRUD, Ticketing & Compliance PDF generation, Member-to-Dev transaction escalation chains, and Next.js `"use server"` Server Actions). Splitting Phase 7 into **4 tightly bounded subphases** keeps every execution turn small, auditable, and independently verifiable:

```mermaid
flowchart TD
    P7A["Subphase 7A: Telemetry Fan-Out, Webhooks & XDR Chaos (6 files)\nstellar.ts dedup, cron/telemetry, webhooks/stellar (NEW),\ndebug/simulate-failure, webhooks/africastalking, webhooks/fintech-cbs"]
    G7A{"Gate 7A\nLive Testnet + Postgres: 3-vendor ping, per-SACCO ticket fan-out,\nreal Horizon op_underfunded result_xdr in WebhookLog (0 FOSA drift)"}
    P7B["Subphase 7B: Admin Roster, Member 360, Vendors & Config (6 files)\nadmin/members, admin/members/[id], admin/members/[id]/escalate,\nadmin/developers, admin/vendors, admin/system-config"]
    G7B{"Gate 7B\nESLint + tsc (0 errors) + Cross-SACCO denial proof:\n0 password hashes in JSON, cross-SACCO 404, system-config cookie fix"}
    P7C["Subphase 7C: Ticketing, Requests, Dev Escalations & PDF (6 files)\nlib/ticket-routing, admin/incidents, api/tickets, member/requests,\ndev/escalated-transactions/[ticketId], export/compliance-pdf"]
    G7C{"Gate 7C\nESLint + tsc (0 errors) + Chained-IDOR & PDF isolation proof:\n401 unauth denial, tx ownership check, Akiba vs Stima PDF scores"}
    P7D["Subphase 7D: All 3 Server Action Modules Lockdown (4 files)\nlib/itsm-actions (NEW), (dashboard)/incidents/actions.ts,\n(developer)/incidents/[id]/actions.ts, (member)/member/requests/actions.ts"]
    G7D{"Gate 7D\nESLint + tsc (0 errors in all active src/ files!) +\nCross-SACCO Server Action denial suite + clean DB teardown"}
    P8["Ready for Phase 8: Multi-Tenant Portal UI, Explorer Proofs & Balance Reconciler"]

    P7A --> G7A --> P7B --> G7B --> P7C --> G7C --> P7D --> G7D --> P8
```

---

## 2. Fourteen Forensic Codebase Catches Missed by the Initial 7A–7B Draft

Every catch below was confirmed directly in the live repository:

### Catch 1 — **Two Live Kept Webhook Routes Fail `tsc --noEmit` Today & Were Completely Omitted**
`STELLAR_MIGRATION_PLAN_V2.md` Phase 9 deletes only Daraja/Safaricom files (`safaricom.ts`, `mpesa/callback`, `webhooks/mpesa`, `webhooks/mpesa/b2c`, `webhooks/safaricom`). The other two webhook endpoints belong to **live, kept infrastructure vendors** and currently **fail TypeScript compilation**:
1. **`src/app/api/webhooks/africastalking/route.ts` (line 44):** Calls `prisma.ticket.create({ data: { vendorId, ... } })` **without `saccoId`** and `prisma.webhookLog.create(...)` without `saccoId`.
2. **`src/app/api/webhooks/fintech-cbs/route.ts` (line 29):** Calls `prisma.ticket.create({ data: { vendorId, ... } })` **without `saccoId`** and `prisma.webhookLog.create(...)` without `saccoId`.
- **Fix (Subphase 7A):**
  - `webhooks/africastalking`: Attempt to resolve `member` by `payload.phoneNumber` (checking normalized `+254...` and stripped digits) or optional `payload.saccoId`/`payload.saccoSlug`. If resolved to a single SACCO, stamp `saccoId` (and `memberId` if found) on both `Ticket` and `WebhookLog`. If global/unmatched, log `WebhookLog` with `saccoId: null` and fan out one deduplicated `MEDIUM` `Ticket` per active SACCO.
  - `webhooks/fintech-cbs`: Resolve optional `payload.saccoId`, `payload.saccoSlug`, or `payload.memberId`. If scoped to one SACCO, create one `CRITICAL` `Ticket` + `WebhookLog` for that SACCO; otherwise log global `WebhookLog` (`saccoId: null`) and fan out one deduplicated `CRITICAL` `Ticket` per active SACCO.

### Catch 2 — **`logStellarFailureTelemetry` Already Exists in `src/lib/vendors/stellar.ts` — Defining the Exact Contract of `webhooks/stellar/route.ts`**
Phase 3 already built `logStellarFailureTelemetry(...)` in `src/lib/vendors/stellar.ts` (lines 1275–1359), and Phases 6A–6D already call it from `src/lib/settlement.ts`. Simply rebuilding that helper inside `src/app/api/webhooks/stellar/route.ts` would duplicate logic.
- **Exact Responsibility of `src/app/api/webhooks/stellar/route.ts` (Subphase 7A):**
  - **`POST /api/webhooks/stellar`:** Authenticated Stellar Horizon diagnostic/monitor receiver (accepts either `x-stellar-webhook-secret` matching `process.env.STELLAR_WEBHOOK_SECRET` OR an authenticated `ADMIN`/`DEVELOPER` session cookie via `getTenantContext` — never unauthenticated!). Validates `txResultCode`, `opResultCodes`, `resultXdr`, `httpStatus`, `targetEndpoint`, and optional `saccoId`/`saccoSlug` (defaulting to session `tenant.saccoId`, or fanning out across active SACCOs when invoked by an external monitor with `global: true`), constructs a `StellarSettlementError`, and delegates to `logStellarFailureTelemetry(...)`.
  - **`GET /api/webhooks/stellar`:** Authenticated via `getTenantContext("ADMIN")` or `getTenantContext("DEVELOPER")`. Returns the tenant's recent `stellar-horizon` `WebhookLog` rows (`{ vendor: { slug: "stellar-horizon" }, OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`, `take: 25`) plus a live `stellarHealthProbe()` snapshot so both portals and Gate 7A can inspect real Horizon XDR diagnostics over HTTP.
- **Bonus Polish in `src/lib/vendors/stellar.ts` (line 1325):** Tighten `logStellarFailureTelemetry`'s existing-ticket deduplication from `status: "OPEN"` to `status: { in: ["OPEN", "IN_PROGRESS"] }` so assigning a systemic Horizon ticket to a developer does not spawn duplicate tickets on subsequent failures.

### Catch 3 — **Four Hidden Operational Bugs in `src/app/api/cron/telemetry/route.ts`**
1. **`OUTAGE` Recovery Deadlock (line 13):** `where: { status: { in: ["OPERATIONAL", "DEGRADED"] } }` excludes `VendorStatus.OUTAGE` — once a vendor enters `OUTAGE`, telemetry stops pinging it forever! **Fix:** Query `{ status: { in: ["OPERATIONAL", "DEGRADED", "OUTAGE"] } }` (while continuing to write `"DEGRADED"` / `"OPERATIONAL"` on breach/recovery so `vendor-slas/page.tsx` line 57's `activeVendors` filter does not break before Phase 8!).
2. **Duplicate Ticket Storm When Assigned (line 52):** Checking only `status: "OPEN"` causes `<CronSimulator />` (which polls every 10 seconds!) to immediately spawn a duplicate `CRITICAL` ticket the moment an Admin assigns the first ticket (`OPEN → IN_PROGRESS`)! **Fix:** Deduplicate per `(vendorId, saccoId)` on `status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] }`.
3. **Multi-Tab Demo Concurrency Race:** With two Admin tabs open during a multi-SACCO defense (Akiba Admin + Stima Admin), both `<CronSimulator />` instances poll `GET /api/cron/telemetry` every 10s, hammering Horizon and Africa's Talking concurrently and racing past `findFirst`! **Fix:** Add an HMR-safe `globalThis` single-flight promise lock (`telemetryCronInFlight`) + 5-second minimum cooldown (`telemetryCronLastRunMs`), bypassable via `?force=true` when `NODE_ENV !== "production"` for deterministic Gate 7A testing.
4. **Legacy Safaricom Probe Import (line 3 & 22):** Still imports `safaricomHealthProbe` from `@/lib/vendors/safaricom` and maps `"safaricom-mpesa"`. **Fix:** Replace with `stellarHealthProbe` from `@/lib/vendors/stellar` mapped to `"stellar-horizon"`.

### Catch 4 — **Real XDR Chaos in `debug/simulate-failure/route.ts` Must Preserve the Golden Invariant (`On-Chain KES === withdrawableBalance`)**
Currently `src/app/api/debug/simulate-failure/route.ts` fails `tsc --noEmit` (missing `saccoId` on `tx1` & `tx2`), uses raw `getServerSession`, and inserts fake M-Pesa failure strings (`"M-Pesa timeout — ResultCode 2001"`).
- **Exact Chaos Protocol (Subphase 7A):**
  - Keep `if (process.env.NODE_ENV === "production") return 403`.
  - Authenticate with `getTenantContext("MEMBER")` and provision/verify the member's Stellar wallet via `ensureMemberOnChainWallet(tenant.userId)`.
  - **Pre-check XLM Fee Headroom:** Verify `(await getOnChainBalances(wallet.stellarPublicKey)).xlmBalance >= 1.5` so the tiny Stellar Testnet failed-tx network fee (`~100–1000 stroops` of XLM) never drains the base reserve.
  - **NEVER deduct `MemberWallet.withdrawableBalance`** — submit `executeStellarSettlement({ fromPublicKey: wallet.stellarPublicKey, toPublicKey: tenant.treasuryPublicKey, amount: 99_999_999, memoText: buildStellarMemo("CHAOS-UF", tenant.userId.slice(0, 8)) })` directly to live Horizon Testnet!
  - Horizon rejects with `tx_failed` + `["op_underfunded"]` + genuine base64 `result_xdr` (`httpStatus: 400`, `isSystemic: false`), leaving the member's on-chain `KES` balance untouched (`On-Chain KES === withdrawableBalance` stays 100% exact!).
  - Persist a `FAILED` `Transaction` (`userId: tenant.userId`, `saccoId: tenant.saccoId`, `type: TransactionType.SHARE_PURCHASE`, `amount: 99_999_999`, `status: TransactionStatus.FAILED`, `fromPublicKey`, `toPublicKey`, `stellarMemo`, `metadata: { simulatedChaos: true, failureReason, txResultCode, opResultCodes, resultXdr, httpStatus }`) AND invoke `logStellarFailureTelemetry(...)` so the exact `result_xdr` trace lands in `WebhookLog`!
  - Return `{ success: true, transactions: [failedTx.id], transaction: failedTx, diagnostics: { txResultCode, opResultCodes, resultXdr, httpStatus } }` (preserves `SimulateFailureButton.tsx` contract).

### Catch 5 — **Broken Auth Cookie Bug in `src/app/api/admin/system-config/route.ts` (Completely Omitted From Previous Split!)**
`src/app/api/admin/system-config/route.ts` (lines 4, 8, 42) imports **`authOptions`** (default NextAuth cookie) instead of `adminAuthOptions` / `getTenantContext("ADMIN")`. Every Admin logged in with `sacco-admin-token` gets **`403 Access Denied`**! It also uses `(prisma as any).systemConfiguration`.
- **Fix (Subphase 7B):** Migrate both `GET` and `PATCH` to `getTenantContext("ADMIN")`, remove `(prisma as any)`, validate `apiRateLimitPerMinute` as a positive integer (`1..10000`), and stamp `updatedBy: `${tenant.email} (${tenant.saccoSlug})``.

### Catch 6 — **CRITICAL Bcrypt Password Hash Leakage Across 3 Admin APIs (`admin/members`, `admin/members/[id]`, `admin/incidents`)!**
1. `src/app/api/admin/members/route.ts` (line 15): Uses `include: { memberWallet: true, _count: ... }` with **no `select`** — serializing **`user.password` bcrypt hashes** for every member across ALL SACCOs!
2. `src/app/api/admin/members/[id]/route.ts` (line 16): Uses `findUnique({ where: { id }, include: ... })` with **no `select`**, **no `saccoId`**, and **no `role: "MEMBER"`** — any Admin can dump any rival SACCO's Member, Developer, OR Admin bcrypt `password` hash!
3. `src/app/api/admin/incidents/route.ts` (line 15): **Completely unauthenticated** AND uses `include: { vendor: true, assignee: true, member: true }` — exposing **every developer's and member's `password` hash** to anonymous internet requests!
- **Fix (Subphases 7B & 7C):** Replace all three with `getTenantContext("ADMIN")`, strict `saccoId: tenant.saccoId` filters, and explicit safe `select` projections that **never** include `password`.

### Catch 7 — **Unauthenticated `GET /api/admin/vendors` Corrupts Per-SACCO SLA Counters**
`src/app/api/admin/vendors/route.ts` currently has **zero authentication** and nests ALL SACCOs' `tickets` and `webhookLogs` under each `Vendor`. Since `src/app/(dashboard)/vendor-slas/page.tsx` (lines 43–54) computes `pendingTickets`, `inProgressTickets`, `resolvedTickets`, and `breachedTickets` directly from `data.vendors[*].tickets`, Akiba Admin currently sees Stima's tickets in its SLA metrics!
- **Fix (Subphase 7B):** Authenticate via `getTenantContext("ADMIN")`, keep global `Vendor` / `slaContract` / `telemetryLogs`, scope nested `tickets` strictly to `where: { saccoId: tenant.saccoId }`, and scope nested `webhookLogs` to `where: { OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`.

### Catch 8 — **Cross-SACCO Escalation Hijack & Duplicate-ID Bypass in `POST /api/admin/members/[id]/escalate`**
Currently fails `tsc --noEmit` (missing `saccoId` on `ticket.create`) and has four logic holes:
1. Never verifies `member.saccoId === tenant.saccoId && member.role === Role.MEMBER`.
2. Never deduplicates `transactionIds` (passing `[txA, txA]` fails or mismatches count) and never filters transactions by `saccoId: tenant.saccoId`.
3. Never verifies `assigneeId` belongs to a `Role.DEVELOPER` inside **`tenant.saccoId`** (Akiba Admin could assign an escalation ticket to Stima's developer `alice@stimasacco.co.ke`!).
4. Leaves `status` as default `"OPEN"` despite setting `assigneeId` (violating the `assigned ⇒ IN_PROGRESS` invariant!) and leaves `slaBreachAt: null`!
- **Fix (Subphase 7B):** Deduplicate `transactionIds`, enforce same-SACCO `MEMBER` + same-SACCO transactions + same-SACCO `DEVELOPER` assignee, stamp `saccoId: tenant.saccoId`, set `status: TicketStatus.IN_PROGRESS`, set `slaBreachAt: deriveSlaDeadline("CRITICAL")`, and log an initial `ASSIGNMENT` `TicketActivity` inside one `prisma.$transaction`.

### Catch 9 — **Chained Cross-SACCO Transaction Exfiltration Between `POST /api/member/requests` and `GET /api/dev/escalated-transactions/[ticketId]`**
1. **`src/app/api/member/requests/route.ts`:**
   - Missing `saccoId: tenant.saccoId` on both `GET` and `POST`.
   - Blindly writes any client-supplied `escalatedTransactionIds` array into `ticket.metadata` **without verifying those transactions belong to `userId: tenant.userId && saccoId: tenant.saccoId`**!
2. **`src/app/api/dev/escalated-transactions/[ticketId]/route.ts`:**
   - Never verifies `ticket.saccoId === tenant.saccoId`!
   - Queries `prisma.transaction.findMany({ where: { id: { in: escalatedTransactionIds } } })` **without `saccoId` or `userId` filter**!
   - **Exploit Chain:** A malicious member in Akiba could put a Stima transaction UUID into `POST /api/member/requests`, get assigned to Bob, and expose Stima's transaction ledger inside Akiba's Dev Portal!
- **Fix (Subphase 7C):** Seal **both** ends:
  - `POST /api/member/requests`: If `escalatedTransactionIds` is provided, deduplicate and verify every ID exists with `where: { id: { in: uniqueIds }, userId: tenant.userId, saccoId: tenant.saccoId }` (`400` if mismatch).
  - `GET /api/dev/escalated-transactions/[ticketId]`: Authenticate with `getTenantContext("DEVELOPER")`, verify `ticket.saccoId === tenant.saccoId` (`404` if rival SACCO) and `ticket.assigneeId === tenant.userId` (`403` if unassigned/other dev), and query `prisma.transaction.findMany({ where: { id: { in: uniqueIds }, saccoId: tenant.saccoId, ...(ticket.memberId ? { userId: ticket.memberId } : {}) } })`.
  - **`src/lib/ticket-routing.ts` (Typed Helper Upgrade):** Return Prisma `TicketSeverity` instead of loose `string` and add `"STELLAR_SETTLEMENT_FAILURE": TicketSeverity.CRITICAL` so removing `(prisma as any)` in `member/requests/route.ts` compiles cleanly with strict types.

### Catch 10 — **Unauthenticated `POST /api/tickets` & Missing `HIGH` Severity / Vendor Validation**
`src/app/api/tickets/route.ts` has **zero authentication**, fails `tsc --noEmit` (missing `saccoId`), never validates `vendorId` exists, never validates `severity` against `TicketSeverity`, and treats `"HIGH"` as 24h (`LOW`)!
- **Fix (Subphase 7C):** Authenticate with `getTenantContext("ADMIN")`, validate `vendorId` exists (`404` otherwise), validate `severity` against `TicketSeverity` (`CRITICAL` = 4h, `HIGH` = 8h, `MEDIUM` = 12h, `LOW` = 24h), stamp `saccoId: tenant.saccoId` and `source: TicketSource.SYSTEM`, and return `201`.

### Catch 11 — **Omitted Server Action File `(member)/member/requests/actions.ts` + Severe Cross-SACCO IDOR Holes in ALL 3 Server Action Modules!**
1. **`src/app/(member)/member/requests/actions.ts` (COMPLETELY OMITTED in V2 & Initial Split!):** `postMemberReplyAction(ticketId, content)` never checks `ticket.memberId === tenant.userId && ticket.saccoId === tenant.saccoId` — any member in Akiba can inject comments into any Stima Admin/Security ticket!
2. **`src/app/(dashboard)/incidents/actions.ts`:**
   - `assignTicketAction(ticketId, developerId)` has **zero auth check** and zero tenancy check on either `ticket` or `developer`!
   - `postCommentAction(ticketId, content, isPublic, contextRole)` **never throws on unauthenticated callers** (`userId: null`), trusts `contextRole` without validating ticket ownership/tenancy, and allows a `MEMBER` caller to pass `isPublic = false` to write hidden internal staff notes!
3. **`src/app/(developer)/developer/incidents/[id]/actions.ts`:**
   - All 4 actions (`resolveTicketAction`, `escalateTicketAction`, `cancelResolveTicketAction`, `cancelEscalateTicketAction`) only check `if (!session?.user)` — zero `saccoId` check and zero `ticket.assigneeId === tenant.userId` check! A Stima Developer can resolve, cancel, or escalate ANY Akiba incident!
- **Fix (Subphase 7D):** Lock down **all 3** `"use server"` modules using `getTenantContext(...)`, atomic `prisma.$transaction`, strict role-specific ticket ownership checks, forced `isPublic: true` for `MEMBER`, and full cross-portal `revalidatePath`.

### Catch 12 — **Spoofable `Bearer <userId>` Auth, Cross-SACCO Data Leak & Broken `"system-audit"` FK Write in `POST /api/export/compliance-pdf`**
`src/app/api/export/compliance-pdf/route.ts` currently:
- Accepts a spoofable `Authorization: Bearer <rawUserId>` header instead of an authenticated NextAuth Admin cookie session.
- Aggregates **all SACCOs'** `complianceReport`, `ticket` (`isSecurityIncident: true`), and `financialMetric` (`LIQUIDITY_RATIO`) into one PDF (merging Akiba's `14.2%` breach with Stima's `18.6%` compliant metric!).
- Attempts `prisma.ticketActivity.create({ data: { ticketId: "system-audit", ... } })` which silently fails the foreign key constraint on `Ticket` every time.
- Prints a hardcoded fake `Doc Hash: a3f9b2c8...`.
- **Backwards-Compatible Coupling with `ExportPdfButton.tsx`:** Because same-origin `fetch("/api/export/compliance-pdf", { method: "POST" })` automatically attaches the `sacco-admin-token` cookie, switching `/api/export/compliance-pdf` to `getTenantContext("ADMIN")` (ignoring any spoofed `Authorization` header) works immediately with the existing `ExportPdfButton.tsx` without requiring Phase 8 UI edits yet! Stamp `tenant.saccoName` onto the PDF title, compute a real SHA-256 integrity hash (`crypto.createHash("sha256")`) of the tenant's report summary, and filter all three tables strictly by `saccoId: tenant.saccoId`.

### Catch 13 — **`POST /api/admin/developers` CommonJS `require("bcryptjs")`, Email Case Collisions & Missing `saccoId`**
`src/app/api/admin/developers/route.ts` fails `tsc --noEmit` (missing `saccoId`), leaks rival SACCO developers on `GET`, uses `require("bcryptjs")` (ESLint violation), doesn't normalize `email.trim().toLowerCase()`, and returns `400` instead of `409` on duplicate email.
- **Fix (Subphase 7B):** Use `getTenantContext("ADMIN")`, ES `import bcrypt from "bcryptjs"`, scope `GET` to `{ role: Role.DEVELOPER, saccoId: tenant.saccoId }`, normalize email + enforce password minimum length (`>= 6`), return `409` on conflict, and stamp `saccoId: tenant.saccoId` on `POST`.

### Catch 14 — **Full `npx tsc --noEmit` Baseline Map & Strict Phase 7 vs. Phase 8 / Phase 9 Boundary**
As of Gate 6D completion, `npx tsc --noEmit` reports **13 errors across 10 files** in the entire repository:
- **8 errors across 7 active files** are resolved directly inside **Phase 7**:
  - **7A (5 errors):** `cron/telemetry/route.ts` (1), `debug/simulate-failure/route.ts` (2), `webhooks/africastalking/route.ts` (1), `webhooks/fintech-cbs/route.ts` (1)
  - **7B (2 errors):** `admin/developers/route.ts` (1), `admin/members/[id]/escalate/route.ts` (1)
  - **7C (1 error):** `api/tickets/route.ts` (1)
- **5 errors across 3 legacy/cache files** belong cleanly outside Phase 7:
  - `src/app/api/webhooks/safaricom/route.ts` (1 error) → **scheduled for deletion in Phase 9**.
  - `create_devs.ts` (2 errors) → **obsolete root demo script** superseded by `prisma/seed.ts` (retire in Phase 9).
  - `.next/types/validator.ts` (2 errors) → **stale Next.js build cache** referencing deleted `api/auth/login` & `api/debug` (regenerated by `npx next typegen` / `npm run build` in Phase 9).
- **Phase 8 Boundary (Intentionally Untouched in Phase 7):** Server Component pages (`(dashboard)/page.tsx`, `compliance/page.tsx`, `analytics/page.tsx`, `incidents/[id]/page.tsx`, `developer/incidents/[id]/page.tsx`, `member/requests/[id]/page.tsx`, etc.) and client UI components (`ExportPdfButton.tsx`, `Header.tsx`, `TransactionLedger.tsx`, etc.) remain in **Phase 8** so Phase 7 stays strictly a backend/API/Server-Action security & observability pass with zero UI regressions.

---

## 3. Atomic Subphase Specifications (7A → 7B → 7C → 7D)

### Subphase 7A — Stellar Telemetry Fan-Out, Live Vendor Webhooks & Real XDR Chaos (6 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/lib/vendors/stellar.ts` | Modify (minor) | In `logStellarFailureTelemetry` (line 1325), change existing-ticket dedup from `status: "OPEN"` to `status: { in: ["OPEN", "IN_PROGRESS"] }` so active assigned Horizon incidents do not spawn duplicate tickets. |
| `src/app/api/cron/telemetry/route.ts` | Modify | • Replace `safaricomHealthProbe` import with `stellarHealthProbe` from `@/lib/vendors/stellar`; map `"stellar-horizon": stellarHealthProbe`, `"ussd-gateway": africastalkingHealthProbe`, `"fintech-cbs": cbsHealthProbe`.<br>• Query vendors with `status: { in: [VendorStatus.OPERATIONAL, VendorStatus.DEGRADED, VendorStatus.OUTAGE] }` so `OUTAGE` vendors can recover.<br>• Add HMR-safe `globalThis` single-flight mutex (`telemetryCronInFlight`) + 5-second cooldown (bypassable via `?force=true` when `NODE_ENV !== "production"`).<br>• On SLA breach (`statusCode >= 500 \|\| actualLatency > maxLatencyMs`): fetch `activeSaccos = await prisma.sacco.findMany({ where: { isActive: true }, select: { id: true, name: true } })` and **fan out one `CRITICAL` `Ticket` per active SACCO** (`4-hour` SLA, `source: TicketSource.SYSTEM`, `category: vendor.slug === "stellar-horizon" ? "STELLAR_SETTLEMENT_FAILURE" : "VENDOR_OUTAGE"`), skipping any SACCO that already has an `OPEN` or `IN_PROGRESS` ticket for `vendor.id`!<br>• Also export a testable helper `runTelemetrySweep(options?: { force?: boolean; probeOverrides?: Partial<Record<string, () => Promise<{ statusCode: number; latencyMs: number }>>> })` (or place in `src/lib/itsm.ts`) so Gate 7A can deterministically prove per-SACCO fan-out + `IN_PROGRESS` dedup without faking network outages globally! |
| `src/app/api/webhooks/stellar/route.ts` | **Create** | • **`GET`:** Authenticates via `getTenantContext("ADMIN")` (falling back to `getTenantContext("DEVELOPER")` if admin cookie absent, else `401`/`403`). Returns `{ probe: await stellarHealthProbe(), logs }` where `logs` are the last 25 `WebhookLog` entries for `vendor.slug === "stellar-horizon"` scoped to `{ OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`.<br>• **`POST`:** Authenticates via `x-stellar-webhook-secret === process.env.STELLAR_WEBHOOK_SECRET` (if configured) OR `getTenantContext("ADMIN")` / `getTenantContext("DEVELOPER")` (returns `401` if neither is valid!). Validates `{ txResultCode, opResultCodes?, resultXdr?, httpStatus?, message?, targetEndpoint?, memo?, fromPublicKey?, toPublicKey?, amount?, saccoId?, saccoSlug?, global? }`. Resolves target SACCO(s) (session `tenant.saccoId` for portal calls; explicit `saccoId`/`saccoSlug` or active SACCO fan-out for global secret-authenticated monitor calls) and delegates to `logStellarFailureTelemetry(...)`. |
| `src/app/api/debug/simulate-failure/route.ts` | Modify | • Guard `process.env.NODE_ENV === "production"` → `403`.<br>• Authenticate via `getTenantContext("MEMBER")`, call `ensureMemberOnChainWallet(tenant.userId)`.<br>• Verify on-chain XLM balance `>= 1.5 XLM` before submission (prevents reserve starvation).<br>• Submit a **real** over-balance Stellar Testnet tx (`amount: 99_999_999`, `fromPublicKey: wallet.stellarPublicKey`, `toPublicKey: tenant.treasuryPublicKey`, `memoText: buildStellarMemo("CHAOS-UF", tenant.userId.slice(0, 8))`) **without touching `MemberWallet.withdrawableBalance`**.<br>• Catch the genuine `StellarSettlementError` (`txResultCode === "tx_failed"`, `opResultCodes.includes("op_underfunded")`, real base64 `resultXdr`).<br>• Insert `FAILED` `Transaction` stamped with `saccoId: tenant.saccoId`, `fromPublicKey`, `toPublicKey`, `stellarMemo`, and full Horizon error/XDR metadata, AND call `await logStellarFailureTelemetry(...)` so a tenant-scoped `WebhookLog` containing real `resultXdr` is created.<br>• Return `{ success: true, transactions: [failedTx.id], transaction: failedTx, diagnostics: { txResultCode, opResultCodes, resultXdr, httpStatus } }`. |
| `src/app/api/webhooks/africastalking/route.ts` | Modify | • Keep form-urlencoded parsing and healthy-session early return (`200`).<br>• Resolve affected SACCO: normalize `payload.phoneNumber` and check `prisma.user.findFirst({ where: { phoneNumber: { in: phoneCandidates } }, select: { id: true, saccoId: true } })` (or explicit `payload.saccoId`/`payload.saccoSlug`).<br>• If matched to a SACCO: create 1 `MEDIUM` `Ticket` (`24h` SLA, `saccoId`, `memberId`, `vendorId: vendor.id`) + 1 `WebhookLog` (`saccoId`).<br>• If unmatched (global USSD error): fan out 1 deduplicated `MEDIUM` `Ticket` per active SACCO + 1 `WebhookLog` (`saccoId: null`). Fixes `tsc` error! |
| `src/app/api/webhooks/fintech-cbs/route.ts` | Modify | • Keep JSON parsing and `payload.status === "SUCCESS"` early return (`200`).<br>• Resolve affected SACCO via optional `payload.saccoId`, `payload.saccoSlug`, or `payload.memberId`.<br>• If matched to a SACCO: create 1 `CRITICAL` `Ticket` (`1h` SLA, `saccoId`, `vendorId: vendor.id`) + 1 `WebhookLog` (`saccoId`).<br>• If unmatched (global CBS core outage): fan out 1 deduplicated `CRITICAL` `Ticket` per active SACCO (skipping SACCOs with existing `OPEN`/`IN_PROGRESS` CBS tickets) + 1 `WebhookLog` (`saccoId: null`). Fixes `tsc` error! |

**Gate 7A (Live Stellar Testnet Telemetry Fan-Out + Real Horizon `result_xdr` Proof + Clean Teardown):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 6 files; zero `safaricom` imports in `cron/telemetry`).
- Live integration suite (`verify_gate_7a.ts` in scratch dir):
  1. **Live 3-Vendor Telemetry Sweep:** Execute telemetry sweep against live Stellar Horizon Testnet, PostgreSQL CBS, and Africa's Talking; assert `TelemetryLog` rows created for `stellar-horizon`, `fintech-cbs`, and `ussd-gateway`, and `stellar-horizon` returns `200` / `OPERATIONAL`.
  2. **Multi-SACCO Ticket Fan-Out + `IN_PROGRESS` Dedup:** Run sweep with a simulated degraded probe override for `stellar-horizon` → assert **exactly 2** `CRITICAL` tickets created (1 for `akiba-smart-sacco`, 1 for `stima-yetu-sacco`). Mark Akiba's ticket `IN_PROGRESS` and rerun → assert **0** new tickets created for either SACCO!
  3. **Real Horizon `op_underfunded` XDR Chaos:** Using a temporary synthetic Akiba member wallet (`5000 KES` FOSA), invoke the chaos simulator → assert Horizon genuinely returns `tx_failed`, `opResultCodes: ["op_underfunded"]`, non-empty base64 `resultXdr` (decodable via `xdr.TransactionResult.fromXDR(resultXdr, "base64")`), `FAILED` `Transaction` stamped with `akiba.id`, matching `WebhookLog` with `saccoId: akiba.id` and `payload.resultXdr`, AND `On-Chain KES === withdrawableBalance === 5000` (zero FOSA drift!).
  4. **Webhooks Compilation & Tenant Routing:** Verify `POST /api/webhooks/africastalking` (matched phone → single SACCO ticket) and `POST /api/webhooks/fintech-cbs` (global → per-SACCO fan-out) create valid `saccoId`-stamped rows.
  5. **Clean Teardown:** Reclaim synthetic member wallet (`reclaimOrphanedStellarWallet`), restore vendor status, delete all test `TelemetryLog`, `WebhookLog`, `Ticket`, `Transaction`, `MemberWallet`, `User`, and `CustodialSecret` rows so DB returns to exact pre-test baseline!

---

### Subphase 7B — Admin Roster, Member 360, Escalation, Vendors & System Config Lockdown (6 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/api/admin/members/route.ts` | Modify | Uses `getTenantContext("ADMIN")` + `toTenantErrorResponse`. Queries `prisma.user.findMany({ where: { role: Role.MEMBER, saccoId: tenant.saccoId }, select: { id: true, name: true, email: true, phoneNumber: true, role: true, saccoId: true, memberWallet: true, _count: { select: { transactions: true, memberTickets: true, loanAccounts: true } } }, orderBy: { name: "asc" } })`. Removes `(prisma as any)` and **eliminates `password` leakage**. |
| `src/app/api/admin/members/[id]/route.ts` | Modify | Uses `getTenantContext("ADMIN")`. Queries `prisma.user.findFirst({ where: { id, saccoId: tenant.saccoId, role: Role.MEMBER }, select: { id: true, name: true, email: true, phoneNumber: true, role: true, saccoId: true, memberWallet: true, transactions: { where: { saccoId: tenant.saccoId }, orderBy: { timestamp: "desc" } }, loanAccounts: { orderBy: { createdAt: "desc" } }, memberTickets: { where: { saccoId: tenant.saccoId }, orderBy: { createdAt: "desc" } } } })`. Returns `404` for rival SACCO or non-member IDs; **eliminates `password` leakage**. |
| `src/app/api/admin/members/[id]/escalate/route.ts` | Modify | Uses `getTenantContext("ADMIN")`. Validates non-empty deduplicated `transactionIds`, non-empty `assigneeId`, non-empty `notes`. Verifies:<br>1. `member` exists with `{ id, saccoId: tenant.saccoId, role: Role.MEMBER }` (`404` otherwise).<br>2. `assignee` exists with `{ id: assigneeId, saccoId: tenant.saccoId, role: Role.DEVELOPER }` (`404` otherwise — blocks assigning to rival SACCO developer!).<br>3. `txns` count matches deduplicated `transactionIds.length` under `{ id: { in: uniqueIds }, userId: id, saccoId: tenant.saccoId }` (`400` otherwise).<br>Atomically in `prisma.$transaction`: creates `Ticket` stamped with `saccoId: tenant.saccoId`, `source: TicketSource.SYSTEM`, `category: "TRANSACTION_DISPUTE"`, `severity: TicketSeverity.CRITICAL`, `status: TicketStatus.IN_PROGRESS`, `slaBreachAt: deriveSlaDeadline("CRITICAL")`, `memberId: id`, `assigneeId`, `metadata: { escalatedTransactionIds: uniqueIds, escalatedBy: tenant.userId }`, AND logs an initial `ASSIGNMENT` `TicketActivity`. Fixes `tsc` error! |
| `src/app/api/admin/developers/route.ts` | Modify | Uses `getTenantContext("ADMIN")` + ES `import bcrypt from "bcryptjs"`.<br>• `GET`: `prisma.user.findMany({ where: { role: Role.DEVELOPER, saccoId: tenant.saccoId }, select: { id: true, name: true, email: true, employeeId: true }, orderBy: { name: "asc" } })`.<br>• `POST`: Trims `name`, normalizes `email.trim().toLowerCase()`, enforces password length `>= 6`, returns `409` if email exists, hashes password, creates `User` with `role: Role.DEVELOPER, saccoId: tenant.saccoId`. Fixes `tsc` error! |
| `src/app/api/admin/vendors/route.ts` | Modify | Uses `getTenantContext("ADMIN")` (closes unauthenticated hole!). Types `whereClause: Prisma.VendorWhereInput`. Keeps `slaContract` and latest `telemetryLogs` global; scopes `tickets` strictly to `where: { saccoId: tenant.saccoId }` and `webhookLogs` to `where: { OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`. |
| `src/app/api/admin/system-config/route.ts` | Modify | Replaces broken `getServerSession(authOptions)` with `getTenantContext("ADMIN")` on both `GET` and `PATCH`! Removes `(prisma as any)`. Validates `apiRateLimitPerMinute` (`1..10000`) when provided, preserves singleton `id: "global_sacco_config"`, and stamps `updatedBy: `${tenant.email} (${tenant.saccoSlug})``. |

**Gate 7B (Admin API Cross-Tenant & Secret-Sanitization Proof):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 6 files).
- Programmatic verification suite (`verify_gate_7b.ts`):
  1. `Akiba Admin` member list contains `john@akibasacco.co.ke`, excludes `mary@stimasacco.co.ke`, and contains **zero** `"password"` keys in serialized JSON.
  2. `Akiba Admin` requesting `Mary`'s Member 360 (`admin/members/[maryId]`) → `404`; requesting `admin@akibasacco.co.ke`'s ID → `404` (non-member blocked).
  3. `Akiba Admin` escalating `John`'s tx to Stima developer `alice@stimasacco.co.ke` → `404`; escalating `Mary`'s tx → `404`; escalating `John`'s tx to Akiba developer `bob@akibasacco.co.ke` → succeeds with `saccoId: akiba.id`, `status: IN_PROGRESS`, non-null `slaBreachAt`.
  4. `Akiba Admin` `GET /api/admin/developers` returns `bob@akibasacco.co.ke` and excludes `alice@stimasacco.co.ke`; `POST` stamps `saccoId: akiba.id`.
  5. `GET /api/admin/vendors` returns only `akiba.id` tickets under each vendor for Akiba Admin and only `stima.id` tickets for Stima Admin.
  6. `GET`/`PATCH /api/admin/system-config` authenticates cleanly via `ADMIN` tenant context (restored in teardown).
  7. Full DB teardown back to baseline.

---

### Subphase 7C — Ticketing, Member Requests, Dev Escalations & Compliance PDF Lockdown (6 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/lib/ticket-routing.ts` | Modify | Import `TicketSeverity` from `@prisma/client`. Add `"STELLAR_SETTLEMENT_FAILURE": TicketSeverity.CRITICAL` to `CATEGORY_SEVERITY_MAP`. Type `deriveSeverity(...)` to return `TicketSeverity` and `deriveSlaDeadline(severity: TicketSeverity)` to accept `TicketSeverity` (`CRITICAL: 1h`, `HIGH: 4h`, `MEDIUM: 24h`, `LOW: 72h`). |
| `src/app/api/admin/incidents/route.ts` | Modify | Uses `getTenantContext("ADMIN")` (closes unauthenticated password-dump hole!). Queries `prisma.ticket.findMany({ where: { saccoId: tenant.saccoId }, include: { vendor: true, assignee: { select: { id: true, name: true, email: true, role: true } }, member: { select: { id: true, name: true, email: true, phoneNumber: true } } }, orderBy: { createdAt: "desc" } })`. Scopes self-healing updates with `where: { id: t.id, saccoId: tenant.saccoId }`. |
| `src/app/api/tickets/route.ts` | Modify | Uses `getTenantContext("ADMIN")` (closes unauthenticated ticket creation!). Validates `vendorId`, `summary`, and `severity` against `Object.values(TicketSeverity)`. Verifies `vendor` exists (`404` otherwise). Computes dynamic SLA (`CRITICAL = 4h`, `HIGH = 8h`, `MEDIUM = 12h`, `LOW = 24h`). Stamps `saccoId: tenant.saccoId`, `source: TicketSource.SYSTEM`, and returns `201`. Fixes `tsc` error! |
| `src/app/api/member/requests/route.ts` | Modify | Uses `getTenantContext("MEMBER")`, removes `(prisma as any)`.<br>• `GET`: `prisma.ticket.findMany({ where: { memberId: tenant.userId, saccoId: tenant.saccoId, source: TicketSource.MEMBER_APP }, orderBy: { createdAt: "desc" } })`.<br>• `POST`: Validates `summary`, `description`. If `escalatedTransactionIds` is provided (non-empty array), deduplicates IDs and verifies `prisma.transaction.count({ where: { id: { in: uniqueIds }, userId: tenant.userId, saccoId: tenant.saccoId } }) === uniqueIds.length` (`400` otherwise — seals cross-SACCO tx exfiltration!). Derives typed `severity` & `slaBreachAt` from `ticket-routing.ts` and stamps **`saccoId: tenant.saccoId`** on `prisma.ticket.create(...)`. |
| `src/app/api/dev/escalated-transactions/[ticketId]/route.ts` | Modify | Uses `getTenantContext("DEVELOPER")`. Queries `prisma.ticket.findFirst({ where: { id: ticketId, saccoId: tenant.saccoId } })` (`404` if not found or rival SACCO!). Verifies `ticket.assigneeId === tenant.userId` (`403` if unassigned or assigned to another developer!). Parses `escalatedTransactionIds` safely, deduplicates string IDs, and fetches `prisma.transaction.findMany({ where: { id: { in: uniqueIds }, saccoId: tenant.saccoId, ...(ticket.memberId ? { userId: ticket.memberId } : {}) }, orderBy: { timestamp: "desc" } })`. |
| `src/app/api/export/compliance-pdf/route.ts` | Modify | Replaces spoofable `Bearer <userId>` header auth with `const tenant = await getTenantContext("ADMIN")` (backwards-compatible with `ExportPdfButton.tsx`, since browser cookies are sent automatically!). Filters `complianceReport`, `ticket` (`isSecurityIncident: true`), and `financialMetric` (`metricType: "LIQUIDITY_RATIO"`) strictly by **`saccoId: tenant.saccoId`**. Renders `${tenant.saccoName}` on the PDF executive header, computes a real SHA-256 integrity hash (`createHash("sha256")`) across `{ saccoId, generatedAt, auditReadiness, reportCodes }`, removes the dead `"system-audit"` FK write, and returns `Content-Disposition: attachment; filename="${tenant.saccoSlug}_Compliance_Report_${Date.now()}.pdf"`. |

**Gate 7C (Ticketing, Chained-IDOR & Tenant Compliance PDF Proof):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 6 files).
- Programmatic verification suite (`verify_gate_7c.ts`):
  1. `GET /api/admin/incidents` scoped per SACCO contains **zero** `"password"` keys and zero rival SACCO tickets.
  2. `POST /api/tickets` creates an Akiba-scoped ticket with `saccoId: akiba.id` and rejects invalid `vendorId` (`404`) or invalid `severity` (`400`).
  3. **Chained Cross-SACCO Exfiltration Proof:** Akiba Member `John` submitting `POST /api/member/requests` with Stima Member `Mary`'s transaction ID → rejected `400`; submitting with own tx ID → succeeds with `saccoId: akiba.id`. Stima Developer `Alice` calling `GET /api/dev/escalated-transactions/[akibaTicketId]` → `404`; Akiba Developer `Bob` when unassigned → `403`, when assigned → `200` returning only `akiba.id` transactions.
  4. **Compliance PDF Isolation:** Generating PDF for `Akiba Admin` vs `Stima Admin` yields distinct PDFs whose Audit Readiness scores differ (Akiba reflects its `14.2%` liquidity penalty; Stima does not!) and each contains only its own SACCO's reports & name.
  5. Full DB teardown back to baseline.

---

### Subphase 7D — Multi-Tenant RBAC Lockdown Across ALL 3 Server Action Modules (4 files)

*(To keep `"use server"` actions cleanly unit-testable without mocking Next.js `headers()`/`revalidatePath()`, place the core tenant-checked Prisma operations in reusable helpers in a small `src/lib/itsm-actions.ts` module called by the 3 `"use server"` files, OR call `getTenantContext(...)` inside the actions and delegate to pure tenant-verified helpers — matching the exact clean `src/lib/settlement.ts` pattern from Phase 6!)*

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/lib/itsm-actions.ts` | **Create** | Reusable, strictly typed, tenant-enforcing ITSM mutation primitives:<br>• `assignTenantTicket({ tenant, ticketId, developerId })`: verifies `ticket` (`{ id: ticketId, saccoId: tenant.saccoId }`) and `developer` (`{ id: developerId, saccoId: tenant.saccoId, role: Role.DEVELOPER }`); in one `prisma.$transaction`, updates ticket (`assigneeId: developer.id`, `status: TicketStatus.IN_PROGRESS`) and inserts `ASSIGNMENT` `TicketActivity` (`userId: tenant.userId`).<br>• `postTenantTicketComment({ tenant, ticketId, content, isPublic })`: validates non-empty trimmed `content`, fetches `ticket` scoped to `saccoId: tenant.saccoId`, enforces role boundary:<br>  - `ADMIN`: any ticket in `tenant.saccoId`<br>  - `DEVELOPER`: `ticket.assigneeId === tenant.userId`<br>  - `MEMBER`: `ticket.memberId === tenant.userId` AND **forces `effectiveIsPublic = true`**!<br>  Inserts `COMMENT` `TicketActivity` (`userId: tenant.userId`, `isPublic: effectiveIsPublic`).<br>• `executeAssignedDeveloperTicketMutation({ tenant, ticketId, mutation: "RESOLVE" \| "CANCEL_RESOLVE" \| "ESCALATE" \| "CANCEL_ESCALATE" })`: verifies `ticket` exists with `{ id: ticketId, saccoId: tenant.saccoId, assigneeId: tenant.userId }` (throws `Forbidden` otherwise!), and in one `prisma.$transaction` applies the exact state transition + `TicketActivity` audit log! |
| `src/app/(dashboard)/incidents/actions.ts` | Modify | • `assignTicketAction(ticketId, developerId)`: authenticates via `await getTenantContext("ADMIN")`, calls `assignTenantTicket(...)`, revalidates `/incidents/${ticketId}`, `/incidents`, `/developer/incidents`, `/developer/incidents/${ticketId}`.<br>• `postCommentAction(ticketId, content, isPublic = false, contextRole = "ADMIN")`: authenticates via `await getTenantContext(contextRole)` (throws `TenantUnauthorizedError` if unauthenticated!), calls `postTenantTicketComment(...)`, revalidates `/incidents/${ticketId}`, `/developer/incidents/${ticketId}`, `/member/requests/${ticketId}`. |
| `src/app/(developer)/developer/incidents/[id]/actions.ts` | Modify | All 4 exports (`resolveTicketAction`, `escalateTicketAction`, `cancelResolveTicketAction`, `cancelEscalateTicketAction`) authenticate via `await getTenantContext("DEVELOPER")`, delegate to `executeAssignedDeveloperTicketMutation(...)`, and revalidate `/developer/incidents/${ticketId}`, `/developer/incidents`, `/incidents/${ticketId}`, and `/incidents`. |
| `src/app/(member)/member/requests/actions.ts` | Modify | `postMemberReplyAction(ticketId, content)` authenticates via `await getTenantContext("MEMBER")`, delegates to `postTenantTicketComment({ tenant, ticketId, content, isPublic: true })` (guaranteeing `ticket.saccoId === tenant.saccoId && ticket.memberId === tenant.userId`), and revalidates `/member/requests/${ticketId}`, `/incidents/${ticketId}`, `/developer/incidents/${ticketId}`. |

**Gate 7D (Cross-SACCO Server Action Denial Proof + Repo-Wide `src/` TypeScript Cleanliness Check):**
- `npx eslint` across all 4 files (`0` errors).
- `npx tsc --noEmit` across the **entire repo** — confirm **ZERO TypeScript errors remain in ANY active `src/` file** (only Phase 9's deprecated `webhooks/safaricom/route.ts`, obsolete root `create_devs.ts`, and stale `.next/types/validator.ts`!).
- Programmatic cross-tenant denial suite (`verify_gate_7d.ts`):
  1. `Akiba Admin` trying to assign a `Stima` ticket → denied!
  2. `Akiba Admin` trying to assign an `Akiba` ticket to `Stima` Developer (`alice@stimasacco.co.ke`) → denied!
  3. `Akiba Admin` trying to comment on a `Stima` ticket → denied!
  4. `Stima Developer` (`alice`) trying to `RESOLVE` / `ESCALATE` / `CANCEL_RESOLVE` / `CANCEL_ESCALATE` / comment on an `Akiba` ticket → denied!
  5. `Akiba Member` (`john`) trying to reply to a `Stima` ticket OR an `Akiba` vendor ticket they don't own → denied!
  6. `Akiba Member` (`john`) calling `postTenantTicketComment` with `isPublic: false` on their own ticket → persisted strictly with `isPublic: true`!
  7. Valid same-SACCO assign → developer resolve → cancel resolve → escalate → cancel escalate → member reply flow succeeds end-to-end, followed by full DB teardown back to baseline!

---

## 4. Complete File Inventory Summary (Phase 7A–7D)

| Subphase | Files Touched | Count | Primary Verification Focus |
| :--- | :--- | :---: | :--- |
| **7A** | `src/lib/vendors/stellar.ts`, `api/cron/telemetry/route.ts`, `api/webhooks/stellar/route.ts` *(NEW)*, `api/debug/simulate-failure/route.ts`, `api/webhooks/africastalking/route.ts`, `api/webhooks/fintech-cbs/route.ts` | 6 | Live Testnet 3-vendor ping, per-SACCO ticket fan-out & dedup, genuine Horizon `op_underfunded` + `result_xdr` in `WebhookLog`, zero FOSA drift |
| **7B** | `api/admin/members/route.ts`, `api/admin/members/[id]/route.ts`, `api/admin/members/[id]/escalate/route.ts`, `api/admin/developers/route.ts`, `api/admin/vendors/route.ts`, `api/admin/system-config/route.ts` | 6 | Admin RBAC, zero `password` leaks, cross-SACCO `404` denials, same-SACCO developer escalation guard, fixed `system-config` cookie auth |
| **7C** | `src/lib/ticket-routing.ts`, `api/admin/incidents/route.ts`, `api/tickets/route.ts`, `api/member/requests/route.ts`, `api/dev/escalated-transactions/[ticketId]/route.ts`, `api/export/compliance-pdf/route.ts` | 6 | Unauth `401` lockdown, chained cross-SACCO tx exfiltration sealed, cookie-authenticated tenant-isolated Compliance PDF |
| **7D** | `src/lib/itsm-actions.ts` *(NEW)*, `(dashboard)/incidents/actions.ts`, `(developer)/developer/incidents/[id]/actions.ts`, `(member)/member/requests/actions.ts` | 4 | All 3 `"use server"` modules locked to `getTenantContext(...)`, cross-SACCO action denials, `0` `tsc` errors across active `src/` |
| **Total** | | **22** *(2 new, 20 modified)* | |

---

## 5. Execution Protocol (Awaiting Your Signal)

We will execute Phase 7 strictly one subphase at a time, stopping after each verification gate:

1. **Signal `"execute 7A"`** → Stellar telemetry fan-out, `webhooks/stellar`, `debug/simulate-failure` XDR chaos, and live `africastalking` / `fintech-cbs` webhooks → Pass **Gate 7A**.
2. **Signal `"execute 7B"`** → All 6 Admin roster, Member 360, escalation, developer, vendor, and system-config API routes → Pass **Gate 7B**.
3. **Signal `"execute 7C"`** → `ticket-routing.ts`, `admin/incidents`, `api/tickets`, `member/requests`, `dev/escalated-transactions/[ticketId]`, and `export/compliance-pdf` → Pass **Gate 7C**.
4. **Signal `"execute 7D"`** → `src/lib/itsm-actions.ts` + all 3 Server Action modules (`incidents/actions.ts`, `developer/incidents/[id]/actions.ts`, `member/requests/actions.ts`) → Pass **Gate 7D**.

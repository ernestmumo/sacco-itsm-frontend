# SACCO Connect: Phase 8 Atomic Blueprint — Multi-Tenant Portal UIs, Stellar Explorer Proofs, Admin Refund UI & Live On-Chain Balance Reconciliation (`STELLAR_PHASE_8_PLAN.md`)

> **Scope:** Phase 8 ONLY — Complete Multi-Tenant UI Lockdown, Browser-Safe Stellar Explorer Proofs, Zero-Crypto-Friction Member UX, Admin Refund Workflow, Horizon XDR Diagnostics & Live `On-Chain KES === DB FOSA` Balance Reconciler (**45 files total: 3 new, 42 modified** across `src/lib/`, `src/components/`, `src/app/(member)/`, `src/app/(dashboard)/`, `src/app/(developer)/`, and 1 dedicated `src/app/api/dev/` reconciler endpoint)  
> **Parent Blueprint:** `STELLAR_MIGRATION_PLAN_V2.md`  
> **Status:** Planning Complete — Awaiting User Signal Before Executing Subphase 8A  
> **Prerequisites Completed:** Phases 1–7 (Vault `crypto.ts`, Multi-Tenant Stellar Prisma Schema, HMR-Safe `stellar.ts` Engine, 3-State Idempotent Multi-SACCO Seed, Multi-SACCO Auth/Proxy/Signup, All 20 Financial/Utility/Loan/Dividend/Refund APIs [6A–6D], and All 22 ITSM Telemetry/Webhook/Chaos/RBAC Routes & Server Actions [7A–7D])  
> **Verified Live Against:** Full 100% file-by-file forensic audit of every page, layout, component, and client helper in `src/app/`, `src/components/`, and `src/lib/`, cross-checked against Phase 6–7 API contracts and Phase 9's `grep -rn -iE "safaricom|daraja" src/ prisma/` exit gate.

---

## 1. Verdict on the Previous 4-Part Split (8A–8D, 25 Files) — Why Phase 8 Must Be **6 Atomic Subphases (8A → 8F, 45 Files)**

Your instinct was **100% right**: Phase 8 is the largest surface-area phase in the entire migration, and the previous model's 4-part split (**25 files listed, 0 new**) was **significantly under-scoped and missed 20 files** — including **critical security leaks, a live Horizon rate-limit trap, broken seeded-user UI states, an architectural impossibility in `member/profile/page.tsx`, and Phase 9 grep blockers**.

Specifically, the previous 4-part split had four structural problems:
1. **17 existing UI/helper files with live security leaks, raw `getServerSession`, `(prisma as any)`, or stale `Safaricom` references were completely omitted** (`fetcher.ts`, all 3 portal `layout.tsx` files, `member/transactions/page.tsx`, `member/requests/[id]/page.tsx`, `member/loans/page.tsx`, `member/utilities/page.tsx`, `SimulateFailureButton.tsx`, `LoanEngine.tsx`, `UtilityEngine.tsx`, `vendor-slas/telemetry/page.tsx`, `ExportButton.tsx`, `ArchiveFilters.tsx`, `NewTicketModal.tsx`, `(dashboard)/profile/page.tsx`, `(developer)/developer/profile/page.tsx`).
2. **3 essential new files were missed:**
   - `src/app/(member)/member/profile/MemberProfileActions.tsx` (needed because `member/profile/page.tsx` is currently `"use client"` and cannot read `MemberWallet.stellarPublicKey` from PostgreSQL!).
   - `src/app/api/dev/reconcile-balance/route.ts` + `src/components/BalanceReconcilerCard.tsx` (needed because `developer/incidents/[id]/page.tsx` runs `<AutoRefresh intervalMs={2000} />` — putting `await getOnChainBalances(...)` directly inside the Server Component would hammer Stellar Horizon Testnet **30×/minute per open tab** and trigger HTTP `429` rate limits!).
3. **Old 8B & 8C were overcrowded blast radii:** Old 8C mixed 9 Admin files across 5 unrelated domains (KPI Overview, Vendor SLAs/Telemetry, Analytics, Compliance PDF, Incidents Triage/Archive/Detail, and Member 360 Stellar Refund modal). Splitting Member into **8B + 8C** and Admin into **8D + 8E** caps every execution turn to **6–10 tightly related files** with an isolated, fast verification gate.
4. **1 file in old 8B (`src/lib/ticket-routing.ts`) was already upgraded in Subphase 7C** — it only needs a shared human-readable `TICKET_CATEGORY_LABELS` / `MEMBER_TICKET_CATEGORIES` export in **8A** so Member & Admin UIs never drift out of sync.

```mermaid
flowchart TD
    P8A["Subphase 8A: Browser-Safe Stellar Utils, Error-Aware SWR Fetcher & SSR Tenant Chrome (10 files)\nutils.ts, fetcher.ts, ticket-routing.ts, 3 portal layouts, Header, Sidebar, DevSidebar, MemberSidebar"]
    G8A{"Gate 8A\nESLint + tsc (0 active src/ errors) + SSR SACCO badge in all 3 portals\n+ SWR fetcher throws on HTTP 4xx/5xx"}
    P8B["Subphase 8B: Member Core Financial UX — Hub, Ledger, Chaos, Profile & Dividends (7 files: 1 new)\nQuickTransactionHub, member/transactions, TransactionLedger, SimulateFailureButton,\nmember/profile (RSC) + MemberProfileActions (NEW), DividendDashboard"]
    G8B{"Gate 8B\nESLint + tsc + Member FOSA/BOSA deposit -> Stellar.Expert hash pill ->\nG... profile card -> PAYOUT_STELLAR selected -> live chaos toast"}
    P8C["Subphase 8C: Member Support, Loans & Utilities Tenant Lockdown (7 files)\nReportTransactionButton, member/requests, member/requests/[id],\nmember/loans, LoanEngine, member/utilities, UtilityEngine"]
    G8C{"Gate 8C\nESLint + tsc + 0 raw getServerSession / 0 prisma as any in Member portal\n+ Report-Issue -> Linked Evidence Stellar hash loop"}
    P8D["Subphase 8D: Admin Overview, Vendor SLAs, Telemetry & Analytics Lockdown (6 files)\n(dashboard)/page (STELLAR HORIZON), vendor-slas, vendor-slas/telemetry,\nExportButton, analytics (lg:grid-cols-3), (dashboard)/profile (Treasury G...)"]
    G8D{"Gate 8D\nESLint + tsc + Akiba vs Stima isolation across /, vendor-slas,\ntelemetry WebhookLogs, analytics & Treasury profile"}
    P8E["Subphase 8E: Admin Incidents, Compliance PDF, Member 360 & Stellar Refund UI (8 files)\nincidents, incidents/archive, ArchiveFilters, NewTicketModal,\nincidents/[id] (fix password RSC leak!), compliance + ExportPdfButton, members/[id] (Refund UI)"]
    G8E{"Gate 8E\nESLint + tsc + 0 password hashes in RSC, Akiba (90%) vs Stima (100%) compliance,\ncookie-auth PDF export, live Treasury->Member Refund UI"}
    P8F["Subphase 8F: Developer Portal Lockdown, XDR Inspector & Live Balance Reconciler (7 files: 2 new)\napi/dev/reconcile-balance (NEW), BalanceReconcilerCard (NEW), developer/page,\nwebhook-logs, developer/incidents, developer/incidents/[id], developer/profile"]
    G8F{"Gate 8F\nESLint + tsc + live verify_gate_8f.ts (cross-SACCO 404/403 + MATCHED ✓)\n+ 0 stale safaricom/daraja hits in active UI"}
    P9["Ready for Phase 9: Delete Legacy Daraja Files & Full Production Build"]

    P8A --> G8A --> P8B --> G8B --> P8C --> G8C --> P8D --> G8D --> P8E --> G8E --> P8F --> G8F --> P9
```

---

## 2. Eighteen Forensic Codebase Catches Missed by the Previous Phase 8 Draft

Every single finding below was verified directly against the live repository files in `src/`:

### Catch 1 — **CRITICAL SECURITY HOLE: Bcrypt Password Hash Leak in RSC HTML Payload (`src/app/(dashboard)/incidents/[id]/page.tsx`, lines 37–39 & 107–111)**
- Line 37 runs `const developers = await prisma.user.findMany({ where: { role: "DEVELOPER" } })` with **zero `saccoId` filter** AND **zero `select` projection**, then passes the entire `developers` array as props to the `"use client"` `<AssignAgentDropdown developers={developers} />`!
- Because Next.js serializes every Server-to-Client prop directly into the `<script>` RSC flight payload, **every developer's bcrypt `password` hash across ALL SACCOs is transmitted in plaintext inside the page HTML!**
- Simultaneously, line 22 (`prisma.ticket.findUnique({ where: { id } })`) has **zero `saccoId` check** (cross-SACCO Admin IDOR!) and line 52 (`prisma.transaction.findMany({ where: { id: { in: escalatedTxnIds } } })`) has **zero `saccoId` filter**.
- **Fix (Subphase 8E):** Authenticate via `requireTenantPageSession("ADMIN")`, query `ticket` with `findFirst({ where: { id, saccoId: tenant.saccoId } })`, query `developers` with `where: { role: Role.DEVELOPER, saccoId: tenant.saccoId }, select: { id: true, name: true }`, use explicit safe `select` on `assignee` and `activities.user`, and scope `escalatedTransactions` by `saccoId: tenant.saccoId`.

### Catch 2 — **GLOBAL SWR CRASH BUG IN `src/lib/fetcher.ts` (Breaks Cross-SACCO 404/403 Handling Across 6 Pages!)**
- `src/lib/fetcher.ts` (line 1) is currently:
  ```ts
  export const fetcher = (url: string) => fetch(url).then((res) => res.json());
  ```
- It **never checks `res.ok`**! When Phase 7's hardened APIs return `404 { error: "Member not found." }` (e.g., Akiba Admin visiting a Stima Member 360 URL) or `401`/`403`, SWR treats the error JSON as valid `data` with `error === undefined`, causing immediate React crashes (`member.name.substring(...)` → `TypeError: Cannot read properties of undefined`, `members.filter is not a function`, `tickets.filter is not a function`, `data.vendors.flatMap` crash)!
- **Fix (Subphase 8A):** Upgrade `fetcher` to parse JSON safely and throw an `Error` carrying `status` and `data.error` whenever `!res.ok` so every SWR error boundary across `/members`, `/members/[id]`, `/developers`, `/incidents`, `/vendor-slas`, and `/member/requests` renders cleanly on `401`/`403`/`404`!

### Catch 3 — **OMITTED ADMIN TELEMETRY PAGE Leaks Cross-SACCO `WebhookLog` Payloads (`src/app/(dashboard)/vendor-slas/telemetry/page.tsx`)**
- Completely omitted from the previous model's Phase 8 plan!
- Lines 26–45 have **zero `requireTenantPageSession("ADMIN")`** and fetch `webhookLogs: { orderBy: { timestamp: "desc" }, take: 5 }` plus `_count.webhookLogs` (24h) **without any `saccoId` filter** — leaking rival SACCO Horizon failure payloads into both the table and the CSV downloaded by `<ExportButton />`!
- **Fix (Subphase 8D):** Add `export const dynamic = "force-dynamic"`, call `const tenant = await requireTenantPageSession("ADMIN")`, and scope both `webhookLogs` and `_count.webhookLogs` strictly to `{ OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`.

### Catch 4 — **RATE-LIMIT TRAP: `<AutoRefresh intervalMs={2000} />` + SSR `getOnChainBalances()` on `/developer/incidents/[id]`**
- Line 66 of `src/app/(developer)/developer/incidents/[id]/page.tsx` mounts `<AutoRefresh intervalMs={2000} />`, triggering a full Server Component re-render every **2 seconds**.
- If we naively added `await getOnChainBalances(memberWallet.stellarPublicKey)` directly inside `DeveloperIncidentDetailPage` (as the previous model suggested), opening one Developer Incident tab would fire **30 live HTTP requests per minute** to `https://horizon-testnet.stellar.org/accounts/G...` — risking Horizon Testnet HTTP `429` throttling and adding ~400ms latency to every chat poll!
- **Fix (Subphase 8F):**
  1. Create dedicated authenticated **`GET /api/dev/reconcile-balance?ticketId=<id>`** (enforces `getTenantContext("DEVELOPER")`, verifies `ticket.saccoId === tenant.saccoId && ticket.assigneeId === tenant.userId`, resolves either the ticket's Member Wallet or falls back to the SACCO Treasury Wallet for pure infrastructure incidents, and calls `getOnChainBalances(publicKey)` safely with error handling).
  2. Mount a Client Component **`<BalanceReconcilerCard ticketId={ticket.id} />`** inside `/developer/incidents/[id]` that verifies live on mount and provides a **"↻ Re-Verify Live on Horizon"** button for your defense demo — zero Horizon polling during chat refreshes! Also relax `<AutoRefresh intervalMs={4000} />`.

### Catch 5 — **ARCHITECTURAL IMPOSSIBILITY IN PREVIOUS 8B: `src/app/(member)/member/profile/page.tsx` Is `"use client"`**
- `member/profile/page.tsx` currently uses `"use client"` + `useSession()` only. NextAuth's `sacco-member-token` JWT intentionally does **not** carry `MemberWallet.stellarPublicKey`.
- Therefore, rendering a read-only `G...` card directly inside a `"use client"` `member/profile/page.tsx` is impossible without either adding a new API or converting the page to an async Server Component.
- **Fix (Subphase 8B):** Convert `src/app/(member)/member/profile/page.tsx` to an async **Server Component** using `requireTenantPageSession("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)` (mirroring `(dashboard)/profile/page.tsx` and `(developer)/developer/profile/page.tsx`!), and create a tiny client companion **`src/app/(member)/member/profile/MemberProfileActions.tsx`** for copy-to-clipboard + `signOut`.

### Catch 6 — **FOUR OMITTED MEMBER PAGES Still Use Raw `getServerSession`, `(prisma as any)`, Unscoped Queries & a Corrupted Dummy-Wallet Fallback**
1. **`src/app/(member)/member/loans/page.tsx` (OMITTED!):** Uses raw `getServerSession` + `(prisma as any)` AND lines 23–31 create a **corrupted un-provisioned `MemberWallet`** (`depositsBalance: 15000, shareCapitalBalance: 2000, stellarPublicKey: null`) if missing instead of calling `ensureMemberOnChainWallet(tenant.userId)`!
2. **`src/app/(member)/member/utilities/page.tsx` (OMITTED!):** Uses raw `getServerSession` + `(prisma as any).memberWallet.findUnique` instead of `requireTenantPageSession("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)`.
3. **`src/app/(member)/member/transactions/page.tsx` (OMITTED!):** Uses raw `getServerSession` and passes only `userId` (no `saccoId`) to `<TransactionLedger />`.
4. **`src/app/(member)/member/requests/[id]/page.tsx` (OMITTED!):** Uses raw `getServerSession`, omits `saccoId` on `ticket` and `prisma.transaction.findMany({ where: { id: { in: escalatedTxnIds } } })`, fetches full `user`/`assignee` objects (including password hashes into RSC memory), and shows raw `ID: <uuid8>` with zero `stellarTxHash` explorer links!

### Catch 7 — **OMITTED 3 PORTAL LAYOUTS Needed for Zero-Flicker SSR Tenant Identity Badges**
- The previous 8A only touched `Header.tsx`, `Sidebar.tsx`, `DevSidebar.tsx`, and `MemberSidebar.tsx` (all `"use client"`). Reading `saccoName` only from `useSession()` produces an empty-badge / `"Guest User"` hydration flicker on every page load!
- All three layouts — `src/app/(dashboard)/layout.tsx`, `src/app/(developer)/layout.tsx`, and `src/app/(member)/layout.tsx` — **already await `requireTenantPageSession(...)`**! Passing `saccoName`, `saccoSlug`, `userName`, and `userRole` from the 3 Server Component layouts as props (with `useSession()` fallback) guarantees immediate, hydration-safe SACCO identity badges across all 3 portals.

### Catch 8 — **LIVE UI BUG IN `DividendDashboard.tsx`: Both Seeded Demo Members Show NO Option Selected!**
- `prisma/seed.ts` (line 267) seeds `john@akibasacco.co.ke` and `mary@stimasacco.co.ke` with `dividendPreference: DividendPreference.PAYOUT_STELLAR`.
- `src/components/DividendDashboard.tsx` (lines 167–192) only checks `preference === "PAYOUT_MPESA"` and posts `"PAYOUT_MPESA"` with M-Pesa copy (`"M-Pesa Wallet"` / `"via automated API"`). Consequently, **Option B renders unselected** for both seeded accounts!
- Additionally, line 161 hardcodes `"your 12% dividend"` instead of `{(latestRates.shareCapitalRate * 100).toFixed(1)}%` (inaccurate for Akiba's `11.5%` and Stima's `9.0%`!).
- **Fix (Subphase 8B):** Treat `preference === "PAYOUT_STELLAR" || preference === "PAYOUT_MPESA"` as Option B active, submit `"PAYOUT_STELLAR"` on click, update copy to **"Instant FOSA Wallet (Stellar)"**, and render the dynamic share dividend rate.

### Catch 9 — **`TransactionLedger.tsx` Wrong Signs (`+`/`-`) & Missing Styles for 3 New `TransactionType` Values**
- Line 84 displays `-` only for `OUT`, `WITHDRAWAL`, `UTILITY_PAYMENT`, and `AIRTIME_PURCHASE` — causing **`SHARE_PURCHASE`** and **`LOAN_REPAYMENT`** (both FOSA debits!) to render with a misleading **`+`** prefix!
- Lines 12–23 lack color badges for `SHARE_PURCHASE`, `LOAN_DISBURSEMENT`, `REFUND`, and `INTERNAL_TRANSFER`.
- Still uses `(prisma as any)`, lacks `saccoId` in `where`, caps at `take: 15`, has no clickable Stellar.Expert hash pills (`⛓ 8f3a...9c12 ↗`), and displays no Horizon failure code chip (`tx_failed` / `op_underfunded`) on `FAILED` rows.
- **Fix (Subphase 8B):** Remove `(prisma as any)`, accept `{ userId, saccoId }`, fix all signs and badges (`DEBIT_TYPES = ["WITHDRAWAL", "UTILITY_PAYMENT", "AIRTIME_PURCHASE", "P2P_TRANSFER_OUT", "SHARE_PURCHASE", "LOAN_REPAYMENT"]`), render clickable `getStellarTxUrl` pills + failure reason badges, and forward optional `stellarTxHash`/`failureReason` into `ReportTransactionButton`.

### Catch 10 — **OMITTED `SimulateFailureButton.tsx` Gives Zero Feedback During 4–5s Live Horizon Chaos Call**
- Subphase 7A upgraded `/api/debug/simulate-failure` from instant mock DB inserts to a **real live Horizon Testnet `op_underfunded` submission (~4–5s)**.
- `src/components/SimulateFailureButton.tsx` currently shows zero `react-hot-toast` loading/success/error state, says plural `"Simulate FAILED Transactions"`, and hides the returned `diagnostics.txResultCode` / `opResultCodes`!
- **Fix (Subphase 8B):** Add spinner + `toast.loading("Submitting over-balance tx to Stellar Horizon Testnet...")` → `toast.success` surfacing `tx_failed (op_underfunded)` + `router.refresh()`.

### Catch 11 — **OMITTED `UtilityEngine.tsx` & `LoanEngine.tsx` + 5 Stale `"Safaricom"` Strings That Would Fail Phase 9's Grep Gate!**
- Phase 9's exit gate runs `grep -rn -iE "safaricom|daraja" src/ prisma/` expecting **0 matches**. Our live grep found **5 active UI/component files** still containing `"safaricom"` (outside Phase 9's deleted Daraja files):
  1. `src/components/UtilityEngine.tsx` (line 199: `"Safaricom & Airtel"` → change to `"All Kenyan Networks"` + surface `data.stellarTxHash` in Paybill, Airtime & P2P toasts!).
  2. `src/components/ExportButton.tsx` (line 22 comment mentioning `"Safaricom"` + native `alert()` → clean comment + `toast.error`).
  3. `src/app/(dashboard)/page.tsx` (lines 56, 60–61, 131–136: `safaricom-mpesa` variable & `"M-PESA GATEWAY"` → `stellar-horizon` & `"STELLAR HORIZON"`).
  4. `src/app/(developer)/developer/webhook-logs/page.tsx` (lines 183–184 comment mentioning `"Safaricom M-Pesa"` → `"Stellar Horizon Network"`).
  5. `src/app/(developer)/developer/incidents/page.tsx` (line 36 comment mentioning `"Safaricom"` → `"Stellar Horizon"`).
- Also in `src/components/LoanEngine.tsx` (OMITTED!): Phase 6C routes (`/api/loans/guarantors/[id]` on `APPROVE` and `/api/loans/repay-guarantee/[id]`) settle live on Stellar Horizon (~4–5s) and return `stellarTxHash`; updating loading/success toasts and calling `router.refresh()` keeps balances synchronized!

### Catch 12 — **`HIGH` Severity Broken Across 6 Admin/Dev UI Files (Omitted in Previous Plan!)**
- `UTILITY_NOT_RECEIVED` and `AIRTIME_NOT_RECEIVED` route to `TicketSeverity.HIGH`, and Phase 7C upgraded `POST /api/tickets` to accept `HIGH` (`8h` SLA), yet **6 UI files ignore `HIGH`**:
  1. `(dashboard)/page.tsx`: severity weights `{ CRITICAL: 3, MEDIUM: 2, LOW: 1 }` sort `HIGH` **below `LOW`** and render gray!
  2. `incidents/page.tsx`: `HIGH` renders default gray badge!
  3. `incidents/archive/page.tsx` & `ArchiveFilters.tsx`: `HIGH` renders blue (same as `LOW`), and `<select>` omits `<option value="HIGH">HIGH</option>`!
  4. `NewTicketModal.tsx`: only offers 3 buttons (`LOW`, `MEDIUM`, `CRITICAL`) — impossible to create a `HIGH` ticket from the modal!
  5. `incidents/[id]/page.tsx`: `HIGH` renders blue!
  6. `developer/incidents/page.tsx` & `developer/incidents/[id]/page.tsx`: `HIGH` renders blue!
- **Fix (Subphases 8D–8F):** Give `HIGH` consistent orange styling (`orange-400`/`orange-500`), weight `3` (`CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1`), and add `HIGH` to `ArchiveFilters.tsx` and `NewTicketModal.tsx`.

### Catch 13 — **`compliance/page.tsx` Has FOUR Independent Cross-SACCO Leaks + Obsolete `Bearer` Auth Header**
- Line 17–19: `prisma.regulatoryFramework.findMany({ include: { _count: { select: { reports: true } } } })` counts **BOTH SACCOs'** reports in every tab pill! Must scope `_count` with `{ where: { saccoId: tenant.saccoId } }`.
- Line 20: `prisma.complianceReport.count()` lacks `where: { saccoId: tenant.saccoId }`.
- Lines 52, 71, 76: `reports`, `securityIncidents`, and `financialMetrics` all lack `saccoId: tenant.saccoId` — causing Akiba's `14.2%` liquidity breach (`-10%`) to drag down Stima's Audit Readiness score too!
- Lines 48–50: `prisma.user.findFirst({ where: { role: "ADMIN" } })` grabs an arbitrary SACCO's Admin ID and passes it to `<ExportPdfButton adminUserId={...} />`, which sends a spoofable `Authorization: Bearer` header (ignored by Phase 7C's cookie-authenticated `/api/export/compliance-pdf`).
- **Fix (Subphase 8E):** Scope all 5 queries by `saccoId: tenant.saccoId`, remove `adminUserId` from `ExportPdfButton` (rely on browser `sacco-admin-token` cookie, parse `Content-Disposition` filename with `${saccoSlug}` fallback, use `react-hot-toast`), and display `tenant.saccoName` in the compliance banner.

### Catch 14 — **`(dashboard)/page.tsx` SLA Compliance Bug + Hardcoded `"ALL UPLINKS STABLE"` + Missing `force-dynamic`**
- Line 75 counts `allTickets.filter(t => t.slaBreachAt && t.slaBreachAt < new Date())`, erroneously counting **resolved-on-time historical tickets** as breached once `now` passes `slaBreachAt`! Must match `analytics/page.tsx`: `t.resolvedAt ? new Date(t.resolvedAt) > new Date(t.slaBreachAt) : now > new Date(t.slaBreachAt)`.
- Line 398 hardcodes `"ALL UPLINKS STABLE"` even when a vendor is `DEGRADED` or `OUTAGE`.
- Seven tenant-scoped Server Component pages (`(dashboard)/page.tsx`, `analytics/page.tsx`, `compliance/page.tsx`, `incidents/archive/page.tsx`, `vendor-slas/telemetry/page.tsx`, `developer/page.tsx`, `developer/webhook-logs/page.tsx`) lack `export const dynamic = "force-dynamic"`, risking stale RSC caching across tenant switches!

### Catch 15 — **`members/[id]/page.tsx` Unused `canRefund` Has Eligibility Bug + Missing Refund Modal, Stellar Wallet & Ticket Links**
- Line 141: `const canRefund = !meta.refunded && tx.status !== "PENDING" && tx.type !== "INTERNAL_TRANSFER";`
  - Phase 6D's `settleAdminMemberRefund` (`src/lib/settlement.ts` lines 2382–2410) ALSO forbids refunding **`tx.type === "REFUND"`**, **`meta.isRefund`**, and **`meta.refundInProgress`**! Leaving those out would display a clickable Refund button on refund rows that immediately returns HTTP `400`!
- Also missing:
  - Member's `memberWallet.stellarPublicKey` + clickable Stellar.Expert account link + `shareCapitalBalance` card.
  - Clickable `stellarTxHash` explorer pills in the ledger table (currently only shows `tx.mpesaReceiptNumber || meta.receipt || "-"`).
  - Confirmation modal with optional reason & linked open ticket selector calling `POST /api/admin/members/[id]/refund` (with loading toast, explorer proof toast, and `mutate()` refresh).
  - Clickable `<Link href="/incidents/${ticket.id}">` on the Member's Support Tickets sidebar cards.

### Catch 16 — **OMITTED ADMIN & DEVELOPER PROFILE PAGES Lack SACCO Workspace & Treasury `G...` Identity**
- `(dashboard)/profile/page.tsx` and `(developer)/developer/profile/page.tsx` both still use raw `getServerSession` instead of `requireTenantPageSession(...)` and omit `tenant.saccoName`, `tenant.saccoSlug`, and the SACCO's read-only **Treasury Settlement Account (`tenant.treasuryPublicKey`)** with clickable Stellar.Expert link!
- Adding the SACCO Treasury card on both Admin & Developer profiles makes multi-tenant treasury isolation visually demonstrable during the defense!

### Catch 17 — **`src/lib/utils.ts` Must Stay 100% Browser-Safe (Client + Server Shared Helpers)**
- `src/lib/vendors/stellar.ts` already defines `getExplorerTxUrl` and `getExplorerAccountUrl`, but imports `@stellar/stellar-sdk` and `@/lib/prisma` (server-only!).
- `src/lib/utils.ts` must remain zero-dependency and browser-safe, exporting:
  - `formatKsh(num)` *(existing)*
  - `shortenHash(hash: string, prefixLen = 4, suffixLen = 4): string`
  - `shortenPublicKey(publicKey: string, prefixLen = 6, suffixLen = 4): string`
  - `getStellarTxUrl(txHash: string): string` *(using `process.env.NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL || "https://stellar.expert/explorer/testnet"`)*
  - `getStellarHorizonTxUrl(txHash: string): string` *(using `process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL || "https://horizon-testnet.stellar.org"`)*
  - `getStellarAccountUrl(publicKey: string): string`

### Catch 18 — **Developer Portal `/developer/webhook-logs` & `/developer/incidents/[id]` Need Structured Horizon XDR Diagnostics (Not Raw JSON Blobs)**
- `/developer/webhook-logs/page.tsx` currently never displays `log.errorMessage` or `log.payload` (`result_xdr`, `opResultCodes`, `memo`) at all!
- `/developer/incidents/[id]/page.tsx` dumps raw `JSON.stringify(tx.metadata)` in `9px` text and shows `tx.mpesaReceiptNumber || "-"`!
- Enhancing both with structured Horizon diagnostic cards (`txResultCode`, `opResultCodes` badges, expandable `result_xdr` trace, `stellarMemo`, clickable Stellar.Expert + Horizon JSON links, and matching tenant `stellar-horizon` `WebhookLog` rows) completes the end-to-end **Chaos → Report → Escalate → Developer XDR Trace + Live `MATCHED ✓` Reconciler** story!

---

## 3. Atomic Subphase Specifications (8A → 8B → 8C → 8D → 8E → 8F)

### Subphase 8A — Browser-Safe Stellar Helpers, Error-Aware SWR Fetcher & SSR Tenant Chrome (10 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/lib/utils.ts` | Modify | Keep `formatKsh`. Add browser-safe, zero-dependency helpers:<br>• `getStellarExplorerBaseUrl()` (`process.env.NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL \|\| "https://stellar.expert/explorer/testnet"`, trailing-slash trimmed)<br>• `getStellarHorizonBaseUrl()` (`process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL \|\| "https://horizon-testnet.stellar.org"`, trailing-slash trimmed)<br>• `shortenHash(hash: string, prefixLen = 4, suffixLen = 4): string`<br>• `shortenPublicKey(publicKey: string, prefixLen = 6, suffixLen = 4): string`<br>• `getStellarTxUrl(txHash: string): string` (`${explorer}/tx/${txHash}`)<br>• `getStellarHorizonTxUrl(txHash: string): string` (`${horizon}/transactions/${txHash}`)<br>• `getStellarAccountUrl(publicKey: string): string` (`${explorer}/account/${publicKey}`) |
| `src/lib/fetcher.ts` | Modify | Upgrade `fetcher` to check `if (!res.ok)`, safely parse JSON error message (`payload?.error \|\| \`Request failed (\${res.status})\``), and throw a typed `Error & { status?: number }` so all `useSWR` error states handle `401`/`403`/`404`/`500` cleanly without crashing `.filter()` or `.substring()`! |
| `src/lib/ticket-routing.ts` | Modify | Keep existing `CATEGORY_SEVERITY_MAP`, `deriveSeverity`, and `deriveSlaDeadline`. Export shared UI constants:<br>• `TICKET_CATEGORY_LABELS: Record<string, string>` (mapping `STELLAR_SETTLEMENT_FAILURE` → `"Settlement / Financial Failure"`, `TRANSACTION_DISPUTE` → `"Transaction Dispute"`, `UTILITY_NOT_RECEIVED` → `"KPLC Tokens Not Received"`, `AIRTIME_NOT_RECEIVED` → `"Airtime Not Received"`, `LOAN_DELAY` → `"Loan Approval Delay"`, `ACCOUNT_ISSUE` → `"Account / Profile Issue"`, `GENERAL` → `"General Inquiry"`, plus legacy `MPESA_FAILURE` fallback `"Legacy Payment Failure"`).<br>• `MEMBER_TICKET_CATEGORIES` array (starting with `STELLAR_SETTLEMENT_FAILURE`, omitting deprecated `MPESA_FAILURE` from new ticket pickers!).<br>• `formatTicketCategory(category: string \| null \| undefined): string`. |
| `src/app/(dashboard)/layout.tsx` | Modify | Capture `const tenant = await requireTenantPageSession("ADMIN")`. Pass `saccoName={tenant.saccoName}`, `saccoSlug={tenant.saccoSlug}`, `userName={tenant.name}`, `userRole={tenant.role}` to `<Sidebar />`, and `saccoName={tenant.saccoName}`, `saccoSlug={tenant.saccoSlug}` to `<Header />`. |
| `src/app/(developer)/layout.tsx` | Modify | Capture `const tenant = await requireTenantPageSession("DEVELOPER")`. Pass `saccoName={tenant.saccoName}`, `saccoSlug={tenant.saccoSlug}`, `userName={tenant.name}` to `<DevSidebar />`. |
| `src/app/(member)/layout.tsx` | Modify | Capture `const tenant = await requireTenantPageSession("MEMBER")`. Pass `saccoName={tenant.saccoName}`, `saccoSlug={tenant.saccoSlug}`, `userName={tenant.name}` to `<MemberSidebar />`. |
| `src/components/Header.tsx` | Modify | Accept optional `saccoName?: string` and `saccoSlug?: string` props (fallback to `useSession().data?.user?.saccoName`). Render a crisp active-tenant identity badge (e.g., `● AKIBA SMART SACCO`) beside `"Operations Dashboard"`. |
| `src/components/Sidebar.tsx` | Modify | Accept optional SSR props `{ saccoName?, saccoSlug?, userName?, userRole? }` (falling back to typed `session?.user`, removing `(session?.user as any)`!). Display a prominent active SACCO pill badge directly under `"SACCO Connect"` / `"ITSM v4.8"` (e.g., `AKIBA SMART SACCO` in blue glass pill). |
| `src/components/DevSidebar.tsx` | Modify | Accept optional SSR props `{ saccoName?, saccoSlug?, userName? }` (falling back to typed `session?.user`). Display a violet-accented active SACCO badge directly under `"DEV PORTAL"` so switching between Bob (Akiba) and Alice (Stima) is unmistakable. |
| `src/components/MemberSidebar.tsx` | Modify | Accept optional SSR props `{ saccoName?, saccoSlug?, userName? }` (removing `(session?.user as any)`!). Display an emerald/blue-accented active SACCO badge directly under `"MEMBER PORTAL"` so John (Akiba) vs Mary (Stima) is instantly distinguishable. |

**Gate 8A (Chrome & Shared Primitives Verification):**
- `npx eslint` across all 10 files (`0` errors, `0` warnings).
- `npx tsc --noEmit` (`0` errors in active `src/`).
- Unit check verifying `shortenHash`, `shortenPublicKey`, `getStellarTxUrl`, `getStellarHorizonTxUrl`, `getStellarAccountUrl`, `formatTicketCategory`, and `fetcher` throwing on HTTP `404`.
- Visual check across Admin (`/`), Developer (`/developer`), and Member (`/member`): all 3 portals immediately render the logged-in SACCO name badge with zero `"Guest User"` flicker.

---

### Subphase 8B — Member Portal Core Financial UX: Hub, Ledger, Chaos Button, Profile & Dividends (7 files: 1 new, 6 modified)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/components/QuickTransactionHub.tsx` | Modify | • Replace all M-Pesa / STK Push copy with zero-crypto-friction instant settlement labels:<br>  - `DEPOSIT`: `"Instant Deposit"` / `"Top up FOSA or BOSA Savings"`<br>  - `WITHDRAW`: `"Instant Withdrawal"` / `"Cash out from FOSA liquidity"`<br>  - `REPAY`: `"Repay Loan"` / `"Clear active loan from FOSA"`<br>  - `TRANSFER`: `"BOSA to FOSA"` / `"Move savings to spendable liquidity"`<br>  - `BUY_SHARES`: `"Buy Share Capital"` / `"Increase ownership equity via FOSA"`<br>  - Subtitle: `"Instant 24/7 settlements powered by Stellar"`<br>• Inside the `DEPOSIT` modal, add a segmented **`[ FOSA Spendable | BOSA Savings ]`** `destinationBucket` selector (default `"FOSA"`), showing helper text explaining FOSA = instant spendable balance vs BOSA = 3× loan collateral savings, and send `{ amount: Number(amount), destinationBucket }` to `POST /api/transactions/deposit`.<br>• Add client balance checks for `BUY_SHARES` and `REPAY` against `withdrawableBalance`.<br>• Update modal submit button text per action (e.g., `"Confirm Deposit"`, `"Confirm Withdrawal"`, `"Confirm Repayment"`, `"Confirm Transfer"`, `"Purchase Shares"` — never `"Trigger M-Pesa"`!).<br>• Update loading toast (`"Settling on Stellar network..."`) and success toast: surface `data.message` (or action-specific confirmation) plus shortened tx hash `Ref: ${shortenHash(data.stellarTxHash)}` when returned, then `router.refresh()`. |
| `src/app/(member)/member/transactions/page.tsx` | Modify | Replace raw `getServerSession(memberAuthOptions)` with `const tenant = await requireTenantPageSession("MEMBER")`. Show `tenant.saccoName` in header badge/subtitle and pass `<TransactionLedger userId={tenant.userId} saccoId={tenant.saccoId} />`. |
| `src/components/TransactionLedger.tsx` | Modify | • Accept `{ userId: string; saccoId: string }`. Remove `(prisma as any)`. Query `prisma.transaction.findMany({ where: { userId, saccoId }, orderBy: { timestamp: "desc" }, take: 25 })`.<br>• Add complete `getTypeStyles` mapping for all 11 `TransactionType` enum values (adding `SHARE_PURCHASE`, `LOAN_DISBURSEMENT`, `REFUND`, `INTERNAL_TRANSFER`).<br>• Fix amount sign logic: `DEBIT_TYPES` (`WITHDRAWAL`, `UTILITY_PAYMENT`, `AIRTIME_PURCHASE`, `P2P_TRANSFER_OUT`, `SHARE_PURCHASE`, `LOAN_REPAYMENT`) show `-`; `INTERNAL_TRANSFER` shows `⇄`; credit types (`DEPOSIT`, `P2P_TRANSFER_IN`, `LOAN_DISBURSEMENT`, `REFUND`) show `+`.<br>• Update Context / Proof column header to **"Proof / Reference"**:<br>  - When `tx.stellarTxHash` is present, render a clickable pill `<a href={getStellarTxUrl(tx.stellarTxHash)} target="_blank" rel="noopener noreferrer">` displaying `⛓ ${shortenHash(tx.stellarTxHash)} ↗` alongside any context info (KPLC token, phone, memo, or FOSA/BOSA bucket).<br>  - When `tx.status === "FAILED"`, render a compact diagnostic chip from `metadata.opResultCodes?.[0] || metadata.txResultCode || metadata.failureReason`.<br>• Pass `stellarTxHash={tx.stellarTxHash}` and `failureReason` to `<ReportTransactionButton />` on `FAILED` rows. |
| `src/components/SimulateFailureButton.tsx` | Modify | Add `react-hot-toast` loading/success/error notifications (`toast.loading("Submitting over-balance tx to Stellar Horizon Testnet...")`), handle `!res.ok` error payloads cleanly, display returned Horizon diagnostics (`${data.diagnostics.txResultCode} • ${data.diagnostics.opResultCodes.join(", ")}`) in the success toast, show inline spinner while pending, and rename button label to `"⚡ Simulate Horizon Chaos Failure"`. |
| `src/app/(member)/member/profile/page.tsx` | Modify | Convert from `"use client"` to an async **Server Component** (`export const dynamic = "force-dynamic"`). Authenticate via `const tenant = await requireTenantPageSession("MEMBER")` and load `const wallet = await ensureMemberOnChainWallet(tenant.userId)`. Display:<br>• Member identity header (name, role, active SACCO badge `tenant.saccoName`)<br>• Email & registered phone number<br>• Read-only **Stellar Settlement Account** card displaying `wallet.stellarPublicKey` (monospace), `ACTIVE ON TESTNET` badge (`wallet.stellarAccountActive`), clickable **`View on Stellar.Expert ↗`** (`getStellarAccountUrl`), and copy button + Sign Out via `<MemberProfileActions />`. |
| `src/app/(member)/member/profile/MemberProfileActions.tsx` | **Create** | Small `"use client"` companion providing: (1) `<CopyStellarKeyButton publicKey={...} />` using `navigator.clipboard.writeText` + `toast.success("Public key copied")` and (2) `<MemberSignOutButton />` calling `signOut({ callbackUrl: "/login" })`. |
| `src/components/DividendDashboard.tsx` | Modify | • Fix Option B selection bug for seeded members: treat `preference === "PAYOUT_STELLAR" || preference === "PAYOUT_MPESA"` as active, and call `handleUpdatePreference("PAYOUT_STELLAR")` on click.<br>• Rebrand Option B from `"M-Pesa Wallet"` to **"Instant FOSA Wallet (Stellar)"** with copy `"Payout directly to your custodial Stellar FOSA settlement wallet for instant liquidity."`<br>• Replace hardcoded `"12%"` on line 161 with dynamic `{(latestRates.shareCapitalRate * 100).toFixed(1)}%`.<br>• Type props cleanly (removing `any` casts) and revert to previous `preference` on error instead of stale `initialPreference`. |

**Gate 8B (Member Core Financial UX Proof):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 7 files).
- Live UI / E2E verification as `john@akibasacco.co.ke`:
  1. Perform a `FOSA` deposit and a `BOSA` deposit via `QuickTransactionHub` → verify balances update and toast displays shortened Stellar hash.
  2. Open `/member/transactions` → confirm clickable `⛓ xxxx...xxxx ↗` Stellar.Expert links open valid Testnet transactions and `SHARE_PURCHASE` / `LOAN_REPAYMENT` show `-` signs.
  3. Open `/member/profile` → confirm `Akiba Smart SACCO` + full `G...` public key + copy button + valid Stellar.Expert account link.
  4. Open `/member/dividends` → confirm Option B (`PAYOUT_STELLAR`) renders selected out-of-the-box and shows Akiba's dynamic rate (`11.5%`).
  5. Click `"⚡ Simulate Horizon Chaos Failure"` → confirm toast reports `tx_failed` / `op_underfunded` and a `FAILED` row appears with `⚠ Report Issue`.

---

### Subphase 8C — Member Portal Support, Loans & Utilities Tenant Lockdown (7 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/components/ReportTransactionButton.tsx` | Modify | • Accept optional `stellarTxHash?: string \| null` and `failureReason?: string \| null` props (backwards-compatible!).<br>• Default category for failed non-loan transactions to `"STELLAR_SETTLEMENT_FAILURE"` (with `"TRANSACTION_DISPUTE"` and `"LOAN_DELAY"` options — replacing `"MPESA_FAILURE"` / `"M-Pesa / Financial Failure"` with `"STELLAR_SETTLEMENT_FAILURE"` / `"Settlement / Financial Failure"`!).<br>• Pre-fill description with `Transaction ID`, `Stellar Tx Hash` (if present), and `Horizon Diagnostic` (if present).<br>• Replace native `alert(...)` with `react-hot-toast` (`toast.success` / `toast.error`). |
| `src/app/(member)/member/requests/page.tsx` | Modify | Import `MEMBER_TICKET_CATEGORIES` and `formatTicketCategory` from `@/lib/ticket-routing`. Replace `"M-Pesa / Financial Failure"` (`MPESA_FAILURE`) with `"Settlement / Financial Failure"` (`STELLAR_SETTLEMENT_FAILURE`), use Next.js `useRouter()` instead of `window.location.href`, and remove `any` casts. |
| `src/app/(member)/member/requests/[id]/page.tsx` | Modify | • Replace `getServerSession(memberAuthOptions)` with `const tenant = await requireTenantPageSession("MEMBER")`.<br>• Query ticket strictly via `prisma.ticket.findFirst({ where: { id, memberId: tenant.userId, saccoId: tenant.saccoId }, include: { activities: { where: { isPublic: true }, orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, role: true } } } }, assignee: { select: { id: true, name: true } } } })` — zero password hashes in RSC memory!<br>• Scope `linkedTransactions` strictly via `where: { id: { in: uniqueIds }, userId: tenant.userId, saccoId: tenant.saccoId }`.<br>• Render clickable `⛓ ${shortenHash(tx.stellarTxHash)} ↗` (`getStellarTxUrl`) on Linked Evidence cards when present, and format `ticket.category` via `formatTicketCategory`. |
| `src/app/(member)/member/loans/page.tsx` | Modify | Replace raw `getServerSession` + broken dummy-wallet `(prisma as any).memberWallet.create(...)` with `const tenant = await requireTenantPageSession("MEMBER")` and `const wallet = await ensureMemberOnChainWallet(tenant.userId)`. Remove `(prisma as any)` from `loanAccount.findMany`, and display `tenant.saccoName` in page subtitle. |
| `src/components/LoanEngine.tsx` | Modify | Use `useRouter()` to call `router.refresh()` after guarantor `APPROVE` (loan disbursement) and `handleGuarantorRepayment` so borrowing power and balances refresh immediately; surface `Ref: ${shortenHash(data.stellarTxHash)}` in success toasts when present; refine loading toasts (`"Settling loan disbursement on Stellar..."` / `"Settling guarantee repayment on Stellar..."`). |
| `src/app/(member)/member/utilities/page.tsx` | Modify | Replace raw `getServerSession` + `(prisma as any).memberWallet.findUnique` with `const tenant = await requireTenantPageSession("MEMBER")` and `const wallet = await ensureMemberOnChainWallet(tenant.userId)`. Pass `userPhone={tenant.phoneNumber || ""}` and show `tenant.saccoName` context. |
| `src/components/UtilityEngine.tsx` | Modify | • Line 199: Change `"Safaricom & Airtel"` → **`"All Kenyan Networks"`** (clears Phase 9 `grep -iE "safaricom|daraja"` blocker!).<br>• Safely read `data.transaction?.metadata?.generatedToken` (preventing crash if metadata is empty).<br>• Include shortened `stellarTxHash` (`Ref: ${shortenHash(data.stellarTxHash)}`) in Paybill, Airtime, and P2P success toasts, and update P2P loading toast to `"Settling instant P2P transfer on Stellar..."`. |

**Gate 8C (Member Complete Portal Audit):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 7 files).
- `grep -rn "getServerSession\|prisma as any" "src/app/(member)/" src/components/TransactionLedger.tsx` → confirm **`0` hits**!
- Live Member loop: Trigger chaos failure → click `⚠ Report Issue` → confirm `STELLAR_SETTLEMENT_FAILURE` category & pre-filled Horizon diagnostic → submit → open `/member/requests/[id]` → verify Linked Evidence displays cleanly.

---

### Subphase 8D — Admin Operations Overview, Vendor SLAs, Telemetry & Analytics Lockdown (6 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/(dashboard)/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("ADMIN")`.<br>• Scope `activeTickets` and `allTickets` strictly by `saccoId: tenant.saccoId`.<br>• Replace `safaricom-mpesa` lookup & `"M-PESA GATEWAY"` Card 1 with `v.slug === "stellar-horizon"` and **`"STELLAR HORIZON"`** (removing all `safaricom` variable names!).<br>• Fix severity sorting weights to `{ CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }` and add orange `HIGH` badge styling.<br>• Fix SLA Compliance math so resolved-on-time tickets (`resolvedAt <= slaBreachAt`) are NOT counted as breached.<br>• Make bottom-right uplink status dynamic (`ALL UPLINKS STABLE` only when all vendors are `OPERATIONAL`, else `DEGRADED UPLINK DETECTED` in amber/red). |
| `src/app/(dashboard)/vendor-slas/page.tsx` | Modify | • Replace `"Mobile Money Gateway"` filter pill (`href` + `getCategoryCount`) with **`"Blockchain Settlement Rail"`** (`href="/vendor-slas?category=Blockchain%20Settlement%20Rail"`).<br>• Include `VendorStatus.OUTAGE` in `activeVendors` filter (so outage vendors remain visible on Kanban!).<br>• Add `HIGH` severity badge color (orange) and wrap ticket cards/IDs in `<Link href={`/incidents/${ticket.id}`}>` so Admins can jump directly into ticket workspaces. |
| `src/app/(dashboard)/vendor-slas/telemetry/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("ADMIN")`.<br>• Scope `activeVendor.webhookLogs` strictly to `where: { OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`, and scope `_count.webhookLogs` to `where: { timestamp: { gte: twentyFourHoursAgo }, OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`! Seals cross-SACCO webhook payload leak in both the table and CSV export! |
| `src/components/ExportButton.tsx` | Modify | Remove stale `"Safaricom"` comment on line 22 (Phase 9 grep gate!), replace native `alert("No logs to export!")` with `toast.error("No logs to export!")`, and properly escape internal double quotes (`""`) in CSV cells. |
| `src/app/(dashboard)/analytics/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("ADMIN")`.<br>• Scope both `currentPeriodTickets` and `previousPeriodTickets` strictly with `saccoId: tenant.saccoId`.<br>• Change Vendor Scorecards grid container on line 557 from `lg:grid-cols-4` to **`lg:grid-cols-3`** so the 3 live vendors (`Stellar Horizon Network`, `Fintech CBS Core`, `USSD Gateway Node`) fill the row evenly! |
| `src/app/(dashboard)/profile/page.tsx` | Modify | Replace raw `getServerSession(adminAuthOptions)` with `const tenant = await requireTenantPageSession("ADMIN")`. Display active SACCO workspace (`tenant.saccoName` / `tenant.saccoSlug`) plus a read-only **SACCO Treasury Settlement Account** card displaying `tenant.treasuryPublicKey` with clickable **`View Treasury on Stellar.Expert ↗`** (`getStellarAccountUrl`). |

**Gate 8D (Admin Overview & Telemetry Tenant Isolation):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 6 files).
- Verify `/` displays **`STELLAR HORIZON`** with live Horizon latency/uptime, `/vendor-slas` filters `"Blockchain Settlement Rail"` cleanly, `/analytics` renders 3 equal-width vendor scorecards, and Akiba Admin vs Stima Admin see completely independent ticket counts and `WebhookLog` feeds on `/vendor-slas/telemetry`.

---

### Subphase 8E — Admin Incidents, Compliance PDF, Member 360 & Stellar Refund UI (8 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/(dashboard)/incidents/page.tsx` | Modify | • Add orange `HIGH` severity badge & dot styling (lines 197–207).<br>• Fix `breachedCount` & `filter === "breached"` to check all active (non-`RESOLVED`/`CLOSED`) breached tickets rather than only `status === "OPEN"` (so breached `IN_PROGRESS` tickets are counted too!).<br>• Format `ticket.category` using `formatTicketCategory` from `@/lib/ticket-routing`.<br>• Guard `Array.isArray(tickets)` defensively. |
| `src/app/(dashboard)/incidents/archive/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("ADMIN")`.<br>• Initialize `const whereClause: Prisma.TicketWhereInput = { saccoId: tenant.saccoId };` so all archive queries and `totalCount` are strictly tenant-isolated!<br>• Validate URL `severity` against `Object.values(TicketSeverity)` before assigning to `whereClause` (prevents Prisma runtime error on arbitrary query params).<br>• Add orange `HIGH` severity badge styling. |
| `src/components/ArchiveFilters.tsx` | Modify | Add `<option value="HIGH">HIGH</option>` between `CRITICAL` and `MEDIUM` in the Severity Level selector. |
| `src/components/NewTicketModal.tsx` | Modify | Expand severity state to `"LOW" | "MEDIUM" | "HIGH" | "CRITICAL"` and render a 4-column severity selector grid (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) matching Phase 7C's `POST /api/tickets`; call `router.refresh()` + `toast.success` on ticket creation. |
| `src/app/(dashboard)/incidents/[id]/page.tsx` | Modify | • **CRITICAL SECURITY FIX:** Authenticate via `const tenant = await requireTenantPageSession("ADMIN")`.<br>• Replace `ticket.findUnique({ where: { id } })` with `prisma.ticket.findFirst({ where: { id, saccoId: tenant.saccoId }, include: { vendor: true, assignee: { select: { id: true, name: true, email: true } }, member: { select: { id: true, name: true, email: true } }, activities: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, role: true } } } } } })`.<br>• Replace `developers = findMany({ where: { role: "DEVELOPER" } })` with `prisma.user.findMany({ where: { role: Role.DEVELOPER, saccoId: tenant.saccoId }, select: { id: true, name: true }, orderBy: { name: "asc" } })` — **eliminates bcrypt password hash RSC leak and rival SACCO developer exposure!**<br>• Scope `escalatedTransactions` strictly with `where: { id: { in: uniqueIds }, saccoId: tenant.saccoId }`.<br>• Add `HIGH` severity badge color, display clickable `⛓ ${shortenHash(tx.stellarTxHash)} ↗` links (instead of `mpesaReceiptNumber || "-"`), and display compact Horizon failure codes (`txResultCode` / `opResultCodes`) on `FAILED` rows. |
| `src/app/(dashboard)/compliance/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("ADMIN")`.<br>• Scope **all 5 queries** strictly by `saccoId: tenant.saccoId`:<br>  1. `allFrameworks`: `_count: { select: { reports: { where: { saccoId: tenant.saccoId } } } }`<br>  2. `totalReportsCount`: `prisma.complianceReport.count({ where: { saccoId: tenant.saccoId } })`<br>  3. `reports`: `filterConditions.saccoId = tenant.saccoId`<br>  4. `securityIncidents`: `where: { saccoId: tenant.saccoId, isSecurityIncident: true }`<br>  5. `financialMetrics`: `where: { saccoId: tenant.saccoId, metricType: "LIQUIDITY_RATIO" }`<br>• Delete `prisma.user.findFirst({ where: { role: "ADMIN" } })` completely!<br>• Render `${tenant.saccoName}` in the Q3 Regulatory Compliance header and pass `<ExportPdfButton saccoSlug={tenant.saccoSlug} />`. |
| `src/components/compliance/ExportPdfButton.tsx` | Modify | • Replace `{ adminUserId: string }` prop with `{ saccoSlug?: string }`.<br>• Remove spoofable `Authorization: Bearer` header (browser automatically sends `sacco-admin-token` cookie to Phase 7C's `POST /api/export/compliance-pdf`).<br>• Parse server's `Content-Disposition` filename (fallback `${saccoSlug || "sacco"}_Compliance_Report_${date}.pdf`) and replace native `alert(...)` with `react-hot-toast`. |
| `src/app/(dashboard)/members/[id]/page.tsx` | Modify | • Display the member's **Share Capital** card (3-col wallet snapshot: BOSA, FOSA, Share Capital) and read-only **Stellar Settlement Account (`G...`)** pill with clickable Stellar.Expert link (`getStellarAccountUrl`) in the top header.<br>• Update `Ref/Receipt` column to render clickable `⛓ ${shortenHash(tx.stellarTxHash)} ↗` Stellar.Expert links (with `mpesaReceiptNumber` legacy fallback) plus an **Action** column.<br>• Fix refund eligibility to match Phase 6D `settleAdminMemberRefund` strictly:<br>  `const canRefund = !meta.refunded && !meta.isRefund && !meta.refundInProgress && tx.status !== "PENDING" && tx.type !== "INTERNAL_TRANSFER" && tx.type !== "REFUND";`<br>• Wire an **"Issue Refund"** button on eligible rows opening a dedicated **Stellar Dispute Refund Modal** (pre-filled amount, editable `reason`, optional linked open `ticketId` dropdown from `member.memberTickets`) submitting `POST /api/admin/members/${id}/refund`, showing live toast with shortened refund `stellarTxHash`, and calling `mutate()` so FOSA balance & `REFUND` ledger row update immediately!<br>• Turn Support Ticket cards into clickable `<Link href={`/incidents/${ticket.id}`}>` elements. |

**Gate 8E (Admin Lockdown, Compliance Isolation & Stellar Refund Proof):**
- `npx eslint` + `npx tsc --noEmit` (`0` errors across all 8 files).
- Security check on `/incidents/[id]`: verify `developers` query selects only `{ id, name }`, zero password fields anywhere, and visiting a Stima ticket UUID while logged in as Akiba Admin renders `<TicketNotFound />`.
- Compliance check: log in as `admin@akibasacco.co.ke` (Audit Readiness **`90.0%`** due to `14.2%` liquidity breach) vs `admin@stimasacco.co.ke` (Audit Readiness **`100.0%`** with `18.6%` liquidity), and export distinct tenant-scoped PDFs via `ExportPdfButton`.
- Refund check: on `/members/[johnId]`, issue a real Stellar refund (`SACCO Treasury → John Wallet`) via the new modal, verify FOSA increases, `REFUND` row shows clickable Stellar.Expert tx hash, and original row switches to `Refunded` (preventing double-refund).

---

### Subphase 8F — Developer Portal Tenant Isolation, Horizon XDR Inspector & Live On-Chain Balance Reconciler (7 files: 2 new, 5 modified)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/api/dev/reconcile-balance/route.ts` | **Create** | • `export const dynamic = "force-dynamic"`. Authenticate via `const tenant = await getTenantContext("DEVELOPER")`.<br>• Read `?ticketId=<uuid>`. Verify ticket exists with `prisma.ticket.findFirst({ where: { id: ticketId, saccoId: tenant.saccoId }, select: { id: true, saccoId: true, assigneeId: true, memberId: true, metadata: true } })` (`404` if missing or rival SACCO!).<br>• Verify `ticket.assigneeId === tenant.userId` (`403` if unassigned or assigned to another developer!).<br>• Target resolution:<br>  1. Resolve `memberId` from `ticket.memberId` (or fallback from first `escalatedTransactionIds` transaction scoped to `saccoId: tenant.saccoId`).<br>  2. If a member exists, fetch `memberWallet` (`where: { userId: resolvedMemberId, user: { saccoId: tenant.saccoId } }`) + member `name`/`email`. Call `getOnChainBalances(wallet.stellarPublicKey)` and compute `deltaKes = Number((onChain.kesBalance - wallet.withdrawableBalance).toFixed(7))` and `status = !wallet.stellarPublicKey ? "UNPROVISIONED" : Math.abs(deltaKes) < 0.005 ? "MATCHED" : "DRIFT"`.<br>  3. If the ticket is a pure vendor outage (no member), reconcile **`tenant.treasuryPublicKey`** (`scope: "TREASURY"`) via `getOnChainBalances(tenant.treasuryPublicKey)` returning live Treasury KES + XLM reserves!<br>• Return `{ scope, targetLabel, publicKey, explorerUrl, horizonUrl, dbWithdrawableBalance, onChainKesBalance, onChainXlmBalance, accountExists, hasKesTrustline, deltaKes, status, checkedAt }`. Gracefully return `503` JSON if Horizon is unreachable (never unhandled 500!). |
| `src/components/BalanceReconcilerCard.tsx` | **Create** | `"use client"` component accepting `{ ticketId: string }`.<br>• Fetches `/api/dev/reconcile-balance?ticketId=${ticketId}` once on mount (never re-fired by 4-second chat `<AutoRefresh>`!) and provides a **"↻ Re-Verify Live on Horizon"** button.<br>• Renders side-by-side comparison:<br>  - **PostgreSQL FOSA (`withdrawableBalance`)** vs **Live Stellar Horizon On-Chain `KES`** (or **SACCO Treasury Live On-Chain `KES`** for vendor tickets)<br>  - **On-Chain `XLM` Reserve** + Trustline badge<br>  - Monospace `G...` address with copy button + clickable **`Stellar.Expert ↗`** & **`Horizon JSON ↗`** links<br>  - High-contrast status pill: **`MATCHED ✓`** (emerald) when `Math.abs(deltaKes) < 0.005`, **`DRIFT DETECTED`** (red) otherwise, with exact `checkedAt` timestamp! |
| `src/app/(developer)/developer/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("DEVELOPER")`.<br>• Scope both `vendors[*].webhookLogs` AND `recentWebhookLogs` strictly with `where: { OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`.<br>• Show `tenant.saccoName` in the page subtitle. |
| `src/app/(developer)/developer/webhook-logs/page.tsx` | Modify | • Add `export const dynamic = "force-dynamic"`. Authenticate with `const tenant = await requireTenantPageSession("DEVELOPER")`.<br>• Scope `prisma.webhookLog.findMany` with `AND: [{ OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }]` alongside `vendorId` and `resolved` filters.<br>• Remove stale `"Safaricom M-Pesa"` comment on lines 183–184.<br>• Add an expandable **`Payload / XDR Trace`** cell (`<details>`) surfacing `log.errorMessage`, Horizon `txResultCode`, `opResultCodes` pills, `memo`, and base64 `resultXdr` so Developers can inspect real Horizon XDR failures right inside `/developer/webhook-logs`! |
| `src/app/(developer)/developer/incidents/page.tsx` | Modify | • Replace `getServerSession(devAuthOptions)` with `const tenant = await requireTenantPageSession("DEVELOPER")`.<br>• Scope `prisma.ticket.findMany` strictly with `where: { saccoId: tenant.saccoId, assigneeId: tenant.userId, status: { not: "CLOSED" } }`.<br>• Fix `HIGH` severity dot color (orange), show `tenant.saccoName` context, and remove stale `"Safaricom"` comment on line 36. |
| `src/app/(developer)/developer/incidents/[id]/page.tsx` | Modify | • Replace `getServerSession(devAuthOptions)` with `const tenant = await requireTenantPageSession("DEVELOPER")`.<br>• Query ticket strictly via `prisma.ticket.findFirst({ where: { id, saccoId: tenant.saccoId }, include: { vendor: true, assignee: { select: { id: true, name: true, email: true } }, member: { select: { id: true, name: true, email: true } }, activities: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, role: true } } } } } })`.<br>• Enforce `if (ticket.assigneeId !== tenant.userId) redirect("/unauthorized");`.<br>• Scope `escalatedTransactions` strictly with `where: { id: { in: uniqueIds }, saccoId: tenant.saccoId, ...(ticket.memberId ? { userId: ticket.memberId } : {}) }`.<br>• Also fetch up to 5 recent tenant-scoped `stellar-horizon` `WebhookLog` rows (`where: { vendor: { slug: "stellar-horizon" }, OR: [{ saccoId: tenant.saccoId }, { saccoId: null }] }`, `take: 5`) to display linked Horizon XDR failure traces.<br>• Mount **`<BalanceReconcilerCard ticketId={ticket.id} />`** directly in the workspace!<br>• Upgrade Escalated Transaction Evidence table to show:<br>  - Clickable `⛓ ${shortenHash(tx.stellarTxHash)} ↗` (**Stellar.Expert**) + **`Horizon JSON ↗`** (`getStellarHorizonTxUrl`)<br>  - `tx.stellarMemo`<br>  - Structured Horizon diagnostic panel for `FAILED` transactions (`txResultCode`, `opResultCodes` badges, copyable/scrollable `resultXdr` base64 trace)!<br>• Add `HIGH` severity badge color and change `<AutoRefresh intervalMs={4000} />`. |
| `src/app/(developer)/developer/profile/page.tsx` | Modify | Replace raw `getServerSession(devAuthOptions)` with `const tenant = await requireTenantPageSession("DEVELOPER")`. Display active SACCO workspace (`tenant.saccoName` / `tenant.saccoSlug`) plus read-only **SACCO Treasury Settlement Account (`tenant.treasuryPublicKey`)** with clickable Stellar.Expert link (`getStellarAccountUrl`). |

**Gate 8F (Developer XDR Trace, Live Balance Reconciler & Repo-Wide Phase 8 Exit Check):**
- `npx eslint` across all 7 files (`0` errors, `0` warnings).
- `npx tsc --noEmit` across the **entire repo** — confirm **ZERO TypeScript errors in ANY active `src/` file** (only Phase 9's deprecated `webhooks/safaricom/route.ts`, obsolete `create_devs.ts`, and stale `.next/types/validator.ts`).
- `grep -rn -iE "safaricom|daraja" src/app/ src/components/ src/lib/ --exclude-dir=api` → confirm **ONLY `src/lib/vendors/safaricom.ts`** remains (ready for deletion in Phase 9!).
- `grep -rn "getServerSession" src/app/ src/components/ --exclude-dir=api` → confirm **`0` hits** across every single page & component in the app!
- `grep -rn "prisma as any" src/app/ src/components/ --exclude-dir=api` → confirm **`0` hits** across every single page & component in the app!
- Live verification script (`verify_gate_8f.ts` in scratch dir):
  1. Prove `reconcile-balance` denies rival-SACCO developer (`alice@stimasacco.co.ke` on Akiba ticket → `404`) and unassigned same-SACCO developer (`403`).
  2. Prove live Horizon Testnet reconciliation for assigned Akiba Developer (`bob@akibasacco.co.ke`) on John's ticket returns **`status: "MATCHED"`**, `Math.abs(deltaKes) < 0.005`, real `onChainXlmBalance > 0`, and valid Stellar.Expert + Horizon URLs!
  3. Prove Treasury fallback reconciliation for vendor-only `stellar-horizon` incident returns `scope: "TREASURY"` with Akiba's live Treasury balance (`>= 0 KES`).
  4. Full DB teardown back to exact baseline!

---

## 4. Complete File Inventory Summary (Phase 8A–8F)

| Subphase | Files Touched | Count | Primary Verification Focus |
| :--- | :--- | :---: | :--- |
| **8A** | `src/lib/utils.ts`, `src/lib/fetcher.ts`, `src/lib/ticket-routing.ts`, `(dashboard)/layout.tsx`, `(developer)/layout.tsx`, `(member)/layout.tsx`, `Header.tsx`, `Sidebar.tsx`, `DevSidebar.tsx`, `MemberSidebar.tsx` | 10 | Browser-safe explorer helpers, error-throwing SWR fetcher, zero-flicker SSR SACCO badges across all 3 portals |
| **8B** | `QuickTransactionHub.tsx`, `member/transactions/page.tsx`, `TransactionLedger.tsx`, `SimulateFailureButton.tsx`, `member/profile/page.tsx`, `member/profile/MemberProfileActions.tsx` *(NEW)*, `DividendDashboard.tsx` | 7 | FOSA/BOSA deposit toggle, clickable Stellar.Expert ledger pills, fixed debit signs, RSC `G...` profile card, `PAYOUT_STELLAR` fix, live chaos toast |
| **8C** | `ReportTransactionButton.tsx`, `member/requests/page.tsx`, `member/requests/[id]/page.tsx`, `member/loans/page.tsx`, `LoanEngine.tsx`, `member/utilities/page.tsx`, `UtilityEngine.tsx` | 7 | Member support/loans/utilities tenant lockdown, 0 raw `getServerSession`, 0 `(prisma as any)`, Stellar toast feedback, Phase 9 grep cleanup |
| **8D** | `(dashboard)/page.tsx`, `vendor-slas/page.tsx`, `vendor-slas/telemetry/page.tsx`, `ExportButton.tsx`, `analytics/page.tsx`, `(dashboard)/profile/page.tsx` | 6 | `STELLAR HORIZON` KPI card, SLA math fix, `"Blockchain Settlement Rail"` filter, tenant-scoped `WebhookLog` telemetry, `lg:grid-cols-3` analytics, Treasury `G...` profile |
| **8E** | `incidents/page.tsx`, `incidents/archive/page.tsx`, `ArchiveFilters.tsx`, `NewTicketModal.tsx`, `incidents/[id]/page.tsx`, `compliance/page.tsx`, `ExportPdfButton.tsx`, `members/[id]/page.tsx` | 8 | Fix bcrypt password RSC leak on `/incidents/[id]`, `HIGH` severity support, 4× compliance tenant leaks sealed + cookie-auth PDF export, Member 360 Stellar Refund modal |
| **8F** | `api/dev/reconcile-balance/route.ts` *(NEW)*, `BalanceReconcilerCard.tsx` *(NEW)*, `developer/page.tsx`, `developer/webhook-logs/page.tsx`, `developer/incidents/page.tsx`, `developer/incidents/[id]/page.tsx`, `developer/profile/page.tsx` | 7 | Developer portal tenant isolation, Horizon XDR trace inspector, rate-limit-safe live `On-Chain KES === DB FOSA` (`MATCHED ✓`) reconciler, 0 stale `safaricom` UI hits |
| **Total** | | **45** *(3 new, 42 modified)* | |

---

## 5. Execution Protocol (Awaiting Your Signal)

We will execute Phase 8 strictly one subphase at a time, stopping after each verification gate:

1. **Signal `"execute 8A"`** → Shared Stellar utilities, error-aware `fetcher.ts`, `ticket-routing.ts` labels, 3 portal layouts & 4 chrome components → Pass **Gate 8A**.
2. **Signal `"execute 8B"`** → `QuickTransactionHub`, `member/transactions`, `TransactionLedger`, `SimulateFailureButton`, `member/profile` (RSC) + `MemberProfileActions`, `DividendDashboard` → Pass **Gate 8B**.
3. **Signal `"execute 8C"`** → `ReportTransactionButton`, `member/requests`, `member/requests/[id]`, `member/loans`, `LoanEngine`, `member/utilities`, `UtilityEngine` → Pass **Gate 8C**.
4. **Signal `"execute 8D"`** → `(dashboard)/page`, `vendor-slas`, `vendor-slas/telemetry`, `ExportButton`, `analytics`, `(dashboard)/profile` → Pass **Gate 8D**.
5. **Signal `"execute 8E"`** → `incidents`, `incidents/archive`, `ArchiveFilters`, `NewTicketModal`, `incidents/[id]`, `compliance`, `ExportPdfButton`, `members/[id]` → Pass **Gate 8E**.
6. **Signal `"execute 8F"`** → `api/dev/reconcile-balance`, `BalanceReconcilerCard`, `developer/page`, `developer/webhook-logs`, `developer/incidents`, `developer/incidents/[id]`, `developer/profile` → Pass **Gate 8F** (ready for Phase 9!).

# SACCO Connect: Atomic Architecture & Migration Plan — Replacing Safaricom Daraja (M-Pesa) with Stellar Blockchain

> **Status:** Architectural Blueprint & Atomic Implementation Plan (Planning Phase — Zero Code Modified)  
> **Target Codebase:** `saccoconnect` (Next.js `16.3.8`, React `19.2.8`, Prisma `5.21.0`, `@stellar/stellar-sdk` `^17.5.0`)  
> **Supersedes / Refines:** `stellar.md`

---

## Table of Contents

1. [Executive Diagnostic: Why Daraja Failed & What Stellar Solves](#1-executive-diagnostic-why-daraja-failed--what-stellar-solves)
2. [Resolving the Three Open Architectural Decisions from `stellar.md`](#2-resolving-the-three-open-architectural-decisions-from-stellarmd)
3. [Deep Dive: On-Chain Asset Design (`KES` Issued Asset vs. Native `XLM`)](#3-deep-dive-on-chain-asset-design-kes-issued-asset-vs-native-xlm)
4. [Wallet Topology & The 1:1 Accounting Invariant](#4-wallet-topology--the-11-accounting-invariant)
5. [Custodial Cryptography & Key Security Specification](#5-custodial-cryptography--key-security-specification)
6. [Two-Phase Settlement Protocol (Avoiding Prisma `P2028` Locks & Lost Funds)](#6-two-phase-settlement-protocol-avoiding-prisma-p2028-locks--lost-funds)
7. [Complete Codebase Audit: Every M-Pesa Touchpoint & Bugs Discovered](#7-complete-codebase-audit-every-m-pesa-touchpoint--bugs-discovered)
8. [Atomic Implementation Phases (Step-by-Step Blueprint)](#8-atomic-implementation-phases-step-by-step-blueprint)
   - [Phase 1: Environment & Cryptographic Key Vault (`src/lib/crypto.ts`)](#phase-1-environment--cryptographic-key-vault)
   - [Phase 2: Additive Prisma Schema Evolution (`prisma/schema.prisma`)](#phase-2-additive-prisma-schema-evolution)
   - [Phase 3: Core Stellar Adapter (`src/lib/vendors/stellar.ts`)](#phase-3-core-stellar-adapter)
   - [Phase 4: Database & On-Chain Bootstrap Seeding (`prisma/seed.ts`)](#phase-4-database--on-chain-bootstrap-seeding)
   - [Phase 5: Custodial Member Onboarding (Signup & Lazy Provisioning)](#phase-5-custodial-member-onboarding)
   - [Phase 6: Rewiring All Financial & Utility API Routes](#phase-6-rewiring-all-financial--utility-api-routes)
   - [Phase 7: ITSM Telemetry, Ledger Failure Diagnostics & Chaos Simulation](#phase-7-itsm-telemetry-ledger-failure-diagnostics--chaos-simulation)
   - [Phase 8: Portal UI Updates Across Member, Admin & Developer Views](#phase-8-portal-ui-updates-across-member-admin--developer-views)
   - [Phase 9: Multi-SACCO Tenant Isolation Layer (Modular Extension)](#phase-9-multi-sacco-tenant-isolation-layer-modular-extension)
   - [Phase 10: Deprecating Legacy Daraja Endpoints & Verification Suite](#phase-10-deprecating-legacy-daraja-endpoints--verification-suite)
9. [Stellar Technical Constraints Reference Sheet](#9-stellar-technical-constraints-reference-sheet)
10. [End-to-End Verification & Defense Demo Script](#10-end-to-end-verification--defense-demo-script)

---

## 1. Executive Diagnostic: Why Daraja Failed & What Stellar Solves

### 1.1 What Is Happening in `src/` Right Now
An audit of the current codebase reveals four structural problems caused by Safaricom's Daraja Sandbox:

1. **The Prototype Bypass Hack (`src/app/api/transactions/[type]/route.ts`, lines 61 & 125–130):**  
   Because Daraja's sandbox frequently drops asynchronous STK Push and B2C webhooks—and requires a live `NGROK_URL` tunnel at all times—the deposit, repayment, and withdrawal routes currently fabricate fake receipt strings (`MOCK_...` and `B2C_...`) and force `status: "COMPLETED"` immediately, rendering `/api/mpesa/callback/route.ts` and `/api/webhooks/mpesa/b2c/route.ts` unreachable dead code due to the idempotency check (`if (transaction.status === "COMPLETED") return`).
2. **Hardcoded Sandbox Phone Lock-In (`src/app/api/transactions/[type]/route.ts`, line 33):**  
   Daraja Sandbox rejects STK pushes to real user phone numbers, forcing the route to hardcode `const darajaSandboxPhone = "254708374149"`.
3. **OAuth Flakiness Breaking SLA Telemetry (`src/lib/vendors/safaricom.ts`, lines 1–37):**  
   `safaricomHealthProbe()` hits `sandbox.safaricom.co.ke/oauth/v1/generate`. Whenever Safaricom's developer portal throttles or goes down—or when `.env` credentials expire—telemetry logs flood with `503`/`504` errors unrelated to your code.
4. **Silent Unverified Internal Ledger Mutations:**  
   P2P transfers (`/api/utilities/p2p`), bill payments (`/api/utilities/paybill`), share purchases (`/api/transactions/buy_shares`), loan disbursements (`/api/loans/guarantors/[id]`), and admin refunds (`/api/admin/members/[id]/refund`) only increment/decrement PostgreSQL `Float` columns with `mpesaReceiptNumber = null`. When a dispute is escalated to a Developer (`/developer/incidents/[id]`), there is no external cryptographic proof to verify whether money actually moved.

### 1.2 How Stellar Testnet Solves Every Pain Point
| Dimension | Legacy Safaricom Daraja Sandbox | New Stellar Horizon Testnet (`@stellar/stellar-sdk` v17.5) |
| :--- | :--- | :--- |
| **Settlement Model** | Asynchronous HTTP callback requiring `ngrok` | **Synchronous (~4–5s)** via `Horizon.Server.submitTransaction()` — zero `ngrok` required |
| **Transaction Proof** | Fake `MOCK_...` / `B2C_...` strings | **Real 64-char SHA-256 `stellarTxHash`** + Ledger Sequence Number inspectable live on [Stellar.Expert](https://stellar.expert/explorer/testnet) |
| **Account Provisioning** | Tied to one Safaricom test MSISDN (`254708374149`) | Unlimited real Ed25519 keypairs (`G...`) per SACCO, Member, and Biller |
| **SLA Health Probe** | Flaky OAuth endpoint requiring Basic Auth keys | Unauthenticated `GET /ledgers?order=desc&limit=1` measuring real latency + ledger close freshness |
| **Developer Diagnostics** | Simulated JSON errors | Real Horizon `result_codes` (`tx_failed`, `op_underfunded`) and base64 `result_xdr` envelopes |
| **Member UX** | Unchanged fintech UI | **100% Custodial ("Zero Crypto Friction")** — members still see `Ksh`, phone/email lookup, and one-click actions |

---

## 2. Resolving the Three Open Architectural Decisions from `stellar.md`

`stellar.md` posed three open design questions (Section 4, lines 20–33). Based on a full inspection of `prisma/schema.prisma`, `src/lib/auth.ts`, `src/proxy.ts`, and all 3 portals, here are the concrete architectural decisions locked in for this plan:

### Decision 1: URL & Auth Strategy — Keep Existing Portal URLs + Default/Selectable SACCO Tenant
- **Why NOT `/[saccoSlug]/member`:** Rewriting every route under `src/app/(dashboard)`, `src/app/(developer)`, and `src/app/(member)` into dynamic `[saccoSlug]` segments would break over 45 hardcoded `<Link href="...">`, `router.push(...)`, `window.location.href`, and `src/proxy.ts` matchers (`sacco-admin-token`, `sacco-dev-token`, `sacco-member-token`).
- **Locked Design:** Keep `/`, `/developer/*`, and `/member/*` completely intact. Add a `Sacco` table to PostgreSQL with a default seeded SACCO (`"Akiba Smart SACCO"`, slug `"akiba-smart-sacco"`) plus a second demo SACCO (`"Stima Yetu SACCO"`, slug `"stima-yetu-sacco"`). Store `saccoId` inside the user record and NextAuth JWT (`src/lib/auth.ts`). Add a clean **SACCO Organization dropdown** on `/signup` (and display the active SACCO badge in the portal headers). Because email addresses remain unique per user, `/login` automatically resolves the user's `role` AND `saccoId` with zero URL restructuring.

### Decision 2: Super-Admin / Tenant Provisioning — Lightweight Admin Tenant Switcher or Seeded Multi-SACCO
- Rather than building a 4th NextAuth cookie (`sacco-superadmin-token`) that complicates `src/proxy.ts` and `postCommentAction` session resolution, **seed 2 complete SACCOs with real Stellar Treasury Wallets in `prisma/seed.ts`** and optionally expose a single `/api/admin/saccos` provisioning endpoint so you can demonstrate creating a brand-new SACCO with a live Stellar Treasury Wallet on-chain during a presentation without adding auth complexity.

### Decision 3: Financial Module Scope — Keep ALL Existing Modules & Route Every Money Movement Through One Stellar Helper
- Do **not** strip out Loans, Shares, Dividends, or Utilities—they are already built and make the platform comprehensive.
- Because we design a single reusable function `executeStellarSettlement(...)` in `src/lib/vendors/stellar.ts`, wiring **all** financial routes (`deposit`, `withdraw`, `repay`, `transfer`, `buy_shares`, `p2p`, `paybill`, `airtime`, `loan disbursement`, `guarantor repayment`, and `admin refund`) takes only ~15 lines per route and guarantees 100% ledger consistency.

---

## 3. Deep Dive: On-Chain Asset Design (`KES` Issued Asset vs. Native `XLM`)

### 3.1 The Hidden `op_underfunded` Trap in `stellar.md`
`stellar.md` implicitly assumed moving native Testnet `XLM` directly for Kenyan Shilling amounts. **That will crash your app on standard SACCO transactions:**
- Stellar's Testnet Friendbot funds a new account with exactly **`10,000.0000000 XLM`**.
- In your codebase:
  - Legacy member wallets auto-seed with `15,000.0` Ksh (`src/app/(member)/member/page.tsx`, line 31).
  - Loans scale to **3× deposits** (`45,000+` Ksh in `src/app/api/loans/apply/route.ts`, line 42).
  - Simulated loan repayments are `12,500` Ksh (`src/app/api/debug/simulate-failure/route.ts`, line 34).
- If `1 Ksh = 1 XLM`, any deposit, loan disbursement, or repayment above `9,998` Ksh immediately fails on Horizon with `op_underfunded`!

### 3.2 The Fintech Solution: Custom Stellar Asset `KES` (1:1 Parity) + `XLM` for Gas Only
Stellar was purpose-built for fiat anchors issuing local currency tokens on-chain. We use a **2-asset model**:

```mermaid
flowchart LR
    Friendbot["Stellar Testnet Friendbot\n(Free 10,000 XLM)"] -- "Funds Gas & Base Reserves\n(100 stroops = 0.00001 XLM/tx)" --> Wallets["All Platform Wallets\n(Issuer, Treasury, Billers, Members)"]
    Issuer["System Anchor / Issuer Wallet\n(STELLAR_KES_ISSUER)"] -- "Mints & Redeems 1:1\nAsset('KES', issuerPub)" --> Liquidity["External Liquidity Pool\n& SACCO Treasuries"]
    Liquidity -- "Exact Ksh Amounts\ne.g. 12,500.0000000 KES" --> Member["Member Custodial Wallet"]
```

1. **Native `XLM` (Network Fuel & Reserve):**
   - Every wallet receives `XLM` (either `10,000 XLM` via Friendbot for system/treasury wallets, or `5.0 XLM` via `Operation.createAccount` from the System Sponsor wallet for newly registered members).
   - Stellar minimum balance formula: `(2 + numSubentries) × 0.5 XLM`. An account with 1 `KES` trustline requires only **`1.5 XLM`** locked reserve, leaving `3.5 XLM` = **`350,000` transactions** worth of gas fees (`0.00001 XLM` per operation)!
2. **Custom Issued Asset `KES` (`new Asset("KES", issuerPublicKey)`):**
   - A dedicated seeded `KES_ASSET_ISSUER` wallet issues `KES` on Stellar Testnet.
   - `1.0000000 KES` on Stellar = **`Ksh 1.00`** in PostgreSQL. No mental math, no scaling ratios, no `10,000` ceiling.
   - When you click **"Verify on Stellar.Expert"** during a demo, the public blockchain explorer literally displays **`12,500 KES`** transferred with Memo `LOAN-RPY-8F21A9`!

---

## 4. Wallet Topology & The 1:1 Accounting Invariant

Following `stellar.md`'s *"Entity Wallets + PostgreSQL Sub-Ledgers"* rule (never creating 5 separate wallets per member), the entire platform uses **4 wallet tiers**:

### 4.1 The Four Wallet Tiers

| Tier | Stored In | Quantity | Purpose |
| :--- | :--- | :--- | :--- |
| **1. System Anchor (`KES_ISSUER`)** | `SystemWallet` table | 1 global | Issues the `KES` Stellar asset; mints initial liquidity during seed/top-ups; sponsors new member `XLM` reserves |
| **2. External & Biller Wallets** | `SystemWallet` table | 3 global | `EXTERNAL_LIQUIDITY` (simulates external bank/mobile cash ramp), `BILLER_UTILITIES` (receives KPLC/Water Paybills), `BILLER_AIRTIME` (receives Airtime payments) |
| **3. SACCO Treasury Wallet** | `Sacco` table | 1 per SACCO | Holds pooled BOSA savings (`depositsBalance`), `shareCapitalBalance`, and loan lending pool for that SACCO |
| **4. Member Custodial Wallet** | `MemberWallet` table | 1 per Member | Holds the member's liquid spendable FOSA balance (`withdrawableBalance`) |

### 4.2 The Golden Accounting Invariant
To make developer dispute investigations mathematically verifiable, we enforce a strict invariant between Stellar and PostgreSQL:

$$\text{On-Chain Member Wallet Balance (KES)} \equiv \text{PostgreSQL } \texttt{MemberWallet.withdrawableBalance}$$

Every single route in `src/app/api/` obeys this mapping:

| # | User / Admin Action | Current API Route | Stellar `From` → `To` | Stellar Memo (`<= 28B`) | PostgreSQL State Update |
| :- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Deposit to FOSA** | `POST /api/transactions/deposit` *(target: FOSA)* | `EXTERNAL_LIQUIDITY` → `Member Wallet` | `DEP-FOSA-<tx8>` | `withdrawableBalance += amt` |
| **2** | **Deposit to BOSA Savings** | `POST /api/transactions/deposit` *(target: BOSA)* | `EXTERNAL_LIQUIDITY` → `SACCO Treasury` | `DEP-BOSA-<tx8>` | `depositsBalance += amt` |
| **3** | **Withdraw to External** | `POST /api/transactions/withdraw` | `Member Wallet` → `EXTERNAL_LIQUIDITY` | `WDR-EXT-<tx8>` | `withdrawableBalance -= amt` |
| **4** | **Transfer BOSA → FOSA** | `POST /api/transactions/transfer` | `SACCO Treasury` → `Member Wallet` | `BOSA-FOSA-<tx8>` | `depositsBalance -= amt`, `withdrawableBalance += amt` |
| **5** | **Buy Share Capital** | `POST /api/transactions/buy_shares` | `Member Wallet` → `SACCO Treasury` | `BUY-SHARES-<tx8>` | `withdrawableBalance -= amt`, `shareCapitalBalance += amt` |
| **6** | **Loan Disbursement** | `POST /api/loans/guarantors/[id]` *(on APPROVE)* | `SACCO Treasury` → `Borrower Wallet` | `LOAN-DISB-<loan8>` | Creates `LoanAccount` (`ACTIVE`), `withdrawableBalance += principal`, inserts `LOAN_DISBURSEMENT` tx |
| **7** | **Loan Repayment (External/FOSA)** | `POST /api/transactions/repay` | `Member Wallet` *(or `EXTERNAL_LIQUIDITY`)* → `SACCO Treasury` | `LOAN-RPY-<tx8>` | Decrements `withdrawableBalance` (if from FOSA), `LoanAccount.outstandingBalance -= amt` |
| **8** | **Guarantor Default Recovery** | `POST /api/loans/repay-guarantee/[id]` | `Guarantor Wallet` → `SACCO Treasury` | `GUAR-RPY-<loan8>` | Guarantor `withdrawableBalance -= amt`, `LoanAccount.outstandingBalance -= amt` |
| **9** | **P2P Member Transfer** | `POST /api/utilities/p2p` | `Sender Wallet` → `Recipient Wallet` | `P2P-<tx8>` | Sender `withdrawableBalance -= amt`, Recipient `withdrawableBalance += amt` |
| **10** | **Paybill (KPLC / Water)** | `POST /api/utilities/paybill` | `Member Wallet` → `BILLER_UTILITIES` | `BILL-<meter16>` | `withdrawableBalance -= amt`, stores token + `stellarTxHash` |
| **11** | **Buy Airtime** | `POST /api/utilities/airtime` | `Member Wallet` → `BILLER_AIRTIME` | `AIR-<phone12>` | `withdrawableBalance -= amt`, dispatches AT airtime + stores `stellarTxHash` |
| **12** | **Admin Dispute Refund** | `POST /api/admin/members/[id]/refund` | `SACCO Treasury` → `Member Wallet` | `REFUND-<origTx8>` | `withdrawableBalance += amt`, marks original tx `refunded: true`, stores refund `stellarTxHash` |

> [!IMPORTANT]
> Notice why this invariant is so powerful: whether a member deposits, moves BOSA → FOSA, buys shares, receives a loan, pays KPLC, sends P2P, or gets refunded by an Admin, **their on-chain `KES` balance on Stellar Horizon always equals `MemberWallet.withdrawableBalance` in PostgreSQL**. Developers on `/developer/incidents/[id]` can click one button to compare the live Horizon balance against PostgreSQL and immediately detect any ledger drift!

---

## 5. Custodial Cryptography & Key Security Specification

Your `prisma/seed.ts` (line 140) already declares `ENCRYPTION_STANDARD = "AES-256 GCM"` in `SystemTelemetry`. We implement this standard genuinely for custodial Stellar secret seeds (`S...`, 56-character StrKey Ed25519 seeds):

1. **Master Key in `.env`:**
   - Single environment variable: `STELLAR_MASTER_ENCRYPTION_KEY` (64-character hex string = 32 bytes / 256 bits).
   - Generate once locally via: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
2. **Envelope Format (`src/lib/crypto.ts`):**
   - Algorithm: `aes-256-gcm` via Node's built-in `node:crypto` (zero external dependencies).
   - Per-encryption fresh 12-byte random IV (`crypto.randomBytes(12)`).
   - 16-byte GCM authentication tag (`cipher.getAuthTag()`) preventing ciphertext tampering.
   - Stored string format in PostgreSQL: `v1:<iv_hex>:<authTag_hex>:<ciphertext_hex>`.
3. **Strict Zero-Leak Rules:**
   - Secret keys are decrypted **only inside server-side functions** (`src/lib/vendors/stellar.ts`), used immediately in `Keypair.fromSecret(plainSecret)` to sign a transaction envelope, and never persisted to variables outside function scope.
   - API routes (`/api/admin/members/[id]`, `/api/member/export`, NextAuth `jwt`/`session` callbacks) **must explicitly `select` or strip `stellarSecretKeyEncrypted`** so encrypted ciphertexts never even travel over HTTP to the browser.

---

## 6. Two-Phase Settlement Protocol (Avoiding Prisma `P2028` Locks & Lost Funds)

### 6.1 Why You Must NEVER Call Stellar Inside `prisma.$transaction(async (tx) => ...)`
- Prisma interactive transactions default to a **`5,000ms` timeout**.
- Stellar Horizon ledger close averages **`4,500ms – 6,000ms`**.
- Putting `await server.submitTransaction(tx)` inside `prisma.$transaction(...)` will hold row locks on PostgreSQL and randomly crash with `PrismaClientKnownRequestError P2028: Transaction already closed` *after* the money has already irreversibly settled on the Stellar blockchain!

### 6.2 Why Current Utility Routes Lose Member Funds on Error
In the current codebase, `src/app/api/utilities/airtime/route.ts` (lines 20–42 & 97–99) and `src/app/api/utilities/paybill/route.ts` (lines 20–42 & 88–90) deduct `withdrawableBalance` and insert a `PENDING` transaction, then call an external API. If that external call throws an exception, the `catch` block returns `400` **without refunding `withdrawableBalance` and without updating `status` from `PENDING` to `FAILED`**!

### 6.3 The Atomic 3-Step Settlement State Machine
Every financial route in Phase 6 will follow this exact three-step state machine:

```mermaid
sequenceDiagram
    participant UI as Next.js Client UI
    participant API as Next.js Route Handler
    participant DB as PostgreSQL (Prisma)
    participant Horizon as Stellar Horizon Testnet

    UI->>API: POST /api/... (amount, params)
    Note over API,DB: Step 1: Fast DB Reservation (<20ms ACID)
    API->>DB: prisma.$transaction: Verify balance, reserve (decrement) if outflow, create Transaction(status = PENDING)
    DB-->>API: pendingTx.id

    Note over API,Horizon: Step 2: On-Chain Settlement (~4-5s, NO DB Lock Held)
    API->>Horizon: Build Envelope + Memo(<=28B) + Sign + submitTransaction()

    alt On-Chain Inclusion Succeeds
        Horizon-->>API: { hash, ledger, successful: true }
        Note over API,DB: Step 3A: Finalize Ledger (<20ms ACID)
        API->>DB: prisma.$transaction: Mark COMPLETED, store stellarTxHash & stellarLedger, credit destination sub-ledger
        API-->>UI: 200 OK { success: true, stellarTxHash }
    else Horizon Rejects or Times Out
        Horizon-->>API: BadResponseError (result_codes, result_xdr) / Timeout
        Note over API,DB: Step 3B: Compensating Rollback + ITSM Log (<30ms ACID)
        API->>DB: prisma.$transaction: Refund reserved balance, mark FAILED with result_codes, insert WebhookLog (+ CRITICAL Ticket if 5xx/timeout)
        API-->>UI: 502 / 400 { error, txId, canReportDispute: true }
    end
```

---

## 7. Complete Codebase Audit: Every M-Pesa Touchpoint & Bugs Discovered

During the full audit of `src/` and `prisma/`, we identified **every file** requiring modification AND **4 pre-existing bugs** that this migration will cleanly fix:

### 7.1 Pre-Existing Bugs Uncovered in `src/`
1. **Uncompensated Balance Loss on Vendor Failure:** `src/app/api/utilities/airtime/route.ts` and `paybill/route.ts` deduct `withdrawableBalance` before the vendor call and never refund it if the vendor throws (fixed by the Step 3B Compensating Rollback above).
2. **BOSA vs. FOSA Deposit Mismatch:** `src/app/api/transactions/[type]/route.ts` (line 136) deposits all funds into `depositsBalance` (BOSA), even though `buy_shares/route.ts` (line 23) and `repay-guarantee/[id]/route.ts` (line 29) instruct users to *"deposit via M-Pesa to FOSA first"*. In Phase 6 & 8, we allow the Deposit modal to choose **FOSA (Spendable Wallet)** or **BOSA (Long-Term Savings)**, defaulting to FOSA when topping up liquidity.
3. **Missing Ledger Row on Loan Disbursement:** `src/app/api/loans/guarantors/[id]/route.ts` (lines 81–85) increments the borrower's `withdrawableBalance` when a guarantor approves a loan, **without creating a `Transaction` record**! Phase 6 adds an on-chain `SACCO Treasury -> Borrower` payment and writes a `LOAN_DISBURSEMENT` `Transaction` row.
4. **Unused `canRefund` Variable & Unprotected Admin Routes:**
   - `src/app/(dashboard)/members/[id]/page.tsx` computes `canRefund` on line 141, never rendering the Refund button in the table, even though `POST /api/admin/members/[id]/refund` is already implemented!
   - `src/proxy.ts` (lines 12–18 & 48–57) protects `/`, `/analytics`, `/compliance`, `/incidents`, `/vendor-slas`, and `/profile`, leaving `/members` and `/developers` out of `isAdminRoute` and `matcher`!

### 7.2 Full File Impact Matrix

| Category | File Path | Action |
| :--- | :--- | :--- |
| **Crypto & Stellar Core** | `src/lib/crypto.ts` | **CREATE** — AES-256-GCM encrypt/decrypt helpers for Stellar secret seeds |
| **Crypto & Stellar Core** | `src/lib/vendors/stellar.ts` | **CREATE** — `Horizon.Server` client, wallet creation, atomic multi-op onboarding, `executeStellarSettlement`, `stellarHealthProbe`, balance auditor |
| **Schema & Seed** | `prisma/schema.prisma` | **MODIFY** — Add `Sacco`, `SystemWallet`, Stellar fields on `MemberWallet` & `Transaction`, new `TransactionType` & `DividendPreference` enum values |
| **Schema & Seed** | `prisma/seed.ts` | **MODIFY** — Replace `"safaricom-mpesa"` vendor with `"stellar-horizon"`, bootstrap Issuer/Liquidity/Biller/SACCO Treasury wallets on Stellar Testnet |
| **Auth & Proxy** | `src/app/api/auth/signup/route.ts` | **MODIFY** — Assign `saccoId`, generate & activate Member Stellar wallet (`XLM` reserve + `KES` trustline + initial `KES` mint) |
| **Auth & Proxy** | `src/lib/auth.ts` & `src/types/next-auth.d.ts` | **MODIFY** — Include `saccoId` and `stellarPublicKey` in JWT/Session (never the secret key) |
| **Auth & Proxy** | `src/proxy.ts` | **MODIFY** — Add `/members/:path*` and `/developers/:path*` to Admin firewall |
| **Financial APIs** | `src/app/api/transactions/[type]/route.ts` | **MODIFY** — Remove Daraja STK Push & `MOCK_`/`B2C_` bypass hacks; settle `DEPOSIT`, `WITHDRAW`, `REPAY` on Stellar |
| **Financial APIs** | `src/app/api/transactions/transfer/route.ts` | **MODIFY** — Settle BOSA → FOSA (`SACCO Treasury` → `Member Wallet`) on Stellar |
| **Financial APIs** | `src/app/api/transactions/buy_shares/route.ts` | **MODIFY** — Settle FOSA → Shares (`Member Wallet` → `SACCO Treasury`) on Stellar |
| **Financial APIs** | `src/app/api/utilities/p2p/route.ts` | **MODIFY** — Settle `Sender Member Wallet` → `Recipient Member Wallet` on Stellar |
| **Financial APIs** | `src/app/api/utilities/paybill/route.ts` | **MODIFY** — Settle `Member Wallet` → `BILLER_UTILITIES` on Stellar + compensating rollback |
| **Financial APIs** | `src/app/api/utilities/airtime/route.ts` | **MODIFY** — Settle `Member Wallet` → `BILLER_AIRTIME` on Stellar + compensating rollback |
| **Loan & Dividend APIs** | `src/app/api/loans/guarantors/[id]/route.ts` | **MODIFY** — Settle loan disbursement (`SACCO Treasury` → `Borrower Wallet`) + create `LOAN_DISBURSEMENT` tx |
| **Loan & Dividend APIs** | `src/app/api/loans/repay-guarantee/[id]/route.ts` | **MODIFY** — Settle guarantor recovery (`Guarantor Wallet` → `SACCO Treasury`) |
| **Loan & Dividend APIs** | `src/app/api/dividends/preference/route.ts` | **MODIFY** — Accept `PAYOUT_STELLAR` (keep `PAYOUT_MPESA` backwards-compatible) |
| **Admin & ITSM APIs** | `src/app/api/admin/members/[id]/refund/route.ts` | **MODIFY** — Execute real `SACCO Treasury` → `Member Wallet` refund on Stellar + attach proof |
| **Admin & ITSM APIs** | `src/app/api/admin/members/[id]/route.ts` | **MODIFY** — Exclude `stellarSecretKeyEncrypted` from serialized `memberWallet` response |
| **Admin & ITSM APIs** | `src/app/api/cron/telemetry/route.ts` | **MODIFY** — Map `"stellar-horizon": stellarHealthProbe` in `probeStrategy` |
| **Admin & ITSM APIs** | `src/app/api/webhooks/stellar/route.ts` | **CREATE** — Stellar Horizon diagnostic webhook / ledger anomaly ingestion endpoint |
| **Admin & ITSM APIs** | `src/app/api/debug/simulate-failure/route.ts` | **MODIFY** — Trigger real Stellar Testnet `op_underfunded` / `tx_bad_auth` failures to capture authentic Horizon XDR logs |
| **UI Components & Pages** | `QuickTransactionHub.tsx`, `TransactionLedger.tsx`, `DividendDashboard.tsx`, `ReportTransactionButton.tsx`, `ticket-routing.ts`, `(member)/member/page.tsx`, `(member)/member/profile/page.tsx`, `(member)/member/requests/page.tsx`, `(dashboard)/page.tsx`, `(dashboard)/vendor-slas/page.tsx`, `(dashboard)/members/[id]/page.tsx`, `(dashboard)/incidents/[id]/page.tsx`, `(developer)/developer/incidents/[id]/page.tsx`, `(developer)/developer/webhook-logs/page.tsx` | **MODIFY** — Replace M-Pesa copy, link `stellarTxHash` to Stellar.Expert, expose Admin Refund button, add Developer On-Chain Balance Reconciler |
| **Legacy Daraja** | `src/lib/vendors/safaricom.ts`, `/api/mpesa/callback`, `/api/webhooks/mpesa/*`, `/api/webhooks/safaricom` | **DEPRECATE / REMOVE** in Phase 10 once all portals are verified |

---

## 8. Atomic Implementation Phases (Step-by-Step Blueprint)

Each phase below is self-contained, testable in isolation, and ordered so the project compiles (`npm run build`) at the end of every phase.

---

### Phase 1: Environment & Cryptographic Key Vault

#### Step 1.1: Environment Variables (`.env` / `.env.local`)
Remove the brittle Daraja variables (`SAFARICOM_DARAJA_CONSUMER_KEY`, `SAFARICOM_DARAJA_CONSUMER_SECRET`, `SAFARICOM_DARAJA_SHORTCODE`, `SAFARICOM_DARAJA_PASSKEY`, `NGROK_URL`) and add:

```env
# Stellar Network Configuration
STELLAR_NETWORK="TESTNET"
STELLAR_HORIZON_URL="https://horizon-testnet.stellar.org"
STELLAR_EXPLORER_BASE_URL="https://stellar.expert/explorer/testnet"
STELLAR_ASSET_CODE="KES"

# 32-byte (64 hex chars) master key for AES-256-GCM custodial wallet encryption
# Generate via: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
STELLAR_MASTER_ENCRYPTION_KEY="<64_char_hex_secret>"
```

#### Step 1.2: Create `src/lib/crypto.ts`
Build two pure server-only functions using `node:crypto`:
- `encryptSecretKey(plainSecretSeed: string): string`
  - Validates `plainSecretSeed` starts with `"S"` and length is `56`.
  - Reads `Buffer.from(process.env.STELLAR_MASTER_ENCRYPTION_KEY!, "hex")` (throws immediately if `byteLength !== 32`).
  - Generates `iv = crypto.randomBytes(12)`.
  - Encrypts with `crypto.createCipheriv("aes-256-gcm", masterKey, iv)`.
  - Returns `` `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted.toString("hex")}` ``.
- `decryptSecretKey(payload: string): string`
  - Splits `v1:<iv>:<tag>:<ciphertext>`, initializes `crypto.createDecipheriv("aes-256-gcm", masterKey, iv)`, calls `decipher.setAuthTag(tag)`, and returns the UTF-8 secret seed.

---

### Phase 2: Additive Prisma Schema Evolution

> [!WARNING]
> **Critical P2P Constraint Detail:** In `POST /api/utilities/p2p`, one Stellar on-chain payment creates **two** PostgreSQL `Transaction` rows (`P2P_TRANSFER_OUT` for the sender and `P2P_TRANSFER_IN` for the recipient). If `stellarTxHash` were marked `@unique` on `Transaction`, inserting the second row with the same `stellarTxHash` would crash with `P2002: Unique constraint failed`! Therefore, `stellarTxHash` MUST use `@@index([stellarTxHash])` + `@@unique([stellarTxHash, type, userId])` rather than a bare `@unique`.

#### Step 2.1: Add `Sacco` and `SystemWallet` Models to `prisma/schema.prisma`
```prisma
// Multi-Tenant SACCO Organization + Custodial Treasury Wallet
model Sacco {
  id                        String   @id @default(uuid())
  name                      String   // e.g., "Akiba Smart SACCO"
  slug                      String   @unique // e.g., "akiba-smart-sacco"
  stellarPublicKey          String   @unique // G... (56 chars)
  stellarSecretKeyEncrypted String   // v1:iv:tag:ciphertext
  isActive                  Boolean  @default(true)
  createdAt                 DateTime @default(now())
  updatedAt                 DateTime @updatedAt

  users                     User[]
  tickets                   Ticket[]
  transactions              Transaction[]
}

// Platform-Level Anchor, External Liquidity & Utility Biller Wallets
model SystemWallet {
  id                        String   @id @default(uuid())
  slug                      String   @unique // "KES_ISSUER" | "EXTERNAL_LIQUIDITY" | "BILLER_UTILITIES" | "BILLER_AIRTIME"
  label                     String
  stellarPublicKey          String   @unique
  stellarSecretKeyEncrypted String
  createdAt                 DateTime @default(now())
  updatedAt                 DateTime @updatedAt
}
```

#### Step 2.2: Extend `User`, `MemberWallet`, `Ticket`, and `Transaction`
1. **`User` model:** Add `saccoId String?` and `sacco Sacco? @relation(fields: [saccoId], references: [id])`.
2. **`MemberWallet` model:** Add:
   ```prisma
   stellarPublicKey          String?  @unique
   stellarSecretKeyEncrypted String?
   stellarAccountActive      Boolean  @default(false)
   ```
3. **`Ticket` model:** Add `saccoId String?` and `sacco Sacco? @relation(fields: [saccoId], references: [id])`.
4. **`Transaction` model:** Keep `mpesaReceiptNumber String? @unique` nullable for backwards compatibility and add:
   ```prisma
   saccoId         String?
   stellarTxHash   String?   // 64-char hex transaction hash on Stellar
   stellarLedger   Int?      // Ledger sequence number where tx settled
   stellarMemo     String?   // <= 28-byte ASCII memo written on-chain
   fromPublicKey   String?   // Sender G... address
   toPublicKey     String?   // Destination G... address
   assetCode       String    @default("KES")
   feeStroops      Int?      // Network fee paid in stroops (e.g., 100)

   sacco           Sacco?    @relation(fields: [saccoId], references: [id])

   @@index([stellarTxHash])
   @@unique([stellarTxHash, type, userId])
   ```
5. **Enums:**
   - Extend `TransactionType` with `LOAN_DISBURSEMENT`, `SHARE_PURCHASE`, `REFUND`.
   - Extend `DividendPreference` with `PAYOUT_STELLAR` (retain `PAYOUT_MPESA` so existing rows remain valid).

#### Step 2.3: Run Migration & Regenerate Prisma Client
Run `npx prisma migrate dev --name add_stellar_settlement_and_saccos` followed by `npx prisma generate`. (Note: Once `prisma generate` runs, all the `(prisma as any)` casts across `src/app/api/*` will also gain full TypeScript autocomplete.)

---

### Phase 3: Core Stellar Adapter (`src/lib/vendors/stellar.ts`)

> [!IMPORTANT]
> **SDK v17 Import Alert:** Your `package.json` uses `@stellar/stellar-sdk` `^17.5.0`. In v12–v17, `Server` is **not** a top-level export—it lives under the `Horizon` namespace:
> ```ts
> import {
>   Horizon,
>   Keypair,
>   TransactionBuilder,
>   Operation,
>   Asset,
>   Memo,
>   BASE_FEE,
>   Networks,
> } from "@stellar/stellar-sdk";
>
> const server = new Horizon.Server(
>   process.env.STELLAR_HORIZON_URL || "https://horizon-testnet.stellar.org"
> );
> ```

#### Step 3.1: Atomic Helper Functions Inside `src/lib/vendors/stellar.ts`
Design `src/lib/vendors/stellar.ts` with these 7 focused building blocks:

1. **`getHorizonServer()` & `getNetworkPassphrase()`**
   - Returns singleton `Horizon.Server` and `Networks.TESTNET` (or `Networks.PUBLIC` if `STELLAR_NETWORK === "PUBLIC"`).
2. **`getKesAsset(): Promise<Asset>`**
   - Fetches the `KES_ISSUER` row from `SystemWallet` (cached in module memory after first read) and returns `new Asset("KES", issuer.stellarPublicKey)`.
3. **`formatStellarAmount(amount: number): string`**
   - Enforces positive finite numbers and formats to `Number(amount).toFixed(7)` (Stellar's strict 7-decimal stroop limit).
4. **`buildStellarMemo(prefix: string, reference: string): string`**
   - Strips hyphens/non-ASCII characters, combines `${prefix}-${reference}`, and slices to **at most 28 UTF-8 bytes** (`Buffer.byteLength(str, "utf8") <= 28`) so `Memo.text(...)` never throws a byte-length overflow error.
5. **`withWalletSequenceLock<T>(publicKey: string, task: () => Promise<T>): Promise<T>`**
   - In-memory per-`publicKey` Promise queue mutex. Because `SACCO Treasury` and `EXTERNAL_LIQUIDITY` sign concurrent member deposits/transfers, serializing sequence-number fetches per source wallet eliminates `tx_bad_seq` collisions completely!
6. **`provisionCustodialMemberWallet(initialKesBalance: number = 5000): Promise<{ publicKey: string; secretKeyEncrypted: string; txHash: string }>`**
   - **Single-Ledger Multi-Operation Provisioning Trick (5 seconds total instead of 15+ seconds!):**
     Instead of calling Friendbot (which rate-limits after ~30 requests/hour per IP) and then submitting 2 separate transactions, bundle all 3 operations into **ONE atomic Stellar transaction** funded by `KES_ISSUER` (which received 10,000 XLM from Friendbot at seed time):
     - **Op 1 (`source: issuerPub`):** `Operation.createAccount({ destination: memberKeypair.publicKey(), startingBalance: "3.0000000" })` — activates the member's Stellar account with `3.0 XLM` (covers `1.5 XLM` reserve + `150,000` future tx fees!).
     - **Op 2 (`source: memberPub`):** `Operation.changeTrust({ asset: kesAsset, source: memberKeypair.publicKey() })` — opens the member's `KES` trustline.
     - **Op 3 (`source: issuerPub`):** If `initialKesBalance > 0`, `Operation.payment({ destination: memberKeypair.publicKey(), asset: kesAsset, amount: formatStellarAmount(initialKesBalance), source: issuerPub })` — mints the member's starting `KES` balance to match `MemberWallet.withdrawableBalance`!
     - Sign the envelope with **both** `issuerKeypair` and `memberKeypair` (`tx.sign(issuerKeypair, memberKeypair)`) and call `server.submitTransaction(tx)` once!
7. **`executeStellarSettlement(params)`**
   - Input: `{ fromSecretEncrypted, fromPublicKey, toPublicKey, amount, memoText, simulateUnderfunded?: boolean }`
   - Acquires `withWalletSequenceLock(fromPublicKey, ...)`.
   - Loads `sourceAccount = await server.loadAccount(fromPublicKey)`.
   - Builds `TransactionBuilder` with `fee: BASE_FEE` (`"100"` stroops), `networkPassphrase`, `Operation.payment({ destination: toPublicKey, asset: kesAsset, amount: formatStellarAmount(amount) })`, `.addMemo(Memo.text(memoText))`, and `.setTimeout(30)`.
   - Decrypts `fromSecretEncrypted` via `decryptSecretKey`, signs, and submits via `server.submitTransaction(tx)`.
   - Returns `{ txHash: res.hash, ledger: res.ledger, feeStroops: 100, memo: memoText }`.
   - **Structured Error Extraction:** If Horizon throws `BadResponseError` (`err.response?.data?.extras`), extracts:
     - `txResultCode = extras.result_codes?.transaction` (e.g., `"tx_failed"`, `"tx_bad_seq"`, `"tx_too_late"`)
     - `opResultCodes = extras.result_codes?.operations` (e.g., `["op_underfunded"]`, `["op_no_trust"]`)
     - `resultXdr = extras.result_xdr`
     Throws a typed `StellarSettlementError` carrying these fields so Step 3B can log authentic blockchain diagnostics into `WebhookLog` and `Transaction.metadata`!
8. **`stellarHealthProbe(): Promise<{ statusCode: number; latencyMs: number; latestLedger?: number }>`**
   - Measures `performance.now()` around `fetch("${horizonUrl}/ledgers?order=desc&limit=1", { signal: AbortSignal.timeout(5000), cache: "no-store" })`.
   - Checks both HTTP `200` AND ledger freshness (`closed_at` within the last 30 seconds). Returns `{ statusCode: 200, latencyMs }` (or `503`/`504` if degraded).
9. **`getOnChainKesBalance(publicKey: string): Promise<{ kesBalance: number; xlmBalance: number }>`**
   - Calls `server.loadAccount(publicKey)` and parses `account.balances` for `asset_code === "KES"` and `asset_type === "native"`. Used by the Developer & Admin portals to prove 1:1 DB-to-Chain reconciliation!

---

### Phase 4: Database & On-Chain Bootstrap Seeding (`prisma/seed.ts`)

Update `prisma/seed.ts` so `npx prisma db seed` builds a live, funded Testnet environment automatically:

1. **Idempotent Stellar Bootstrap:**
   - Generate keypairs for:
     - `KES_ISSUER` (System Anchor)
     - `EXTERNAL_LIQUIDITY` (External Top-Up / Cash-Out Ramp)
     - `BILLER_UTILITIES` (KPLC / Nairobi Water Merchant)
     - `BILLER_AIRTIME` (Telecom Airtime Aggregator)
     - `Akiba Smart SACCO` Treasury Wallet
     - `Stima Yetu SACCO` Treasury Wallet (2nd tenant for multi-SACCO demos)
   - Fund `KES_ISSUER` via `await server.friendbot(issuerPub).call()` (`10,000 XLM`).
   - In **one atomic multi-op Stellar transaction** funded by `KES_ISSUER`, `createAccount` (`10 XLM` each) + `changeTrust(KES)` for `EXTERNAL_LIQUIDITY`, `BILLER_UTILITIES`, `BILLER_AIRTIME`, and both SACCO Treasuries, and mint:
     - `10,000,000 KES` to `EXTERNAL_LIQUIDITY`
     - `2,000,000 KES` to each SACCO Treasury Wallet (loan & liquidity pool)
2. **Replace Safaricom Vendor with Stellar Horizon:**
   - Replace `slug: "safaricom-mpesa"` (`"Safaricom M-Pesa B2C"`) with:
     ```ts
     {
       name: "Stellar Horizon Network",
       slug: "stellar-horizon",
       category: "Blockchain Settlement Rail",
       status: VendorStatus.OPERATIONAL,
       slaContract: { create: { uptimeTarget: 99.99, maxLatencyMs: 2500 } }
     }
     ```
   - Keep `"fintech-cbs"` (`Core Banking System`) and `"ussd-gateway"` (`Africa's Talking / Telecom Aggregator`).
3. **Seed Demo Member(s) with Live Stellar Wallets:**
   - Seed a ready-to-login demo member (e.g., `john@saccoconnect.co.ke`) assigned to `Akiba Smart SACCO`, provisioned on Stellar via `provisionCustodialMemberWallet(5000)` so their `MemberWallet.withdrawableBalance` (`5,000 Ksh`) matches their real Testnet wallet (`5,000.0000000 KES`) immediately after seeding!

---

### Phase 5: Custodial Member Onboarding (Signup & Lazy Provisioning)

1. **`src/app/api/auth/signup/route.ts`:**
   - Accept optional `saccoSlug` from request body (defaults to `"akiba-smart-sacco"` if omitted).
   - Validate user uniqueness & hash password.
   - Call `provisionCustodialMemberWallet(5000)` (matches Prisma's `@default(5000.0)` on `MemberWallet.withdrawableBalance`!).
   - Create `User` + nested `MemberWallet` storing `stellarPublicKey`, `stellarSecretKeyEncrypted`, and `stellarAccountActive: true`, plus an initial `DEPOSIT` / genesis `Transaction` storing the activation `stellarTxHash`!
2. **Lazy Backfill Guard (`ensureMemberStellarWallet(userId)` in `src/lib/vendors/stellar.ts`):**
   - Remember `src/app/(member)/member/page.tsx` (lines 27–35) auto-creates a `MemberWallet` if a legacy user logs in without one!
   - Create `ensureMemberStellarWallet(userId)` which checks if `wallet.stellarPublicKey` is null; if null, it calls `provisionCustodialMemberWallet(wallet.withdrawableBalance)` and updates `MemberWallet`. Call this helper on `/member` load and inside `executeMemberSettlement`, guaranteeing **zero legacy users ever crash with "Missing Stellar wallet"**!

---

### Phase 6: Rewiring All Financial & Utility API Routes

All 9 money-movement endpoints now use the **3-Step Two-Phase Settlement Protocol** from Section 6.3:

#### Step 6.1: `POST /api/transactions/[type]` (`src/app/api/transactions/[type]/route.ts`)
- **Delete** `import { triggerStkPush } from "@/lib/vendors/safaricom"`, `const darajaSandboxPhone = "254708374149"`, and the `MOCK_`/`B2C_` bypass block.
- Accept `{ amount, destinationBucket?: "FOSA" | "BOSA" }` (default `"FOSA"` for deposits so members can immediately spend/buy shares, or `"BOSA"` to boost 3× loan multiplier).
- **`DEPOSIT`:**
  - Step 1: Create `PENDING` `Transaction`.
  - Step 2: Settle `EXTERNAL_LIQUIDITY` → `Member Wallet` (if `FOSA`, memo `DEP-FOSA-<id8>`) OR `EXTERNAL_LIQUIDITY` → `SACCO Treasury` (if `BOSA`, memo `DEP-BOSA-<id8>`).
  - Step 3: Mark `COMPLETED`, store `stellarTxHash`/`stellarLedger`/`stellarMemo`, increment `withdrawableBalance` (if `FOSA`) or `depositsBalance` (if `BOSA`), send Africa's Talking SMS with truncated Stellar Tx Hash!
- **`WITHDRAW`:**
  - Step 1: Reserve (decrement) `withdrawableBalance` + create `PENDING` `WITHDRAWAL` `Transaction`.
  - Step 2: Settle `Member Wallet` → `EXTERNAL_LIQUIDITY` (memo `WDR-EXT-<id8>`).
  - Step 3: On success, mark `COMPLETED` + store `stellarTxHash`; on failure, refund `withdrawableBalance` + mark `FAILED` + log `WebhookLog`.
- **`REPAY` (`LOAN_REPAYMENT`):**
  - Check active/defaulted `LoanAccount` first (fail fast with `400` if user has no active loan!).
  - Deduct from `withdrawableBalance` (or allow external direct repayment via `source: "FOSA" | "EXTERNAL"`), settle `Member Wallet` (or `EXTERNAL_LIQUIDITY`) → `SACCO Treasury` (memo `LOAN-RPY-<id8>`), decrement `LoanAccount.outstandingBalance`, mark `CLEARED` if `0`.

#### Step 6.2: `POST /api/transactions/transfer` (BOSA → FOSA)
- Step 1: Reserve `depositsBalance -= amount`, create `PENDING` `INTERNAL_TRANSFER`.
- Step 2: Settle `SACCO Treasury` → `Member Wallet` (memo `BOSA-FOSA-<id8>`).
- Step 3: On success, increment `withdrawableBalance += amount` and save `stellarTxHash` (preserving the 1:1 `withdrawableBalance == Member Stellar KES` invariant!); on failure, restore `depositsBalance += amount`.

#### Step 6.3: `POST /api/transactions/buy_shares` (FOSA → Share Capital)
- Step 1: Reserve `withdrawableBalance -= amount`, create `PENDING` `SHARE_PURCHASE`.
- Step 2: Settle `Member Wallet` → `SACCO Treasury` (memo `SHARES-<id8>`).
- Step 3: On success, increment `shareCapitalBalance += amount` and save `stellarTxHash`; on failure, restore `withdrawableBalance += amount`.

#### Step 6.4: `POST /api/utilities/p2p` & `POST /api/utilities/lookup`
- In `/api/utilities/lookup`: Enforce same-SACCO lookup (`where: { email: identifier, saccoId: sender.saccoId }`)—or optionally allow cross-SACCO P2P since Stellar settles cross-SACCO member-to-member natively!
- In `/api/utilities/p2p`:
  - Step 1: Reserve sender `withdrawableBalance -= amount`, create `PENDING` `P2P_TRANSFER_OUT`.
  - Step 2: Ensure both sender and recipient have Stellar wallets; settle `Sender Member Wallet` → `Recipient Member Wallet` (memo `P2P-<id8>`).
  - Step 3: On success, update sender tx to `COMPLETED` with `stellarTxHash`, increment recipient `withdrawableBalance += amount`, and create recipient `P2P_TRANSFER_IN` row with the **same `stellarTxHash`** (safe because of `@@unique([stellarTxHash, type, userId])`!). On failure, refund sender `withdrawableBalance`.

#### Step 6.5: `POST /api/utilities/paybill` & `POST /api/utilities/airtime`
- **Paybill:** Reserve `withdrawableBalance` → Settle `Member Wallet` → `BILLER_UTILITIES` (memo `BILL-${accountIdentifier}`) → Generate KPLC token (if `KPLC_PREPAID`) → Save `COMPLETED` + `stellarTxHash` (with Step 3B rollback if Stellar fails!).
- **Airtime:** Reserve `withdrawableBalance` → Settle `Member Wallet` → `BILLER_AIRTIME` (memo `AIR-${phoneNumber}`) → Dispatch Africa's Talking airtime (wrap AT sandbox fetch with graceful fallback if AT key is unconfigured in dev so Stellar settlement still completes cleanly, or fail & execute compensating Stellar reversal if strict mode is desired).

#### Step 6.6: Loan Disbursement & Guarantor Recovery
- **`POST /api/loans/guarantors/[id]` (on `APPROVE`):**
  - Settle `SACCO Treasury` → `Borrower Member Wallet` for `principal` (`Memo: LOAN-DISB-<appId8>`).
  - Inside final DB transaction: mark `LoanApplication` `APPROVED`, create `LoanAccount` (`ACTIVE`), increment borrower `withdrawableBalance += principal`, AND insert the missing `LOAN_DISBURSEMENT` `Transaction` row with `stellarTxHash`!
- **`POST /api/loans/repay-guarantee/[id]`:**
  - Reserve guarantor `withdrawableBalance -= amount` → Settle `Guarantor Wallet` → `SACCO Treasury` (`Memo: GUAR-RPY-<loanId8>`) → Reduce defaulted `LoanAccount.outstandingBalance` + store `stellarTxHash`.

#### Step 6.7: Admin Dispute Refund (`POST /api/admin/members/[id]/refund`)
- Verify original transaction belongs to member and isn't already refunded.
- Settle `SACCO Treasury` → `Member Wallet` for `originalTx.amount` (`Memo: REFUND-<origId8>`).
- Atomically create `REFUND` `Transaction` storing `stellarTxHash`, increment member's `withdrawableBalance`, mark original transaction `metadata.refunded = true`, and if a `ticketId` was supplied (or a `Ticket` references `originalTx.id` in `metadata.escalatedTransactionIds`), append a public `TicketActivity` (`SYSTEM_ALERT`) containing:
  `"Refund of Ksh X settled on Stellar Testnet. Tx Hash: <hash>"`!

---

### Phase 7: ITSM Telemetry, Ledger Failure Diagnostics & Chaos Simulation

Remember: **SACCO Connect is an ITSM & SLA Compliance system.** Replacing M-Pesa must strengthen—not weaken—your telemetry, webhook logs, and automated ticketing!

1. **Telemetry Cron (`src/app/api/cron/telemetry/route.ts`):**
   - Replace `"safaricom-mpesa": safaricomHealthProbe` with `"stellar-horizon": stellarHealthProbe`.
   - Every ping records real round-trip latency (typically `180ms–450ms`) to `https://horizon-testnet.stellar.org` in `TelemetryLog`. If Horizon exceeds `maxLatencyMs` (`2500ms`) or returns `5xx`, the cron automatically marks `"stellar-horizon"` `DEGRADED` and opens a `CRITICAL` SLA ticket—zero changes needed to `TelemetryCharts.tsx`!
2. **Horizon Diagnostic & Webhook Ingestion (`src/app/api/webhooks/stellar/route.ts`):**
   - Replaces `/api/webhooks/safaricom/route.ts`.
   - Accepts diagnostic events (either posted internally by `executeStellarSettlement` on Horizon errors or triggered via external Horizon stream/webhook monitors), logs raw Stellar `result_xdr`, `result_codes`, and `envelope_xdr` into `WebhookLog` linked to vendor `"stellar-horizon"`, and auto-creates a 1-hour SLA `CRITICAL` `Ticket` on network-level failures (`tx_too_late`, `504` Horizon timeout, `tx_insufficient_fee`).
3. **Real On-Chain Failure Simulation (`src/app/api/debug/simulate-failure/route.ts`):**
   - Upgrade `SimulateFailureButton` so instead of inserting fake static rows (`"M-Pesa timeout — ResultCode 2001"`), it **actually submits a deliberately over-limit payment (`99,999,999 KES`) from the member's Stellar wallet to Horizon**!
   - Horizon genuinely rejects it on-chain with HTTP `400` (`transaction: "tx_failed"`, `operations: ["op_underfunded"]`) and returns a real `result_xdr` binary trace!
   - The route saves that failed `Transaction` with the real Horizon `result_xdr` and `result_codes` in `metadata` AND writes a `WebhookLog` entry—giving the Member something real to report via `ReportTransactionButton`, and giving the Developer real Stellar XDR evidence to inspect on `/developer/incidents/[id]`!

---

### Phase 8: Portal UI Updates Across Member, Admin & Developer Views

#### 8.1 Shared Explorer Link Utility (`src/lib/utils.ts`)
Add two tiny formatting helpers:
- `shortenHash(hash: string): string` → `"8f3a19...d4c201"`
- `getStellarTxUrl(hash: string): string` → `https://stellar.expert/explorer/testnet/tx/${hash}`
- `getStellarAccountUrl(pubKey: string): string` → `https://stellar.expert/explorer/testnet/account/${pubKey}`

#### 8.2 Member Portal (`src/app/(member)/*` & `src/components/*`)
- **`QuickTransactionHub.tsx`:**
  - Change `"Deposit via M-Pesa / Instant STK Push"` → **`"Instant Deposit"` / `"FOSA & BOSA Settlement"`** (add a clean toggle inside the Deposit modal: `Credit To: [FOSA Spendable] | [BOSA Savings]`).
  - Change `"M-Pesa Withdrawal"` → **`"Instant Withdrawal"` / `"Cash Out from FOSA"`**.
  - Change `"Confirm & Trigger M-Pesa"` → **`"Confirm & Settle Instantly"`** (with loading text `"Settling on Stellar Ledger (~5s)..."`).
  - In the success toast, display the shortened `stellarTxHash`!
- **`TransactionLedger.tsx`:**
  - Update column header `"Context / Receipt No."` → **`"On-Chain Proof / Context"`**.
  - If `tx.stellarTxHash` exists, render a clickable emerald/cyan monospace pill (`⛓ 8f3a...9c12 ↗`) opening `getStellarTxUrl(tx.stellarTxHash)` in a new tab! Keep `tx.mpesaReceiptNumber` as a fallback for any legacy rows.
- **`src/app/(member)/member/profile/page.tsx`:**
  - Add a read-only **"Stellar Settlement Account ID"** field displaying `G...` with a one-click Copy button and `"Inspect on Stellar.Expert ↗"` link (never exposing the secret key).
- **`DividendDashboard.tsx` & `/api/dividends/preference/route.ts`:**
  - Update Option B from `"M-Pesa Wallet"` (`PAYOUT_MPESA`) to **`"Instant Wallet Payout"`** (`PAYOUT_STELLAR`, treating existing `PAYOUT_MPESA` values identically in UI selection checks).
- **`ReportTransactionButton.tsx`, `src/lib/ticket-routing.ts`, & `(member)/member/requests/page.tsx`:**
  - Add category `"STELLAR_SETTLEMENT_FAILURE"` (`"Settlement / Financial Failure"`, mapped to `"CRITICAL"` 1-hour SLA in `ticket-routing.ts`, keeping `"MPESA_FAILURE"` mapped too for legacy tickets).

#### 8.3 Admin Portal (`src/app/(dashboard)/*`)
- **`src/app/(dashboard)/page.tsx`:**
  - Lines 56–61 & 113–138: Query `processedVendors.find(v => v.slug === "stellar-horizon")` (falling back to `"safaricom-mpesa"` if old seed) and label Card 1 **`STELLAR HORIZON`**.
- **`src/app/(dashboard)/vendor-slas/page.tsx`:**
  - Line 88: Update category filter pill from `"Mobile Money Gateway"` to **`"Blockchain Settlement Rail"`**.
- **`src/app/(dashboard)/members/[id]/page.tsx` (`Member360Page`):**
  - Display the member's `stellarPublicKey` badge in the top profile card.
  - Render `tx.stellarTxHash` as a clickable Stellar.Expert link in the `Ref/Receipt` column.
  - **Wire up the already-computed `canRefund` boolean (line 141)** to an `"Issue Refund"` button that calls `POST /api/admin/members/[id]/refund` and refreshes the ledger via SWR `mutate()`!
- **`src/proxy.ts`:**
  - Add `path.startsWith("/members") || path.startsWith("/developers")` to `isAdminRoute` and add `"/members/:path*"`, `"/developers/:path*"` to `config.matcher`.

#### 8.4 Developer Portal (`src/app/(developer)/*`)
- **`src/app/(developer)/developer/incidents/[id]/page.tsx` (and Admin `incidents/[id]/page.tsx`):**
  - In **Escalated Transaction Evidence**, display:
    - `stellarTxHash` (linked to Stellar.Expert + direct Horizon JSON `https://horizon-testnet.stellar.org/transactions/${tx.stellarTxHash}`),
    - `stellarMemo` & `stellarLedger`,
    - Extracted Horizon `result_codes` (`op_underfunded`, etc.) and `result_xdr` from `tx.metadata`.
  - Add a **"Reconcile Member Wallet (DB vs. Stellar Horizon)"** card when `ticket.memberId` is present: fetches `getOnChainKesBalance(memberWallet.stellarPublicKey)` on the server and displays **PostgreSQL FOSA Balance vs. Live On-Chain `KES` Balance** side-by-side (`MATCHED ✓` or `DRIFT DETECTED ⚠`)!
- **`src/app/(developer)/developer/webhook-logs/page.tsx`:**
  - Update subtitle copy to reflect both Stellar Horizon diagnostic events and CBS/Africa's Talking webhooks.

---

### Phase 9: Multi-SACCO Tenant Isolation Layer (Modular Extension)

Because Phase 2 already adds `Sacco` and `saccoId` to `User`, `Ticket`, and `Transaction`, enabling full multi-SACCO SaaS isolation is a clean, surgical pass:

1. **Signup Tenant Selector (`src/app/(auth)/signup/page.tsx`):**
   - Fetch active SACCOs from a public `GET /api/public/saccos` endpoint (`select: { id, name, slug }`) and render a **"Select Your SACCO"** dropdown (`Akiba Smart SACCO`, `Stima Yetu SACCO`).
2. **Session Propagation (`src/lib/auth.ts`):**
   - Include `saccoId` and `saccoName` in `authorize()`, `jwt()`, and `session()` callbacks across `adminAuthOptions`, `devAuthOptions`, and `memberAuthOptions`.
3. **Tenant-Scoped Queries:**
   - Scope Admin member lists (`/api/admin/members`), developer rosters (`/api/admin/developers`), incident boards (`/incidents`, `/developer/incidents`), and P2P member lookups (`/api/utilities/lookup`) with `where: { saccoId: session.user.saccoId }`.
   - Every SACCO's deposits, share purchases, loan disbursements, loan repayments, and refunds automatically use **that SACCO's own `Sacco.stellarPublicKey` / `stellarSecretKeyEncrypted` Treasury Wallet**!

---

### Phase 10: Deprecating Legacy Daraja Endpoints & Verification Suite

Once Phases 1–8 (and optionally Phase 9) are verified:
1. Delete deprecated Daraja files:
   - `src/lib/vendors/safaricom.ts`
   - `src/app/api/mpesa/callback/route.ts`
   - `src/app/api/webhooks/mpesa/route.ts`
   - `src/app/api/webhooks/mpesa/b2c/route.ts`
   - `src/app/api/webhooks/safaricom/route.ts`
2. Run a codebase grep check (`grep -rn -i "safaricom\|daraja" src/`) to confirm zero stale imports remain.
3. Run `npm run build` to verify TypeScript & Next.js 16 production compilation across all route handlers and pages.

---

## 9. Stellar Technical Constraints Reference Sheet

Keep this checklist next to you while implementing Phases 3–6 to avoid common Stellar SDK pitfalls:

| Constraint | Rule in `@stellar/stellar-sdk` v17 | How Our Plan Handles It |
| :--- | :--- | :--- |
| **`Server` Import Path** | `new StellarSdk.Server()` was removed in v12+; must use `new Horizon.Server(url)` | Imported explicitly from `Horizon` in `@stellar/stellar-sdk` |
| **Memo Byte Limit** | `Memo.text(val)` throws if `Buffer.byteLength(val, "utf8") > 28` | `buildStellarMemo()` strips hyphens and slices to `<= 28` ASCII bytes |
| **Amount Formatting** | Must be a `string` with `<= 7` decimal places (`"5000.0000000"`); JS floats with floating-point noise throw | `formatStellarAmount(n)` calls `Number(n).toFixed(7)` |
| **Account Minimum Reserve** | `1.0 XLM` base + `0.5 XLM` per trustline (`1.5 XLM` for `KES` trustline) | New members receive `3.0 XLM` via `Operation.createAccount`, leaving `1.5 XLM` (`150,000` fees) free |
| **Friendbot Rate Limit** | Friendbot throttles IP bursts above ~30–50 calls/hr | Only `KES_ISSUER` calls Friendbot once; all other wallets are funded via `Operation.createAccount` from `KES_ISSUER` |
| **Sequence Collisions** | Concurrent tx builds from the same wallet cause `tx_bad_seq` | `withWalletSequenceLock(publicKey, fn)` serializes sequence fetches per source wallet |
| **Transaction Timeout** | `.setTimeout(0)` (infinite) is discouraged because stale signed txs stay valid forever | Always `.setTimeout(30)` (30 seconds) |
| **Prisma Lock Timeout** | Interactive `prisma.$transaction` aborts at `5,000ms` (`P2028`) | Never call `server.submitTransaction()` inside `prisma.$transaction`; use the 3-Step Reservation + Compensation pattern |

---

## 10. End-to-End Verification & Defense Demo Script

When implemented, you will be able to run this uninterrupted live demonstration with **zero `ngrok`**, **zero Safaricom downtime**, and **100% public cryptographic verification**:

1. **Zero-Friction Custodial Signup:** Sign up a new member on `/signup` → Open `/member/profile` to show their auto-provisioned Stellar Account (`G...`) → Click through to **Stellar.Expert** showing `3.0 XLM` gas reserve + `KES` trustline + `5,000 KES` opening liquidity settled in 1 atomic ledger transaction.
2. **Live Deposit, Share Purchase & P2P Transfer:** Deposit `Ksh 2,500` to FOSA, buy `Ksh 1,000` in Share Capital, and send `Ksh 500` P2P to another member → Open `/member/transactions` (`TransactionLedger`) and click any transaction's `⛓ Hash ↗` badge to inspect its live `Memo` (`DEP-FOSA-...`, `SHARES-...`, `P2P-...`) on Stellar Testnet.
3. **Loan Engine Settlement:** Apply for a loan and approve it as Guarantor → Show the `LOAN_DISBURSEMENT` transaction moving real `KES` from the **SACCO Treasury Wallet** to the **Borrower's Wallet** on-chain.
4. **Chaos Failure → Member Dispute → Developer XDR Audit → Admin On-Chain Refund:**
   - Click **`⚡ Simulate FAILED Transactions`** → Triggers a real `op_underfunded` rejection on Stellar Horizon.
   - Click **`⚠ Report Issue`** as the Member → Creates a `CRITICAL` 1-hour SLA ticket with the failed transaction attached.
   - Log in as **Admin** (`/incidents/[id]` or `/members/[id]`) and assign/escalate to **Bob Developer**.
   - Log in as **Developer** (`/developer/incidents/[id]`) → Inspect the real Horizon `result_codes` (`op_underfunded`), raw `result_xdr`, and **1:1 DB vs. Stellar Horizon Balance Reconciliation** panel.
   - Issue an **Admin Refund** on `/members/[id]` → Settles `SACCO Treasury -> Member Wallet` on Stellar with `Memo: REFUND-...` and posts the immutable on-chain refund hash straight into the ticket timeline!
5. **Live SLA Telemetry:** Click the Telemetry Cron Simulator (`/vendor-slas/telemetry`) → Watch `Stellar Horizon Network` record real ~250ms ledger ping latencies with 100% uptime and zero Daraja OAuth failures.

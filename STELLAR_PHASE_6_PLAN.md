# SACCO Connect: Phase 6 Atomic Blueprint — Multi-Tenant Stellar Financial, Utility, Loan, Dividend & Refund Routes (`STELLAR_PHASE_6_PLAN.md`)

> **Scope:** Phase 6 ONLY — Shared Two-Phase Settlement Helpers (`src/lib/settlement.ts`) + 20 Multi-Tenant Financial, Utility, Loan, Dividend, Export & Refund Routes/Pages  
> **Parent Blueprint:** `STELLAR_MIGRATION_PLAN_V2.md`  
> **Status:** Planning Complete — Awaiting User Signal Before Executing Subphase 6A  
> **Prerequisites Completed:** Phase 1 (`src/lib/crypto.ts`), Phase 2 (`prisma/schema.prisma`), Phase 3 (`src/lib/vendors/stellar.ts`), Phase 4 (`prisma/seed.ts`), & Phase 5 (`src/lib/auth.ts`, `src/lib/tenant.ts`, `src/lib/member-wallet.ts`, `src/proxy.ts`, `/signup`)  
> **Verified Live Against:** Full line-by-line inspection of every route in `src/app/api/transactions/`, `utilities/`, `loans/`, `dividends/`, `member/`, and `admin/members/[id]/refund/`, plus `src/components/QuickTransactionHub.tsx` and `prisma/schema.prisma`

---

## 1. Accounting Architecture & The Golden Invariant

Every route in Phase 6 upholds two non-negotiable financial invariants across **Akiba Smart SACCO** and **Stima Yetu SACCO**:

1. **The Golden Sub-Ledger Invariant:**
   - For every member, **`On-Chain Stellar KES Balance (MemberWallet.stellarPublicKey) === MemberWallet.withdrawableBalance` (FOSA Spendable)**.
   - Non-withdrawable **BOSA Savings (`depositsBalance`)** and **Share Capital (`shareCapitalBalance`)** are custodied on-chain inside the member's **SACCO Treasury Wallet (`Sacco.stellarPublicKey`)**.
   - External mobile/bank cash-in and cash-out settle against **`EXTERNAL_LIQUIDITY`**; electricity/water bills settle against **`BILLER_UTILITIES`**; airtime settles against **`BILLER_AIRTIME`**.
2. **The 3-Step Two-Phase Settlement Protocol (Never Hold a Prisma DB Transaction Open Across Stellar Horizon):**
   - **Step 1 — Fast Atomic DB Reserve (`< 15ms`):** Atomically decrement FOSA/BOSA via conditional `updateMany({ where: { userId, withdrawableBalance: { gte: amount } } })` (or lock a `LoanApplication` `PENDING → REVIEWING` / flag `refundInProgress: true`) and insert a `PENDING` `Transaction` row stamped with `saccoId`.
   - **Step 2 — Unlocked Stellar Horizon Settlement (`~4–5s`):** Submit via `executeStellarSettlement(...)` outside any Prisma transaction (protected by `withWalletSequenceLock`, `SignerCollector`, dynamic max fee, and `tx_bad_seq` retry).
   - **Step 3 — Atomic Finalize OR Compensating Rollback:**
     - **Success:** Mark `Transaction` `COMPLETED` with `stellarTxHash`, `stellarLedger`, `stellarMemo`, `fromPublicKey`, `toPublicKey`, `assetCode`, and `feeStroops`, and apply destination credits/loan reductions atomically.
     - **Failure:** Restore reserved DB funds, mark `Transaction` `FAILED` with Horizon error diagnostics, and invoke `logStellarFailureTelemetry(...)` (non-throwing `WebhookLog` + 1-hour SLA `CRITICAL` `Ticket` for systemic failures).

```mermaid
flowchart TD
    P6A["Subphase 6A: src/lib/settlement.ts + Core Wallet Routes (4 files)\nDEPOSIT (FOSA/BOSA), WITHDRAW, REPAY, BOSA->FOSA, BUY_SHARES"]
    G6A{"Gate 6A\nLive Testnet: prove On-Chain KES === withdrawableBalance\nacross all 5 core flows + insufficient-funds atomic lock"}
    P6B["Subphase 6B: Utilities & P2P Ecosystem (4 files)\nlookup, p2p (dual-entry), paybill, airtime (2-system rollback)"]
    G6B{"Gate 6B\nLive Testnet: cross-SACCO lookup 404, P2P shared stellarTxHash,\npaybill settlement, airtime 2-system compensating refund"}
    P6C["Subphase 6C: Complete Loans & Dividends Engine (11 files)\napply, guarantors/[id], repay-guarantee/[id], default/[id] IDOR fix,\n3 loan read routes, dividend preference/history/projector/page"]
    G6C{"Gate 6C\nLive Testnet: cross-SACCO guarantor reject, double-approve 409,\nLOAN_DISBURSEMENT + repay-guarantee + IDOR 404 + tenant dividends"}
    P6D["Subphase 6D: Admin Dispute Refund & DPA Export (2 files)\nadmin/members/[id]/refund + member/export"]
    G6D{"Gate 6D\nLive Testnet: cross-SACCO refund 404, Treasury->Member REFUND,\ndouble-refund 400/409, TicketActivity proof, clean teardown"}
    P7["Ready for Phase 7: ITSM Telemetry Fan-Out & Admin/Dev Routes"]

    P6A --> G6A --> P6B --> G6B --> P6C --> G6C --> P6D --> G6D --> P7
```

---

## 2. Ten Forensic Codebase Catches Missing From the Initial 6A–6D Draft

Line-by-line inspection of every financial route in `src/app/api/` surfaced **10 critical gaps** that the initial 12-route split missed:

### Catch 1 — **Six Missing Sibling Loan & Dividend Routes (4 With Live Security / Multi-Tenant Bugs!)**
The initial Phase 6C list covered only 5 files and omitted 6 sibling routes in `api/dividends/` and `api/loans/`:
1. **`src/app/api/dividends/history/route.ts`:** Completely **unauthenticated** (`GET` has zero session check), queries `dividendHistory.findMany()` with **no `saccoId` filter** (merges Akiba's `11.5%` and Stima's `9.0%` rows together!), and has a broken fallback `createMany` missing `saccoId`.
2. **`src/app/api/dividends/projector/route.ts`:** Queries `dividendHistory.findFirst({ orderBy: { financialYear: "desc" } })` **without `where: { saccoId }`** — projecting a Stima member's payout with Akiba's dividend rate (or vice versa).
3. **`src/app/api/loans/default/[id]/route.ts`:** **Live IDOR / Cross-SACCO Vulnerability!** Updates `loanAccount.update({ where: { id: loanId }, data: { status: "DEFAULTED" } })` with **zero ownership check** and **zero `saccoId` check** — any Member in Akiba can default any loan in Stima!
4. **`src/app/api/loans/guarantors/route.ts`, `loans/my-guarantees/route.ts`, `loans/my-loans/route.ts`:** Still use raw `getServerSession` + `(prisma as any)`; `my-guarantees` uses `include: { user: true }` (fetching `user.password` hashes into server memory) and never filters by `saccoId`.

### Catch 2 — **Check-Then-Act Double-Spend Race Across Every Debit Route**
Every existing debit route reads `wallet.withdrawableBalance`, checks `< amount` in JS, and then runs `update({ data: { withdrawableBalance: { decrement: amount } } })`. Under PostgreSQL `READ COMMITTED`, two simultaneous requests pass the JS check and drive `withdrawableBalance` negative while Horizon rejects the second tx with `op_underfunded`.
- **Fix:** Introduce **`src/lib/settlement.ts`** in Subphase 6A with atomic conditional predicates:
  ```ts
  const reserved = await tx.memberWallet.updateMany({
    where: { userId, withdrawableBalance: { gte: amount } },
    data: { withdrawableBalance: { decrement: amount } },
  });
  if (reserved.count === 0) throw new InsufficientFundsError(...);
  ```

### Catch 3 — **Loan Disbursement Double-Approval Exploit (`loans/guarantors/[id]/route.ts`)**
Currently `POST /api/loans/guarantors/[id]` **never checks `guarantorReq.status === "PENDING"` or `loanApplication.status === "PENDING"`**! Posting `{ action: "APPROVE" }` repeatedly would disburse `SACCO Treasury → Borrower Wallet` multiple times and mint duplicate `LoanAccount`s.
- **Fix:** Use `LoanApplicationStatus.REVIEWING` (already in `prisma/schema.prisma`!) as an atomic two-phase claim: `updateMany({ where: { id: appId, status: "PENDING" }, data: { status: "REVIEWING" } })` (`count === 0` → `409 Conflict`). Revert to `"PENDING"` if Horizon fails; transition to `"APPROVED"` + create `LoanAccount` + credit FOSA + write `LOAN_DISBURSEMENT` `Transaction` atomically on Horizon success!

### Catch 4 — **Missing Guarantor Ownership & Overpayment Guards (`loans/repay-guarantee/[id]/route.ts` & `transactions/[type]`)**
- `repay-guarantee/[id]` never verifies `loan.user.saccoId === tenant.saccoId`, never verifies the caller actually has an `APPROVED` `GuarantorRequest` for that borrower, and allows overpaying `amount > loan.outstandingBalance` (charging excess KES on-chain while clamping `Math.max(0, ...)` in DB).
- **Fix:** Verify same-SACCO borrower, verify caller has an `APPROVED` `GuarantorRequest` for `loan.userId`, reject `amount > loan.outstandingBalance` (`400`) in both `repay-guarantee` and `transactions/repay`, and record `TransactionType.LOAN_REPAYMENT` (instead of `INTERNAL_TRANSFER`) linked to `loanAccountId`.

### Catch 5 — **Two-External-System Drift in `utilities/airtime/route.ts` (Stellar + Africa's Talking)**
If `Member Wallet → BILLER_AIRTIME` succeeds on Stellar Horizon, and THEN Africa's Talking's sandbox API returns HTTP 500 or times out, rolling back ONLY PostgreSQL `withdrawableBalance` leaves `withdrawableBalance` higher than the member's on-chain KES—**breaking the Golden Invariant!**
- **Fix:** Validate `AFRICAS_TALKING_API_KEY` upfront BEFORE touching DB or Horizon; settle `Member Wallet → BILLER_AIRTIME`; call Africa's Talking; if Africa's Talking fails *after* Horizon succeeded, immediately submit an automatic **compensating on-chain refund `BILLER_AIRTIME → Member Wallet` (`REF-AIR-<tx8>`)** before restoring `withdrawableBalance` and marking the tx `FAILED`!
- In `utilities/paybill/route.ts`, remove the artificial 2-second `setTimeout` mock delay (real Stellar Horizon finality is already ~4–5s) and roll back PostgreSQL cleanly if Horizon fails.

### Catch 6 — **Shared `src/lib/settlement.ts` Prevents 12× Rollback Boilerplate Duplication**
Centralizing `parsePositiveAmount`, `InsufficientFundsError`, `reserveFosaFunds`, `reserveBosaFunds`, `refundReservedFosaAndFailTx`, `refundReservedBosaAndFailTx`, and `sendBestEffortSms` in **`src/lib/settlement.ts`** during **6A** guarantees every single route in 6A, 6B, 6C, and 6D shares identical atomic locking, rounding, and rollback behavior.

### Catch 7 — **Deposit Default Bucket & Removal of Hard Phone Requirement (`transactions/[type]/route.ts`)**
- Currently `QuickTransactionHub.tsx` sends `{ amount }` without `destinationBucket` (Phase 8 adds the `[FOSA | BOSA]` toggle). Defaulting `destinationBucket` to `"FOSA"` when omitted (while supporting explicit `"FOSA"` and `"BOSA"`) keeps current UI functional AND exercises the on-chain `EXTERNAL_LIQUIDITY → Member Wallet` path by default.
- Remove the hard `if (!userPhoneRaw) return 400` check: Stellar settlement does not require M-Pesa phone numbers (SMS receipt is best-effort only when `tenant.phoneNumber` exists). Remove all `triggerStkPush`, `254708374149`, `MOCK_`, and `B2C_` hacks!

### Catch 8 — **P2P Cross-SACCO Enumeration & Unprovisioned Recipient Guard (`utilities/lookup` & `utilities/p2p`)**
- `utilities/lookup` must normalize `identifier.trim().toLowerCase()` and query `where: { email: cleanEmail, saccoId: tenant.saccoId, role: "MEMBER" }`.
- `utilities/p2p` must re-verify `recipient.saccoId === tenant.saccoId && recipient.role === "MEMBER"` AND invoke `ensureMemberOnChainWallet` for **both** sender and recipient before reserving/settling.

### Catch 9 — **Admin Refund Cross-SACCO Leak, Double-Refund Race & Ticket Proof (`admin/members/[id]/refund/route.ts`)**
- Must verify `targetMember.saccoId === tenant.saccoId && originalTx.saccoId === tenant.saccoId && originalTx.userId === id`.
- Guard against concurrent double-refunds via a two-phase `refundInProgress: true` metadata lock before Horizon (cleared if Horizon fails), use `TransactionType.REFUND` (not `INTERNAL_TRANSFER`), settle `tenant.treasuryPublicKey → memberWallet.stellarPublicKey` (`REFUND-<orig8>`), and post a public `SYSTEM_ALERT` `TicketActivity` with the Stellar.Expert link onto any linked open/in-progress dispute ticket for that member/transaction.

### Catch 10 — **DPA Export Tenant Cleanup (`src/app/api/member/export/route.ts`)**
- Migrate from raw `getServerSession` + `(prisma as any)` to `getTenantContext("MEMBER")`, remove the artificial 2-second `setTimeout`, stamp `saccoName`/`saccoSlug` into `complianceMeta`, and select safe fields explicitly (verifying zero `CustodialSecret` fields are ever serialized).

---

## 3. Atomic Subphase Specifications (6A → 6B → 6C → 6D)

### Subphase 6A — Shared Settlement Helper & Core Member Wallet Routes (4 files)

| File | Action | Exact Atomic Settlement Shape |
| :--- | :--- | :--- |
| `src/lib/settlement.ts` | **Create** | Exports:<br>• `SettlementValidationError` (`statusCode: 400 \| 404 \| 409`) & `InsufficientFundsError` (`statusCode: 400`)<br>• `parsePositiveAmount(raw: unknown): number` — validates finite `> 0`, `<= 100_000_000`, rounds to 2 decimals (`Math.round(n * 100) / 100`, rejecting `< 0.01`).<br>• `reserveFosaFunds(tx, userId, amount)` & `reserveBosaFunds(tx, userId, amount)` — atomic `updateMany` with `{ gte: amount }` guard.<br>• `refundReservedFosaAndFailTx(...)` & `refundReservedBosaAndFailTx(...)` — single atomic `prisma.$transaction` restoring balance + marking `Transaction.status = "FAILED"` with error metadata.<br>• `sendBestEffortSms(phoneNumber, message)` — non-throwing wrapper around `sendSMS` from `@/lib/vendors/africastalking`. |
| `src/app/api/transactions/[type]/route.ts` | Modify | Uses `getTenantContext("MEMBER")`, `toTenantErrorResponse`, and `ensureMemberOnChainWallet(tenant.userId)`. Removes `safaricom` import & all Daraja/`254708374149`/`MOCK_`/`B2C_` hacks.<br>• **`DEPOSIT` (`destinationBucket?: "FOSA" \| "BOSA"`, default `"FOSA"`):**<br>  - Create `PENDING` `DEPOSIT` tx (`saccoId: tenant.saccoId`).<br>  - `FOSA`: `executeStellarSettlement(EXTERNAL_LIQUIDITY → memberPub, amount, "DEP-FOSA-<tx8>")` → finalize `COMPLETED` + increment `withdrawableBalance`.<br>  - `BOSA`: `executeStellarSettlement(EXTERNAL_LIQUIDITY → tenant.treasuryPublicKey, amount, "DEP-BOSA-<tx8>")` → finalize `COMPLETED` + increment `depositsBalance`.<br>  - On Horizon failure: mark tx `FAILED` + `logStellarFailureTelemetry`.<br>• **`WITHDRAW`:**<br>  - Step 1: `reserveFosaFunds` + create `PENDING` `WITHDRAWAL` tx.<br>  - Step 2: `executeStellarSettlement(memberPub → EXTERNAL_LIQUIDITY, amount, "WDR-EXT-<tx8>")`.<br>  - Step 3A: finalize `COMPLETED` with Stellar proof.<br>  - Step 3B: `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`.<br>• **`REPAY` (optional `loanAccountId`):**<br>  - Verify `ACTIVE` or `DEFAULTED` `LoanAccount` belonging to `tenant.userId`; reject `amount > activeLoan.outstandingBalance` (`400`).<br>  - Step 1: `reserveFosaFunds` + create `PENDING` `LOAN_REPAYMENT` tx linked to `loanAccountId`.<br>  - Step 2: `executeStellarSettlement(memberPub → tenant.treasuryPublicKey, amount, "LOAN-RPY-<tx8>")`.<br>  - Step 3A: atomically finalize tx `COMPLETED` + decrement `loanAccount.outstandingBalance` (setting `CLEARED` if `<= 0.005` clamped to `0`).<br>  - Step 3B: `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`. |
| `src/app/api/transactions/transfer/route.ts` | Modify | BOSA → FOSA liquidity unlock:<br>• Uses `getTenantContext("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)`.<br>• Step 1: `reserveBosaFunds` + create `PENDING` `INTERNAL_TRANSFER` tx (`saccoId`).<br>• Step 2: `executeStellarSettlement(tenant.treasuryPublicKey → memberPub, amount, "BOSA-FOSA-<tx8>")`.<br>• Step 3A: atomically increment `withdrawableBalance` + mark tx `COMPLETED` with Stellar proof.<br>• Step 3B: `refundReservedBosaAndFailTx` + `logStellarFailureTelemetry`. |
| `src/app/api/transactions/buy_shares/route.ts` | Modify | FOSA → Share Capital equity purchase:<br>• Uses `getTenantContext("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)`.<br>• Step 1: `reserveFosaFunds` + create `PENDING` `SHARE_PURCHASE` tx (`saccoId`).<br>• Step 2: `executeStellarSettlement(memberPub → tenant.treasuryPublicKey, amount, "SHARES-<tx8>")`.<br>• Step 3A: atomically increment `shareCapitalBalance` + mark tx `COMPLETED` with Stellar proof.<br>• Step 3B: `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`. |

**Gate 6A (Live Stellar Testnet Golden Invariant Proof + Clean Teardown):**
- ESLint + targeted TypeScript check (`0` errors across all 4 files).
- Live Testnet integration test using a temporary synthetic Akiba member (reclaimed & deleted in `finally` so Phase 4 baseline stays untouched!):
  1. Verify `DEPOSIT` (`FOSA`, `1000 KES`), `DEPOSIT` (`BOSA`, `2000 KES`), `TRANSFER` (`BOSA → FOSA`, `500 KES`), `BUY_SHARES` (`300 KES`), `WITHDRAW` (`200 KES`), and `REPAY` (`400 KES` against a synthetic `LoanAccount`).
  2. After **every single step**, assert **`(await getOnChainBalances(memberPub)).kesBalance === wallet.withdrawableBalance`**!
  3. Verify `WITHDRAW` exceeding `withdrawableBalance` returns `400` without touching Horizon, and verify `REPAY` exceeding `outstandingBalance` returns `400`.
  4. Verify zero `safaricom` imports remain in `src/app/api/transactions/`.

---

### Subphase 6B — Utilities & P2P Ecosystem (4 files)

| File | Action | Exact Atomic Settlement Shape |
| :--- | :--- | :--- |
| `src/app/api/utilities/lookup/route.ts` | Modify | Uses `getTenantContext("MEMBER")`. Normalizes `identifier.trim().toLowerCase()`. Queries `prisma.user.findFirst({ where: { email: cleanEmail, saccoId: tenant.saccoId, role: "MEMBER" }, select: { id: true, name: true, email: true } })`. Rejects self-transfer (`400`) and cross-SACCO / non-member emails (`404`). |
| `src/app/api/utilities/p2p/route.ts` | Modify | Uses `getTenantContext("MEMBER")`. Verifies `recipientId !== tenant.userId` and `recipient = prisma.user.findFirst({ where: { id: recipientId, saccoId: tenant.saccoId, role: "MEMBER" } })` (`404` if rival SACCO or non-member). Ensures both wallets via `ensureMemberOnChainWallet`.<br>• Step 1: `reserveFosaFunds(sender)` + create `PENDING` `P2P_TRANSFER_OUT` tx (`saccoId`).<br>• Step 2: `executeStellarSettlement(senderPub → recipientPub, amount, "P2P-<tx8>")`.<br>• Step 3A: single `prisma.$transaction`: increment recipient `withdrawableBalance`, update `P2P_TRANSFER_OUT` to `COMPLETED` with Stellar proof, AND create `P2P_TRANSFER_IN` (`COMPLETED`, `saccoId`) sharing the **exact same `stellarTxHash`** (`@@unique([stellarTxHash, type, userId])`)!<br>• Step 3B: `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`. |
| `src/app/api/utilities/paybill/route.ts` | Modify | Uses `getTenantContext("MEMBER")` + `ensureMemberOnChainWallet` + `getSystemWalletPublicKey("BILLER_UTILITIES")`. Removes fake 2s delay.<br>• Step 1: `reserveFosaFunds` + create `PENDING` `UTILITY_PAYMENT` tx (`saccoId`).<br>• Step 2: `executeStellarSettlement(memberPub → billerUtilitiesPub, amount, "BILL-<meter>")`.<br>• Step 3A: generate KPLC token (if `billerCode === "KPLC_PREPAID"`), mark tx `COMPLETED` with Stellar proof + token in `metadata`, send best-effort SMS.<br>• Step 3B: `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`. |
| `src/app/api/utilities/airtime/route.ts` | Modify | Uses `getTenantContext("MEMBER")` + `ensureMemberOnChainWallet` + `getSystemWalletPublicKey("BILLER_AIRTIME")`. Validates `AFRICAS_TALKING_API_KEY` upfront before touching DB/Horizon.<br>• Step 1: `reserveFosaFunds` + create `PENDING` `AIRTIME_PURCHASE` tx (`saccoId`).<br>• Step 2: `executeStellarSettlement(memberPub → billerAirtimePub, amount, "AIR-<phone>")`.<br>• Step 3: Call Africa's Talking Airtime API (with `AbortSignal.timeout(8000)`).<br>  - **Success:** Mark tx `COMPLETED` with Stellar proof + AT `requestId`/`status`.<br>  - **AT Failure AFTER Horizon Success (Two-System Rollback!):** Execute compensating on-chain refund `executeStellarSettlement(billerAirtimePub → memberPub, amount, "REF-AIR-<tx8>")` so `On-Chain KES === withdrawableBalance` stays exact, then run `refundReservedFosaAndFailTx` and return `502`.<br>  - **Horizon Failure (Before AT):** Run `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`. |

**Gate 6B (Live Stellar Testnet P2P + Utility + Rollback Proof + Clean Teardown):**
- ESLint + targeted TypeScript check (`0` errors across all 4 files).
- Live Testnet integration test (synthetic Akiba Sender + Akiba Recipient, plus cross-SACCO check against Mary in Stima):
  1. `lookup` for `mary@stimasacco.co.ke` from Akiba context → `404`; `lookup` for Akiba recipient → `200`.
  2. `p2p` (`250 KES`) → asserts both `P2P_TRANSFER_OUT` and `P2P_TRANSFER_IN` share identical 64-char `stellarTxHash` and `saccoId`, and **both** wallets match `On-Chain KES === withdrawableBalance`.
  3. `p2p` targeting Mary (`stima-yetu-sacco`) from Akiba → `404` (zero Horizon spend).
  4. `paybill` (`150 KES`, `KPLC_PREPAID`) → asserts `BILLER_UTILITIES` on-chain balance increased by `150 KES`, token returned, and sender `On-Chain KES === withdrawableBalance`.
  5. `airtime` failure-compensation proof: verify missing/invalid AT vendor response triggers compensating `BILLER_AIRTIME → Member` refund (or upfront `503` if key missing) leaving `On-Chain KES === withdrawableBalance` exact!
  6. Reclaim synthetic accounts & restore Phase 4 DB baseline cleanly (note: reclaim biller test payments back or keep biller balance small and accounted for!).

---

### Subphase 6C — Complete Loans & Dividends Engine (11 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/api/loans/apply/route.ts` | Modify | Uses `getTenantContext("MEMBER")`. Normalizes `guarantorEmail.trim().toLowerCase()`. Enforces `prisma.user.findFirst({ where: { email: cleanGuarantorEmail, saccoId: tenant.saccoId, role: "MEMBER" } })` (`404` for cross-SACCO or non-member). Rejects self-guarantee (`400`), checks `3× depositsBalance - activeLoans` borrowing power (`403`), creates `LoanApplication` + `GuarantorRequest` inside one `prisma.$transaction`. |
| `src/app/api/loans/guarantors/[id]/route.ts` | Modify | Uses `getTenantContext("MEMBER")`.<br>• Fetches `GuarantorRequest` including `loanApplication.user (saccoId)`. Verifies `guarantorId === tenant.userId`, `loanApplication.user.saccoId === tenant.saccoId`, `guarantorReq.status === "PENDING"`, `loanApplication.status === "PENDING"` (`409` if already processed!).<br>• On `REJECT`: atomically mark both `GuarantorRequest` and `LoanApplication` `REJECTED`.<br>• On `APPROVE`:<br>  - Check guarantor has zero `DEFAULTED` loans (`403`).<br>  - **Step 1 (Atomic Claim):** `loanApplication.updateMany({ where: { id: appId, status: "PENDING" }, data: { status: "REVIEWING" } })` (`count === 0` → `409 Conflict`!).<br>  - **Step 2 (Horizon Submit):** `borrowerWallet = await ensureMemberOnChainWallet(borrowerId)` → `executeStellarSettlement(tenant.treasuryPublicKey → borrowerWallet.stellarPublicKey, principal, "LOAN-DISB-<app8>")`.<br>  - **Step 3A (Finalize):** Single `prisma.$transaction`: update `GuarantorRequest → APPROVED`, `LoanApplication → APPROVED`, create `LoanAccount` (`ACTIVE`, `principalAmount`, `outstandingBalance: principal + 12% p.a.`), increment borrower `withdrawableBalance` by `principal`, create `Transaction` (`type: LOAN_DISBURSEMENT`, `saccoId: tenant.saccoId`, `loanAccountId`, `stellarTxHash`, `stellarLedger`, `stellarMemo`, `fromPublicKey: tenant.treasuryPublicKey`, `toPublicKey: borrowerWallet.stellarPublicKey`, `feeStroops`).<br>  - **Step 3B (Rollback on Horizon Failure):** Revert `LoanApplication.status → PENDING` + `logStellarFailureTelemetry` + return `502`. |
| `src/app/api/loans/repay-guarantee/[id]/route.ts` | Modify | Uses `getTenantContext("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)`.<br>• Fetches `LoanAccount` including `user (saccoId)`. Verifies `loan.status === "DEFAULTED"`, `loan.user.saccoId === tenant.saccoId`, and verifies caller holds an `APPROVED` `GuarantorRequest` for `loan.userId` (`403` otherwise!).<br>• Rejects `amount > loan.outstandingBalance` (`400`).<br>• Step 1: `reserveFosaFunds(guarantor)` + create `PENDING` `LOAN_REPAYMENT` tx (`saccoId`, `loanAccountId: loan.id`).<br>• Step 2: `executeStellarSettlement(guarantorPub → tenant.treasuryPublicKey, amount, "GUAR-RPY-<loan8>")`.<br>• Step 3A: finalize tx `COMPLETED` + decrement `loanAccount.outstandingBalance` (setting `CLEARED` if `<= 0.005` clamped to `0`).<br>• Step 3B: `refundReservedFosaAndFailTx` + `logStellarFailureTelemetry`. |
| `src/app/api/loans/default/[id]/route.ts` | Modify | **Seals live IDOR hole:** Uses `getTenantContext("MEMBER")`. Runs `loanAccount.updateMany({ where: { id: loanId, userId: tenant.userId, status: "ACTIVE" }, data: { status: "DEFAULTED" } })` — returns `404` if loan doesn't exist, belongs to another user/SACCO, or isn't `ACTIVE`! |
| `src/app/api/loans/guarantors/route.ts` | Modify | Uses `getTenantContext("MEMBER")`, scopes `loanApplication: { user: { saccoId: tenant.saccoId } }`, removes `(prisma as any)`. |
| `src/app/api/loans/my-guarantees/route.ts` | Modify | Uses `getTenantContext("MEMBER")`, replaces `include: { user: true }` with safe `select: { name: true, email: true, saccoId: true }`, filters `loanApplication.user.saccoId === tenant.saccoId`, removes `(prisma as any)`. |
| `src/app/api/loans/my-loans/route.ts` | Modify | Uses `getTenantContext("MEMBER")`, removes `(prisma as any)`. |
| `src/app/api/dividends/preference/route.ts` | Modify | Uses `getTenantContext("MEMBER")`. Accepts `["REINVEST_SHARES", "PAYOUT_STELLAR", "DEPOSIT_SAVINGS", "PAYOUT_MPESA"]` (typed `DividendPreference`). |
| `src/app/api/dividends/history/route.ts` | Modify | **Seals unauthenticated cross-SACCO leak:** Uses `getTenantContext("MEMBER")` + `prisma.dividendHistory.findMany({ where: { saccoId: tenant.saccoId }, orderBy: { financialYear: "asc" } })`. Removes broken un-scoped fallback `createMany`. |
| `src/app/api/dividends/projector/route.ts` | Modify | **Seals cross-SACCO rate leak:** Uses `getTenantContext("MEMBER")`, `ensureMemberOnChainWallet(tenant.userId)`, and `prisma.dividendHistory.findFirst({ where: { saccoId: tenant.saccoId }, orderBy: { financialYear: "desc" } })`. |
| `src/app/(member)/member/dividends/page.tsx` | Modify | Uses `requireTenantPageSession("MEMBER")`, `ensureMemberOnChainWallet(tenant.userId)`, and `prisma.dividendHistory.findMany({ where: { saccoId: tenant.saccoId }, orderBy: { financialYear: "asc" } })`. Handles empty history gracefully without un-scoped `createMany`. |

**Gate 6C (Live Stellar Testnet Loan Lifecycle + IDOR + Tenant Dividend Proof):**
- ESLint + targeted TypeScript check (`0` errors across all 11 files).
- Live Testnet integration suite:
  1. Cross-SACCO guarantor rejection: Akiba borrower nominating `mary@stimasacco.co.ke` → `404`.
  2. Valid Akiba loan application → Guarantor `APPROVE` settles `Akiba Treasury → Borrower Wallet` on-chain (`LOAN_DISBURSEMENT` tx with `stellarTxHash`), increments borrower `withdrawableBalance` matching on-chain KES, and a **second** `APPROVE` on the same request returns `409 Conflict` (zero double-disbursement!).
  3. Cross-SACCO IDOR check on `POST /api/loans/default/[id]`: Stima member attempting to default Akiba's loan → `404`. Borrower defaulting own loan → `200`.
  4. `repay-guarantee/[id]` from guarantor settles `Guarantor Wallet → Akiba Treasury` (`LOAN_REPAYMENT` tx), rejects overpayment (`400`), and leaves guarantor `On-Chain KES === withdrawableBalance`.
  5. `dividends/history`, `dividends/projector`, and `dividends/preference` (`PAYOUT_STELLAR`) return strictly tenant-isolated rates (`11.5%` for Akiba vs `9.0%` for Stima).
  6. Clean teardown of synthetic test loans/users/wallets back to Phase 4 baseline.

---

### Subphase 6D — Admin Dispute Refund & DPA Export (2 files)

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/api/admin/members/[id]/refund/route.ts` | Modify | Uses `getTenantContext("ADMIN")`. Accepts `{ transactionId, reason, ticketId? }`.<br>• Verifies `targetMember = prisma.user.findFirst({ where: { id, saccoId: tenant.saccoId, role: "MEMBER" } })` (`404` if rival SACCO!).<br>• Verifies `originalTx = prisma.transaction.findFirst({ where: { id: transactionId, userId: id, saccoId: tenant.saccoId } })` (`404` if not found / wrong SACCO), `originalTx.status !== "PENDING"`, and `!meta.refunded && !meta.refundInProgress`.<br>• **Step 1 (Atomic In-Progress Lock):** Mark `originalTx.metadata.refundInProgress = true` (prevents concurrent double-refund race).<br>• **Step 2 (Horizon Submit):** `memberWallet = await ensureMemberOnChainWallet(id)` → `executeStellarSettlement(tenant.treasuryPublicKey → memberWallet.stellarPublicKey, originalTx.amount, "REFUND-<orig8>")`.<br>• **Step 3A (Atomic Finalize):** Single `prisma.$transaction`:<br>  1. Create `Transaction` (`type: TransactionType.REFUND`, `saccoId: tenant.saccoId`, `userId: id`, `amount: originalTx.amount`, `status: COMPLETED`, `stellarTxHash`, `stellarLedger`, `stellarMemo`, `fromPublicKey: tenant.treasuryPublicKey`, `toPublicKey: memberWallet.stellarPublicKey`, `feeStroops`, `metadata: { refundOf: transactionId, reason, refundedBy: tenant.userId, isRefund: true }`).<br>  2. Increment `memberWallet.withdrawableBalance` by `originalTx.amount`.<br>  3. Update `originalTx.metadata` with `refunded: true`, `refundInProgress: false`, `refundTransactionId: refundTx.id`, `refundTxHash: settlement.txHash`.<br>  4. Locate linked open/in-progress dispute ticket (by explicit `ticketId` scoped to `saccoId` + `memberId`, or matching `transactionId` in `ticket.metadata`) and append a public `TicketActivity` (`type: "SYSTEM_ALERT"`, `userId: tenant.userId`, `isPublic: true`, containing `settlement.txHash` + `settlement.explorerUrl`).<br>• **Step 3B (Rollback on Horizon Failure):** Clear `refundInProgress: false` on `originalTx.metadata` + `logStellarFailureTelemetry` + return `502`. |
| `src/app/api/member/export/route.ts` | Modify | Uses `getTenantContext("MEMBER")`. Removes artificial 2s `setTimeout` and `(prisma as any)` casts. Selects safe `memberWallet` fields explicitly (confirming zero secret key exposure), scopes `transactions` to `{ userId: tenant.userId, saccoId: tenant.saccoId }`, and stamps `saccoName` + `saccoSlug` into `complianceMeta`. |

**Gate 6D (Live Stellar Testnet Admin Refund + Cross-SACCO Guard + Audit Proof):**
- ESLint + targeted TypeScript check (`0` errors across both files).
- Live Testnet integration test:
  1. Cross-SACCO refund attempt (`Stima Admin` trying to refund an `Akiba Member` tx) → `404` (zero Horizon spend).
  2. Valid `Akiba Admin` refund of a synthetic member tx linked to a dispute ticket → settles `Akiba Treasury → Member Wallet` (`TransactionType.REFUND`, real `stellarTxHash`), increments `withdrawableBalance === On-Chain KES`, marks original tx `refunded: true`, and creates public `SYSTEM_ALERT` `TicketActivity` containing the tx hash & Stellar.Expert URL!
  3. Second refund attempt on the same `transactionId` → `400` (`already been refunded`).
  4. `GET /api/member/export` returns valid JSON containing `saccoName` and **zero** `secretKeyEncrypted` / `S...` seed strings.
  5. Clean teardown back to Phase 4 DB baseline.

---

## 4. Execution Protocol (Awaiting Your Signal)

We will execute Phase 6 strictly one subphase at a time, stopping after each live verification gate:

1. **Signal `"execute 6A"`** → `src/lib/settlement.ts`, `transactions/[type]`, `transactions/transfer`, `transactions/buy_shares` → Pass **Gate 6A**.
2. **Signal `"execute 6B"`** → `utilities/lookup`, `utilities/p2p`, `utilities/paybill`, `utilities/airtime` → Pass **Gate 6B**.
3. **Signal `"execute 6C"`** → All 7 `loans/*` routes + all 4 `dividends/*` routes/pages → Pass **Gate 6C**.
4. **Signal `"execute 6D"`** → `admin/members/[id]/refund` + `member/export` → Pass **Gate 6D**.

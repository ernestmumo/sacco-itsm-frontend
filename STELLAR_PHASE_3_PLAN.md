# SACCO Connect: Phase 3 Atomic Blueprint — HMR-Safe Stellar Horizon Engine (`STELLAR_PHASE_3_PLAN.md`)

> **Scope:** Phase 3 ONLY — `src/lib/vendors/stellar.ts`  
> **Parent Blueprint:** `STELLAR_MIGRATION_PLAN_V2.md`  
> **Status:** Planning Complete — Awaiting User Signal Before Executing Subphase 3A  
> **Prerequisites Completed:** Phase 1 (`src/lib/crypto.ts`, `.env`) & Phase 2 (`prisma/schema.prisma`, migration `20261207185953_stellar_multitenant_v2`)  
> **Verified Live Against:** `@stellar/stellar-sdk@17.5.0`, Next.js `16.3.8` (Turbopack), Prisma `5.21.0`, `src/lib/crypto.ts`, `src/lib/prisma.ts`, and `src/app/api/cron/telemetry/route.ts`

---

## 1. Why Split Phase 3 Into **3 Atomic Subphases (3A → 3B → 3C)** Instead of 2?

The initial 2-way split (3A: Read Primitives + Locks + `SignerCollector`, 3B: Mutating Ops + Reclaim + Settlement, tested later in Phase 4) had the right instinct—separating pure/read-only code from on-chain mutations—but forensic verification against the live codebase and `@stellar/stellar-sdk@17.5.0` exposed **three architectural reasons to split into 3 strictly layered subphases (3A → 3B → 3C)**, each with its **own self-contained live verification gate**:

1. **Separates Pure Protocol Math from Custodial Key Access & Payment Execution:**
   - **3A** has **zero database imports** and **zero key decryption**—it is pure Stellar protocol math, HMR-safe `globalThis` singletons, error taxonomy, and read-only Horizon introspection.
   - **3B** introduces the **only** server boundary allowed to read `CustodialSecret` and `SystemWallet` from PostgreSQL (Catch 5 isolation) and builds the **shared sequence-guarded submission engine (`submitWithSequenceGuard`)** plus **account lifecycle operations** (`reconcileOrProvisionWallet`, `reclaimOrphanedStellarWallet`).
   - **3C** builds the **runtime payment settlement API (`executeStellarSettlement`)** and the **ITSM failure-logging hook (`logStellarFailureTelemetry`)** on top of 3A + 3B, which directly feeds Phases 6 and 7.
2. **Eliminates Deferred Verification Risk ("Don't Wait Until Phase 4's `seed.ts`"):**
   - Waiting until Phase 4 (`prisma/seed.ts`) to test mutating Horizon code mixes two failure domains: multi-SACCO Prisma seeding bugs vs. Stellar consensus/XDR bugs (`tx_bad_auth_extra`, `op_invalid_limit`, `tx_bad_seq`, `feeCharged` decoding).
   - With `issuerOverride?` / `fromKeypairOverride?` optional test hooks, **3B** and **3C** prove every mutating Stellar operation live against Stellar Testnet using ephemeral in-memory keypairs and clean `accountMerge` teardown—**zero PostgreSQL rows created, 100% live blockchain proof before Phase 4 starts**.
3. **Keeps One Cohesive Target File (`src/lib/vendors/stellar.ts`):**
   - All downstream phases (Phases 4–8) import from `@/lib/vendors/stellar`.
   - Building `src/lib/vendors/stellar.ts` strictly additively in 3 clean ~120–200 LOC increments (~510 LOC total) keeps imports identical to `STELLAR_MIGRATION_PLAN_V2.md`, avoids unnecessary folder fragmentation, and matches the flat layout of `src/lib/vendors/` (`cbs.ts`, `africastalking.ts`).

```mermaid
flowchart TD
    P3A["Subphase 3A: Pure Protocol Core & Read Probes (~190 LOC)\nglobalThis singletons, locks, SignerCollector, XDR/error taxonomy, health probe"]
    G3A{"Gate 3A\nRead-only Testnet /ledgers\n+ unit assertions + ESLint"}
    P3B["Subphase 3B: Vault Bridge & Account Lifecycle (~200 LOC)\nSystemWallet/CustodialSecret, submitWithSequenceGuard,\nreconcileOrProvisionWallet, reclaimOrphanedStellarWallet"]
    G3B{"Gate 3B\nRetry unit test + Live ephemeral Testnet:\n0-KES create -> top-up -> 0-op idempotent -> accountMerge"}
    P3C["Subphase 3C: Runtime Settlement & ITSM Bridge (~120 LOC)\nexecuteStellarSettlement + logStellarFailureTelemetry"]
    G3C{"Gate 3C\nLive ephemeral Testnet: payment + concurrent Promise.all\n+ intentional op_underfunded XDR proof + accountMerge"}
    P4["Ready for Phase 4: prisma/seed.ts"]

    P3A --> G3A --> P3B --> G3B --> P3C --> G3C --> P4
```

---

## 2. Six Forensic Catches Verified Against `@stellar/stellar-sdk@17.5.0` & Live Repo

Every item below was verified directly against `node_modules/@stellar/stellar-sdk` (`v17.5.0`) and your existing `src/` files—none are speculative:

### Catch A — `SubmitTransactionResponse` Has NO `fee_charged`, and `xdr.TransactionResult.feeCharged` Is a `bigint` Property
- **Problem:** Phase 2 added `Transaction.feeStroops Int?` to `prisma/schema.prisma`. However, in `@stellar/stellar-sdk@17.5.0`, `Horizon.HorizonApi.SubmitTransactionResponse` only contains `{ hash, ledger, successful, envelope_xdr, result_xdr, result_meta_xdr, paging_token }`—there is **no** `fee_charged` field.
- **SDK v17.5.0 Breaking Change Verified Live:** Calling `xdr.TransactionResult.fromXDR(result_xdr, "base64").feeCharged()` throws `TypeError: parsed.feeCharged is not a function` because in v17.5.0 **`feeCharged` is a native JS `bigint` property** (e.g., `300n`), not a method.
- **Atomic Fix:** Implement `extractFeeStroopsFromResultXdr(resultXdr)` using `Number(xdr.TransactionResult.fromXDR(resultXdr, "base64").feeCharged)`, avoiding any extra Horizon round-trip.

### Catch B — Use First-Class `TransactionFailedError` (Root Export in SDK v17.5.0)
- **Problem:** Older Stellar guides cast caught errors to `any` and dig through `err?.response?.data?.extras?.result_codes`, which silently breaks when Horizon returns HTTP 503, 504, 429, or socket timeouts.
- **SDK v17.5.0 Reality Verified Live:** `@stellar/stellar-sdk@17.5.0` exports `TransactionFailedError` directly at the package root with strongly-typed `.getResultCodes()` returning `{ transaction: TransactionFailedResultCodes; operations: string[] }` (automatically normalizing missing `operations` to `[]`), alongside `BadResponseError`, `NetworkError`, and `NotFoundError`.
- **Atomic Fix:** `normalizeStellarError(error)` inspects `TransactionFailedError`, `NetworkError`, and generic `Error`/`AbortError` cleanly, always producing a `StellarSettlementError` with `{ txResultCode, opResultCodes, resultXdr, httpStatus, isSystemic }`.

### Catch C — `tx.hash()` Returns `Uint8Array` (NOT Node `Buffer`) in SDK v17.5.0
- **Problem:** In v17.5.0, `tx.hash()` returns a `Uint8Array`. Calling `tx.hash().toString("hex")` ignores `"hex"` and returns comma-separated decimal bytes (`"160,134,49,..."`).
- **Atomic Fix:** Always use Horizon's returned `response.hash` (already a 64-char hex string). If a local pre-submission hash is ever needed, convert via `Buffer.from(tx.hash()).toString("hex")`.

### Catch D — Exact-String `kesBalanceRaw` Sweep Prevents `op_invalid_limit` During `accountMerge`
- **Problem:** Stellar requires a trustline's balance to be **literally `0.0000000`** down to the last stroop (`10^-7`) before `Operation.changeTrust({ asset, limit: "0" })` can remove the trustline (which is itself required so `subentry_count === 0` before `Operation.accountMerge` can destroy an orphaned account). Rounding through `parseFloat` → `.toFixed(7)` can leave `0.0000001` stroop dust and abort rollback with `op_invalid_limit`.
- **Atomic Fix:** `inspectHorizonAccount` returns **both** `kesBalance: number` (for numeric comparisons/UI) **and** `kesBalanceRaw: string` (the exact 7-decimal string returned by Horizon). `reclaimOrphanedStellarWallet` passes `state.kesBalanceRaw` verbatim to `Operation.payment`.

### Catch E — Shared `submitWithSequenceGuard` Across ALL 3 Mutating Paths + Safe Max Fee Bid
- **Problem:** Concurrency locking (`withWalletSequenceLock`) and 1-time `tx_bad_seq` retry are needed not only for `executeStellarSettlement` (which consumes `fromPublicKey`'s sequence), but **also** for `reconcileOrProvisionWallet` and `reclaimOrphanedStellarWallet` (both of which use **`KES_ISSUER`** as the envelope source account!). Two simultaneous member signups without locking `KES_ISSUER` would immediately collide with `tx_bad_seq`.
- **Fee Surge Risk:** Passing literal `BASE_FEE` (`"100"` stroops) fails with `tx_insufficient_fee` during Testnet surge pricing. Because Stellar's `fee` parameter is a **maximum fee bid** (the ledger only charges the actual base fee, usually 100 stroops), resolving `resolveMaxFeeStroops()` via `horizonServer.fetchBaseFee()` floored at `1000` stroops and capped at `100_000` stroops (`0.01 XLM`, fallback `"1000"`) eliminates surge-fee failures without overpaying.
- **Deadlock Freedom in `reclaimOrphanedStellarWallet`:** Because `KES_ISSUER` is the envelope source (fee payer) and all three reclaim operations specify `source: orphanPub`, only `KES_ISSUER`'s sequence number increments—requiring **only one lock** (`withWalletSequenceLock(issuerPub, ...)`), making lock-ordering deadlocks impossible.

### Catch F — Runtime Compatibility (`tsx` Seed Safety) & Telemetry Drop-In Contract
- **Do NOT import `"server-only"`:** `prisma/seed.ts` (Phase 4) imports `src/lib/vendors/stellar.ts` under `npx tsx` outside Next.js RSC bundling; importing `"server-only"` would crash seeding. (Like `src/lib/crypto.ts`, importing `node:crypto` transitively already blocks accidental Client Component bundling.)
- **Exact Telemetry Contract:** `src/app/api/cron/telemetry/route.ts` line 21 types its probe strategy map as `Record<string, () => Promise<{ statusCode: number, latencyMs: number }>>`. `stellarHealthProbe()` must return `{ statusCode, latencyMs }` verbatim, verifying HTTP `200` AND ledger freshness (`Date.now() - Date.parse(closed_at) < 30_000` ms)—returning `503` if the ledger is stale/halted and `504` on timeout or network failure.

---

## 3. Atomic Subphase Specifications (`src/lib/vendors/stellar.ts`)

### Subphase 3A — Pure Protocol Core, `globalThis` Singletons, `SignerCollector`, Error Taxonomy & Read Probes (~190 LOC)

**Layer Boundary:** Pure Stellar protocol primitives, process-wide HMR singletons, error normalization, and read-only Horizon queries. **Zero Prisma imports, zero `crypto.ts` imports, zero on-chain mutations.**

| Exported Symbol | Type / Signature | Atomic Semantics & Invariants |
| :--- | :--- | :--- |
| `STELLAR_BASE_RESERVE_XLM` | `"3.0000000"` | `1.0 XLM` base reserve + `0.5 XLM` `KES` trustline reserve + `1.5 XLM` fee buffer (~150,000 tx fees). |
| `getStellarConfig()` | `() => StellarConfig` | Reads `STELLAR_NETWORK` (`"TESTNET"` default → `Networks.TESTNET`, `"PUBLIC"`/`"MAINNET"` → `Networks.PUBLIC`), `STELLAR_HORIZON_URL`, `STELLAR_EXPLORER_BASE_URL`, `STELLAR_ASSET_CODE` (`"KES"`). Trims trailing slashes on URLs. |
| `getExplorerTxUrl(txHash)` | `(txHash: string) => string` | Returns `${explorerBaseUrl}/tx/${txHash}` for Phases 6, 7, 8 UI & audit links. |
| `getExplorerAccountUrl(publicKey)` | `(publicKey: string) => string` | Returns `${explorerBaseUrl}/account/${publicKey}` for `/member/profile` & Developer reconciliation UI. |
| `horizonServer` | `Horizon.Server` | Attached to `globalThis` in non-production (matching `src/lib/prisma.ts`) so Turbopack HMR never leaks clients. |
| `walletLocks` | `Map<string, Promise<unknown>>` | Attached to `globalThis` so HMR never wipes active in-flight sequence locks during `next dev`. |
| `clearKesAssetCache()` | `() => void` | Resets `globalForStellar.kesAssetCache = undefined` (critical when re-seeding or after Testnet reset). |
| `withWalletSequenceLock<T>` | `(publicKey: string, fn: () => Promise<T>) => Promise<T>` | Chains `fn` onto `walletLocks.get(publicKey) ?? Promise.resolve()` so concurrent calls for the **same** `G...` run strictly FIFO while distinct `G...` accounts run in parallel. Uses `.finally()` to delete the map entry only when `walletLocks.get(publicKey) === chainedPromise` (no memory leaks, no race deletion). |
| `formatStellarAmount(amount)` | `(amount: number) => string` | Rejects non-finite, `<= 0`, or sub-stroop (`< 0.0000001`) numbers; returns exact 7-decimal string via `amount.toFixed(7)`. |
| `clampStellarMemo(raw)` | `(raw: string) => string` | Strips ASCII control chars (`\x00-\x1F`, `\x7F`), collapses whitespace, and trims by UTF-8 byte length so `Buffer.byteLength(out, "utf8") <= 28` even for multi-byte Unicode/emoji input (never splits a surrogate pair). |
| `buildStellarMemo(prefix, ref)` | `(prefix: string, ref: string) => string` | Produces clean uppercase-safe identifier `${prefix}-${ref}` passed through `clampStellarMemo` (e.g., `DEP-FOSA-9f2a1c0b`, `LOAN-RPY-4a12e89d`). |
| `SignerCollector` | `class` | Constructor: `(sourceAccount: TransactionSource, envelopeSigner: Keypair, options?: { fee?: string; timeoutSeconds?: number; memoText?: string })`.<br>• Initializes internal `signers = new Map<string, Keypair>([[envelopeSigner.publicKey(), envelopeSigner]])`.<br>• `.addOperation(op: xdr.Operation, opSigner?: Keypair): this` — appends `op` to `TransactionBuilder` and registers `opSigner` into `signers` **only if provided**.<br>• `.operationCount: number` and `.signerPublicKeys: string[]` getters.<br>• `.buildAndSign(): Transaction` — throws if `operationCount === 0`; applies `Memo.text(...)` if `memoText` non-empty, `.setTimeout(timeoutSeconds ?? 30)`, `.build()`, and `tx.sign(...signers.values())`. Makes `tx_bad_auth_extra` and duplicate signers impossible. |
| `extractFeeStroopsFromResultXdr` | `(resultXdr?: string) => number \| null` | Decodes `xdr.TransactionResult.fromXDR(resultXdr, "base64").feeCharged` (`bigint` in SDK v17.5.0) → `Number(...)`; returns `null` if absent/unparseable. |
| `StellarSettlementError` | `class extends Error` | Properties: `txResultCode: string`, `opResultCodes: string[]`, `resultXdr: string \| null`, `httpStatus: number \| null`, `isSystemic: boolean`, `cause?: unknown`. |
| `normalizeStellarError` | `(error: unknown, context?: string) => StellarSettlementError` | Handles `StellarSettlementError` (pass-through), `TransactionFailedError` (`.getResultCodes()` + `extras.result_xdr`), `NetworkError`/`BadResponseError`, and timeout/socket errors. Sets `isSystemic = true` for HTTP `>= 500`, HTTP `429`, `httpStatus === null` (network/timeout), `tx_too_late`, `tx_insufficient_fee`, `tx_internal_error`; `false` for `op_underfunded`, `op_no_trust`, `op_no_destination`, `tx_bad_auth`, `tx_bad_seq`, etc. |
| `inspectHorizonAccount` | `(publicKey: string, issuerPublicKey?: string) => Promise<HorizonAccountInspection>` | Validates `StrKey.isValidEd25519PublicKey(publicKey)`. Calls `horizonServer.loadAccount(publicKey)`.<br>• On `NotFoundError` (HTTP 404): returns `{ exists: false, hasKesTrustline: false, kesBalance: 0, kesBalanceRaw: "0.0000000", xlmBalance: 0, xlmBalanceRaw: "0.0000000", subentryCount: 0, sequence: null }`.<br>• On non-404 errors: throws `normalizeStellarError(err)` (never mistakes a Horizon outage for a missing account!).<br>• On 200 OK: parses native `XLM` balance, matches `KES` balance line by `(asset_code === assetCode && (!issuerPublicKey || asset_issuer === issuerPublicKey))`, and returns `{ exists: true, hasKesTrustline, kesBalance, kesBalanceRaw, xlmBalance, xlmBalanceRaw, subentryCount: account.subentry_count, sequence: account.sequence }`. |
| `stellarHealthProbe` | `() => Promise<{ statusCode: number; latencyMs: number }>` | Queries `${horizonUrl}/ledgers?order=desc&limit=1` with `AbortSignal.timeout(5000)` and `cache: "no-store"`. Validates HTTP `200` + `_embedded.records[0].closed_at` freshness (`< 30_000` ms). Returns `statusCode: 503` if ledger is stale/malformed, `504` on timeout/fetch failure, and `latencyMs = Math.floor(performance.now() - startTime)`. |

**Gate 3A (Automated Verification — Zero DB Writes, Zero On-Chain Writes):**
1. `npx eslint src/lib/vendors/stellar.ts` → exit code `0`.
2. Targeted `tsc` compile check of `src/lib/vendors/stellar.ts` (and `src/lib/crypto.ts`).
3. Inline `npx tsx --env-file=.env -e ...` verifying:
   - Live `stellarHealthProbe()` against Testnet Horizon returns `statusCode === 200`, `latencyMs > 0`.
   - Live `inspectHorizonAccount(Keypair.random().publicKey())` returns `exists === false`, `kesBalance === 0`, `kesBalanceRaw === "0.0000000"`.
   - `formatStellarAmount` formats `5000 → "5000.0000000"`, `12.345 → "12.3450000"`, and rejects `0`, `-1`, `NaN`, `Infinity`, `0.00000001`.
   - `buildStellarMemo` & `clampStellarMemo` keep long ASCII strings and multi-byte UTF-8 emojis strictly `<= 28` bytes.
   - `withWalletSequenceLock` serializes 3 concurrent promises on Key A strictly `[1, 2, 3]`, runs Key B in parallel with Key A, and leaves `walletLocks.size === 0` after settlement.
   - `SignerCollector` rejects 0-op build, deduplicates repeated signer registration, attaches 1 signature for 1-source tx and 2 signatures for 2-source tx.
   - `extractFeeStroopsFromResultXdr` decodes synthetic v17 `TransactionResult` XDR (`300n` → `300`), and `normalizeStellarError` classifies `tx_bad_seq`, `op_underfunded` (`isSystemic: false`), and `tx_too_late` / HTTP `503` (`isSystemic: true`).

---

### Subphase 3B — Custodial Vault Bridge, `submitWithSequenceGuard`, & Account Lifecycle (`reconcileOrProvisionWallet` + `reclaimOrphanedStellarWallet`) (~200 LOC)

**Layer Boundary:** Connects the pure protocol layer to PostgreSQL (`prisma.systemWallet`, `prisma.custodialSecret` + `encryptStellarSecret`/`decryptStellarSecret`) and implements sequence-guarded multi-operation submission, 3-state idempotent provisioning, and compensating `AccountMerge` rollback.

| Exported Symbol | Type / Signature | Atomic Semantics & Invariants |
| :--- | :--- | :--- |
| `SystemWalletSlug` | `"KES_ISSUER" \| "EXTERNAL_LIQUIDITY" \| "BILLER_UTILITIES" \| "BILLER_AIRTIME"` | Strongly typed slugs matching `prisma/seed.ts` Phase 4. |
| `getSystemWalletPublicKey(slug)` | `(slug: SystemWalletSlug) => Promise<string>` | Queries `prisma.systemWallet.findUnique({ where: { slug } })`; throws an actionable error if missing (e.g., DB not yet seeded). |
| `getKesAsset()` | `() => Promise<Asset>` | Returns cached `globalForStellar.kesAssetCache`; otherwise resolves `KES_ISSUER` public key from `SystemWallet`, builds `new Asset(assetCode, issuerPub)`, and caches it on `globalThis`. |
| `loadCustodialKeypair(publicKey)` | `(publicKey: string) => Promise<Keypair>` | **The ONLY authorized reader of `CustodialSecret` in the entire codebase (Catch 5).** Queries `prisma.custodialSecret.findUnique({ where: { stellarPublicKey: publicKey } })`, decrypts via `decryptStellarSecret`, constructs `Keypair.fromSecret(seed)`, and asserts `kp.publicKey() === publicKey` before returning. |
| `getOnChainBalances(publicKey)` | `(publicKey: string) => Promise<OnChainBalanceSummary>` | Resolves `issuerPub = (await getKesAsset()).getIssuer()` and delegates to `inspectHorizonAccount(publicKey, issuerPub)`. Powers Phase 8's Developer On-Chain vs. PostgreSQL Balance Reconciliation panel. |
| `fundViaFriendbot(publicKey)` | `(publicKey: string) => Promise<void>` | Guarded to `network === "TESTNET"` (throws on MAINNET). Calls `horizonServer.friendbot(publicKey).call()`; gracefully tolerates already-funded accounts and throws a clear error on HTTP `429` rate limit. |
| `resolveMaxFeeStroops()` | `() => Promise<string>` *(internal/exported)* | Calls `horizonServer.fetchBaseFee()` with `min = 1000`, `max = 100_000`, `multiplier = 2`, fallback `"1000"` stroops—eliminates `tx_insufficient_fee` without risking runaway fees. |
| `submitWithSequenceGuard` | `(params: SequenceGuardedSubmitParams) => Promise<GuardedSubmitResult>` | Unified mutating submission engine used by **all 3** mutating operations:<br>1. Acquires `withWalletSequenceLock(envelopeSourcePublicKey, ...)`.<br>2. Attempts up to 2 tries (attempt 0 + 1 retry **ONLY** when `err.txResultCode === "tx_bad_seq"` after `350 + Math.floor(Math.random() * 150)` ms backoff).<br>3. On each attempt: resolves max fee, reloads fresh `horizonServer.loadAccount(envelopeSourcePublicKey)`, builds a fresh `SignerCollector`, invokes `await buildOperations(collector)`.<br>4. If `collector.operationCount === 0`, short-circuits with `{ submitted: false, txHash: null, ledger: null, feeStroops: 0, operationsSubmitted: 0, resultXdr: null }`.<br>5. Signs with `collector.buildAndSign()`, submits via `horizonServer.submitTransaction(tx)`, decodes `feeStroops = extractFeeStroopsFromResultXdr(res.result_xdr) ?? 0`, returns `{ submitted: true, txHash: res.hash, ledger: res.ledger, feeStroops, operationsSubmitted, resultXdr: res.result_xdr }`. |
| `reconcileOrProvisionWallet` | `(params: ReconcileWalletParams) => Promise<ReconcileWalletResult>` | 3-State Idempotent Provisioner (`publicKey`, `keypair`, `targetKesBalance`, `isIssuer?`, `memoText?`, `issuerOverride?`):<br>• Asserts `keypair.publicKey() === publicKey` and `targetKesBalance >= 0`.<br>• **Issuer path (`isIssuer: true`):** Checks `inspectHorizonAccount(publicKey)`; if `!exists`, calls `fundViaFriendbot(publicKey)` (never calls `changeTrust` on an issuer's own asset!).<br>• **Non-issuer path:** Resolves `issuerPub` + `issuerKeypair` + `kesAsset` (from `issuerOverride` or DB `KES_ISSUER`). Runs inside `submitWithSequenceGuard(issuerPub, issuerKeypair, ...)` inspecting live Horizon state inside the lock:<br>  1. If `!state.exists` → `collector.addOperation(Operation.createAccount({ destination: publicKey, startingBalance: STELLAR_BASE_RESERVE_XLM }))` *(issuer signs)*.<br>  2. If `!state.hasKesTrustline` → `collector.addOperation(Operation.changeTrust({ asset: kesAsset, source: publicKey }), keypair)` *(registers `keypair`!)*.<br>  3. Compute `delta = Number((targetKesBalance - state.kesBalance).toFixed(7))`; if `delta >= 0.0000001` → `collector.addOperation(Operation.payment({ destination: publicKey, asset: kesAsset, amount: formatStellarAmount(delta) }))` *(issuer signs ONLY)*.<br>• Returns `{ action: "ALREADY_FUNDED" \| "FRIENDBOT_FUNDED" \| "PROVISIONED" \| "TOPPED_UP", txHash, ledger, feeStroops, operationsSubmitted, explorerUrl }`. |
| `reclaimOrphanedStellarWallet` | `(orphanKeypair: Keypair, options?: ReclaimOptions) => Promise<ReclaimWalletResult>` | Two-Way Compensating Rollback (Catch 8):<br>• Resolves `issuerPub` + `issuerKeypair` + `kesAsset`.<br>• Runs inside `submitWithSequenceGuard(issuerPub, issuerKeypair, ...)` (single lock on `KES_ISSUER`, zero deadlock):<br>  1. Calls `inspectHorizonAccount(orphanPub, issuerPub)` inside the lock.<br>  2. If `!state.exists` → returns `{ reclaimed: true, status: "NOT_FOUND_ON_CHAIN", txHash: null }`.<br>  3. If `state.kesBalance > 0` → `Operation.payment({ destination: issuerPub, asset: kesAsset, amount: state.kesBalanceRaw, source: orphanPub })` *(exact `kesBalanceRaw` string!)* with `orphanKeypair`.<br>  4. If `state.hasKesTrustline` → `Operation.changeTrust({ asset: kesAsset, limit: "0", source: orphanPub })` with `orphanKeypair`.<br>  5. `Operation.accountMerge({ destination: issuerPub, source: orphanPub })` with `orphanKeypair` (returns 100% of `3.0 XLM` base reserve to `KES_ISSUER`).<br>• **Dead-letter fallback (`catch`):** If Horizon fails during reclaim (and `persistDeadLetterOnFailure !== false`), executes `prisma.custodialSecret.upsert({ where: { stellarPublicKey: orphanPub }, update: {}, create: { stellarPublicKey: orphanPub, secretKeyEncrypted: encryptStellarSecret(orphanKeypair.secret()), ownerType: "ORPHAN_RECLAIM" } })` so a funded private key is never lost from server memory. |

**Gate 3B (Automated Verification — Live Ephemeral Testnet Proof, Zero DB Pollution):**
1. `npx eslint src/lib/vendors/stellar.ts` → exit code `0`.
2. Retry mechanics unit test: confirm `submitWithSequenceGuard` retries once on `tx_bad_seq` and does **not** retry on `op_underfunded`.
3. Live Stellar Testnet ephemeral lifecycle test (`npx tsx --env-file=.env -e ...` with `issuerOverride`, `persistDeadLetterOnFailure: false`, touching **0** PostgreSQL tables):
   - Generate ephemeral `issuerKp` & `memberKp`; fund `issuerKp` via `reconcileOrProvisionWallet({ ..., isIssuer: true })`.
   - Call `reconcileOrProvisionWallet` on `memberKp` with `targetKesBalance: 0` → assert `operationsSubmitted === 2` (`createAccount` + `changeTrust`), `exists === true`, `hasKesTrustline === true`, `kesBalance === 0`, `feeStroops >= 200`.
   - Call `reconcileOrProvisionWallet` on the **same** `memberKp` with `targetKesBalance: 5000` → assert `operationsSubmitted === 1` (`payment` only, signed **only** by `issuerKp` — zero `tx_bad_auth_extra`!), `kesBalance === 5000`.
   - Call `reconcileOrProvisionWallet` a **third** time with `targetKesBalance: 5000` → assert `action === "ALREADY_FUNDED"`, `operationsSubmitted === 0`, `txHash === null` (idempotent short-circuit!).
   - Call `reclaimOrphanedStellarWallet(memberKp, { issuerOverride, persistDeadLetterOnFailure: false })` → assert `reclaimed === true`, `txHash` is 64-char hex, and `inspectHorizonAccount(memberKp.publicKey()).exists === false` (100% reserve & KES reclaimed!).

---

### Subphase 3C — Runtime Settlement Engine (`executeStellarSettlement`) & ITSM Diagnostic Bridge (`logStellarFailureTelemetry`) (~120 LOC)

**Layer Boundary:** The primary business settlement API called by every Phase 6 financial/utility route and Phase 7's real Horizon XDR failure simulator, plus a reusable non-throwing ITSM diagnostic logger so Phase 6 routes don't duplicate `WebhookLog` / systemic `Ticket` creation boilerplate.

| Exported Symbol | Type / Signature | Atomic Semantics & Invariants |
| :--- | :--- | :--- |
| `executeStellarSettlement` | `(params: StellarSettlementParams) => Promise<StellarSettlementResult>` | Params: `{ fromPublicKey, toPublicKey, amount, memoText, fromKeypairOverride?, assetOverride? }`.<br>1. Validates `StrKey.isValidEd25519PublicKey(fromPublicKey)`, `StrKey.isValidEd25519PublicKey(toPublicKey)`, `fromPublicKey !== toPublicKey`, `amountFormatted = formatStellarAmount(amount)`, `memo = clampStellarMemo(memoText)`.<br>2. Resolves `sourceKeypair = fromKeypairOverride ?? await loadCustodialKeypair(fromPublicKey)` and `asset = assetOverride ?? await getKesAsset()`.<br>3. Submits 1 `Operation.payment({ destination: toPublicKey, asset, amount: amountFormatted })` via `submitWithSequenceGuard(fromPublicKey, sourceKeypair, ...)`.<br>4. Returns `{ txHash, ledger, feeStroops, memo, fromPublicKey, toPublicKey, assetCode: asset.getCode(), amountFormatted, resultXdr, explorerUrl: getExplorerTxUrl(txHash) }`.<br>5. On any Horizon/network failure, throws `StellarSettlementError` (with `txResultCode`, `opResultCodes`, `resultXdr`, `httpStatus`, `isSystemic`). |
| `logStellarFailureTelemetry` | `(params: StellarFailureTelemetryParams) => Promise<void>` | Params: `{ error: StellarSettlementError; saccoId: string; targetEndpoint: string; memo?: string; fromPublicKey?: string; toPublicKey?: string; amount?: number }`.<br>1. **Never throws** (wrapped in `try/catch` logging to `console.error` so telemetry failure can never mask a financial compensating rollback!).<br>2. Looks up `vendor = await prisma.vendor.findUnique({ where: { slug: "stellar-horizon" } })`; if absent, exits cleanly.<br>3. Creates tenant-scoped `prisma.webhookLog` (`vendorId: vendor.id`, `saccoId`, `eventType: error.txResultCode`, `targetEndpoint`, `errorMessage: error.message`, `statusCode: String(error.httpStatus ?? 500)`, `payload: { txResultCode, opResultCodes, resultXdr, memo, fromPublicKey, toPublicKey, amount, isSystemic }`).<br>4. If `error.isSystemic === true`: checks for an existing `OPEN` ticket (`where: { vendorId: vendor.id, saccoId, status: "OPEN" }`); if none exists, creates a 1-hour SLA `CRITICAL` `Ticket` (`saccoId`, `vendorId: vendor.id`, `source: "SYSTEM"`, `severity: "CRITICAL"`, `status: "OPEN"`, `slaBreachAt: new Date(Date.now() + 60 * 60 * 1000)`). |

**Gate 3C (Automated Verification — Live Ephemeral Testnet Settlement + Concurrency + XDR Failure Proof):**
1. `npx eslint src/lib/vendors/stellar.ts` → exit code `0`.
2. Live Stellar Testnet ephemeral settlement suite (`npx tsx --env-file=.env -e ...`, 0 DB writes):
   - Provision ephemeral `issuer`, `alice` (`1000 KES`), and `bob` (`0 KES`).
   - Run `executeStellarSettlement({ fromPublicKey: alice, toPublicKey: bob, amount: 250.5, memoText: "P2P-TEST-001", ... })` → verify 64-char hex `txHash`, positive `ledger`, `feeStroops >= 100`, `alice` balance `749.5`, `bob` balance `250.5`, and valid `explorerUrl`.
   - Run **2 concurrent** `executeStellarSettlement` calls from `alice` → `bob` (`100 KES` + `50 KES`) via `Promise.all([...])` → verify **both succeed with zero `tx_bad_seq`**, leaving `alice = 599.5 KES` and `bob = 400.5 KES`.
   - Run intentional over-balance settlement (`alice` → `bob`, `99_999_999 KES`) → assert throws `StellarSettlementError` with `txResultCode === "tx_failed"`, `opResultCodes.includes("op_underfunded")`, `isSystemic === false`, and non-empty base64 `resultXdr`.
   - Reclaim both `alice` and `bob` via `reclaimOrphanedStellarWallet` and assert both return `exists === false`.

---

## 4. Downstream Phase 4–8 Consumer Contract Matrix

This matrix guarantees that once Subphases 3A → 3B → 3C finish, **every downstream phase has 100% of the Stellar primitives it requires with zero rework**:

| Downstream Phase | Consuming File(s) | Exports Used From `src/lib/vendors/stellar.ts` |
| :--- | :--- | :--- |
| **Phase 4** | `prisma/seed.ts` | `clearKesAssetCache`, `reconcileOrProvisionWallet`, `reclaimOrphanedStellarWallet`, `inspectHorizonAccount`, `getExplorerAccountUrl` |
| **Phase 5** | `src/app/api/auth/signup/route.ts`, `ensureMemberOnChainWallet` | `reconcileOrProvisionWallet`, `reclaimOrphanedStellarWallet`, `buildStellarMemo`, `StellarSettlementError` |
| **Phase 6** | `transactions/[type]`, `transfer`, `buy_shares`, `utilities/p2p`, `paybill`, `airtime`, `loans/guarantors/[id]`, `repay-guarantee/[id]`, `admin/members/[id]/refund` | `executeStellarSettlement`, `getSystemWalletPublicKey`, `buildStellarMemo`, `StellarSettlementError`, `logStellarFailureTelemetry` |
| **Phase 7** | `api/cron/telemetry/route.ts`, `api/webhooks/stellar/route.ts`, `api/debug/simulate-failure/route.ts` | `stellarHealthProbe`, `executeStellarSettlement`, `StellarSettlementError`, `logStellarFailureTelemetry`, `getExplorerTxUrl` |
| **Phase 8** | Developer Incident Balance Reconciliation Card, Member Profile & Ledger | `getOnChainBalances`, `getExplorerTxUrl`, `getExplorerAccountUrl` |

---

## 5. Execution Protocol (Awaiting Your Signal)

We will execute Phase 3 strictly one subphase at a time, stopping after each verification gate for confirmation:

1. **Signal `"execute 3A"`** → Create `src/lib/vendors/stellar.ts` (Pure Protocol Core, Singletons, Locks, `SignerCollector`, Error Taxonomy, `inspectHorizonAccount`, `stellarHealthProbe`) → Pass **Gate 3A**.
2. **Signal `"execute 3B"`** → Extend `src/lib/vendors/stellar.ts` (Vault Bridge, `submitWithSequenceGuard`, `reconcileOrProvisionWallet`, `reclaimOrphanedStellarWallet`) → Pass **Gate 3B** (live ephemeral Testnet lifecycle proof).
3. **Signal `"execute 3C"`** → Finalize `src/lib/vendors/stellar.ts` (`executeStellarSettlement`, `logStellarFailureTelemetry`) → Pass **Gate 3C** (live ephemeral Testnet payment, concurrency, and `op_underfunded` XDR proof).

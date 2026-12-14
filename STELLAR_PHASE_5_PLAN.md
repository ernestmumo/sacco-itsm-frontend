# SACCO Connect: Phase 5 Atomic Blueprint — Multi-SACCO Auth, Tenant Firewall & Compensated Custodial Signup (`STELLAR_PHASE_5_PLAN.md`)

> **Scope:** Phase 5 ONLY — Multi-Tenant Authentication, `src/lib/tenant.ts`, `src/proxy.ts`, Portal Defense-in-Depth, `src/lib/member-wallet.ts`, Public SACCO Selector, and Two-Way Compensated Custodial Signup  
> **Parent Blueprint:** `STELLAR_MIGRATION_PLAN_V2.md`  
> **Status:** Planning Complete — Awaiting User Signal Before Executing Subphase 5A  
> **Prerequisites Completed:** Phase 1 (`src/lib/crypto.ts`, `.env`), Phase 2 (`prisma/schema.prisma`), Phase 3 (`src/lib/vendors/stellar.ts`), & Phase 4 (`prisma/seed.ts` — 2 live SACCOs, 8 live Testnet wallets)  
> **Verified Live Against:** Full `src/` & `prisma/` codebase, Next.js `16.3.8` bundled `proxy.md` docs, NextAuth `4.24.15`, Prisma `5.21.0`, and `@stellar/stellar-sdk@17.5.0`

---

## 1. Why Split Phase 5 Into **3 Atomic Subphases (5A → 5B → 5C)**?

Splitting Phase 5 into **three cleanly isolated blast radii** prevents NextAuth cookie/JWT/proxy bugs from colliding with Stellar Horizon onboarding bugs or React form state bugs:

1. **Subphase 5A — Pure Auth, Tenant Context, Proxy Firewall & Legacy Security Cleanup (Zero Stellar Calls):**
   - Upgrades NextAuth types, JWT/session callbacks, centralized `src/lib/tenant.ts`, Next.js 16 `src/proxy.ts`, all 3 portal layouts, `/api/public/get-role`, and `/login`, while retiring unauthenticated legacy bypass endpoints (`api/auth/login`, `api/debug`, hardcoded `"Alice Admin"` in `api/user/preferences`).
   - Completely verifiable against PostgreSQL + all 6 seeded Akiba & Stima accounts from Phase 4 without touching Stellar Horizon.
2. **Subphase 5B — Custodial Wallet Guard & 4-Step Compensated Signup Backend (Live Stellar Testnet, Zero UI Files):**
   - Introduces `GET /api/public/saccos`, dedicated `src/lib/member-wallet.ts` (`ensureMemberOnChainWallet` with `globalThis` concurrency lock), and `POST /api/auth/signup` with full Catch-8 `AccountMerge` rollback.
   - Fully verified headlessly against live Stellar Testnet + PostgreSQL (including proving **zero `KES_ISSUER` sequence increment** on duplicate-phone `409` rejection and concurrent `ensureMemberOnChainWallet` lock safety), followed by clean `accountMerge` + DB teardown before any UI file changes.
3. **Subphase 5C — Signup UI & Member Portal Entry Wiring (2 Frontend/Page Files):**
   - Wires the SACCO dropdown and provisioning UX into `/signup` and replaces the legacy off-chain dummy wallet auto-creator in `/member/page.tsx` with `requireTenantPageSession("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)`.

```mermaid
flowchart TD
    P5A["Subphase 5A: Auth, Tenant Guard, Proxy & Security Cleanup\nnext-auth.d.ts, auth.ts, tenant.ts, proxy.ts, 3 layouts, get-role, login, retire bypasses"]
    G5A{"Gate 5A\nESLint + tsc + programmatic authorize/jwt/session\nfor all 6 Akiba & Stima accounts + stale-JWT rejection"}
    P5B["Subphase 5B: Public SACCO API, member-wallet.ts & 4-Step Signup\n/api/public/saccos, src/lib/member-wallet.ts, /api/auth/signup"]
    G5B{"Gate 5B\nESLint + tsc + Live Testnet: 409 zero-spend proof,\nnew signup 3 XLM + 5000 KES, concurrent lazy-guard, clean teardown"}
    P5C["Subphase 5C: Signup UI & Member Entry Wiring\n(auth)/signup/page.tsx + (member)/member/page.tsx"]
    G5C{"Gate 5C\nESLint + tsc on both UI files + verify dummy wallet fallback removed"}
    P6["Ready for Phase 6: Multi-Tenant Stellar Financial & Utility Routes"]

    P5A --> G5A --> P5B --> G5B --> P5C --> G5C --> P6
```

---

## 2. Nine Forensic Codebase Catches Incorporated Into Phase 5

Every catch below was verified directly in `src/` and Next.js `16.3.8` docs:

1. **Catch 1 — Dead Passwordless Login Endpoint (`src/app/api/auth/login/route.ts`):** Accepts `{ email }` with zero password check and returns the full `prisma.user` record **including `user.password` bcrypt hash**. Zero callers exist in `src/` → **delete in 5A**.
2. **Catch 2 — Unauthenticated Cross-SACCO Debug Dump (`src/app/api/debug/route.ts`) & Hardcoded `"Alice Admin"` (`src/app/api/user/preferences/route.ts`):** `GET /api/debug` has zero callers and dumps all tickets/developers across all SACCOs → **delete in 5A** *(retaining `api/debug/simulate-failure/route.ts` for Phase 7)*. `api/user/preferences/route.ts` has hardcoded `name: "Alice Admin"` and returns `password` → **seal with `getTenantContext("ADMIN")` + safe `select` in 5A**.
3. **Catch 3 — Stale Pre-Phase-5 JWT Cookie Loop + Next.js 16 `proxy` Export (`src/proxy.ts`):**
   - `proxy.ts` currently checks `!token || token.role !== "<ROLE>"` without checking `!token.saccoId`. Any browser holding a pre-Phase-5 cookie would bypass `proxy.ts` and crash downstream. **Fix:** Require `!token || token.role !== "<ROLE>" || !token.saccoId` on all 3 role checks.
   - Add `/members` & `/developers` to `isAdminRoute` and `"/members/:path*"`, `"/developers/:path*"` to `config.matcher`.
   - Rename `export default async function middleware` → `export default async function proxy` per Next.js `16.3.8`'s `proxy.md` spec.
4. **Catch 4 — Missing Server-Side Defense-in-Depth in Developer & Member Portal Layouts:**
   - `(dashboard)/layout.tsx` checks `adminAuthOptions`, whereas `(developer)/layout.tsx` and `(member)/layout.tsx` have **zero** server-side session checks.
   - **Fix in 5A:** Enforce `await requireTenantPageSession("ADMIN" | "DEVELOPER" | "MEMBER")` in all 3 portal layouts (none of which wrap `(auth)/login` or `(auth)/signup`).
5. **Catch 5 — Hidden Login Flow Quirks (`api/public/get-role/route.ts` & `(auth)/login/page.tsx`):**
   - `/login` authenticates by calling `POST /api/public/get-role` → `${basePath}/csrf` → `${basePath}/callback/credentials` (not `next-auth/react`'s `signIn()`).
   - Normalize `email.trim().toLowerCase()` identically across `get-role`, `auth.ts`, and `signup`.
   - Check `user.sacco.isActive` in `get-role` (and in `auth.ts`'s `authorize`), parse NextAuth v4's `{ url: "...?error=..." }` response properly in `login/page.tsx`, handle `?success=account_created` from `/signup` redirect with a clear green banner/toast, and wire the dead `SHOW`/`HIDE` password toggle.
6. **Catch 6 — Live DB Tenant & Revocation Verification in `src/lib/tenant.ts`:**
   - Rather than blindly trusting a 24-hour JWT's `saccoId`, `getTenantContext(role)` executes **one indexed primary-key lookup** (`prisma.user.findUnique({ where: { id: session.user.id }, select: { ..., sacco: { select: { id, name, slug, stellarPublicKey, isActive } } } })`), simultaneously fetching the live `treasuryPublicKey` (`sacco.stellarPublicKey`) and immediately revoking access if a SACCO is deactivated or a user's role/tenant changed.
7. **Catch 7 — Concurrency Race & Dedicated Module for `ensureMemberOnChainWallet(userId)`:**
   - Placed in dedicated **`src/lib/member-wallet.ts`** (keeping `tenant.ts` auth-only and `stellar.ts` protocol-only).
   - Uses an HMR-safe `globalThis` per-`userId` promise lock (`memberWalletLocks`) + in-lock DB re-read + conditional `where: { userId, stellarPublicKey: null }` atomic commit (`prisma.$transaction([CustodialSecret.create, MemberWallet.update])`) + `reclaimOrphanedStellarWallet(kp)` rollback if the DB commit fails or loses a multi-worker race—preventing double-tab / React StrictMode duplicate Horizon accounts!
8. **Catch 8 — Strict Input Validation, Full Provenance & `P2002` `409` Handling in `POST /api/auth/signup`:**
   - Enforce `email.trim().toLowerCase()`, `phoneNumber.trim()`, strict Kenyan E.164 regex `/^\+254[17]\d{8}$/`, password length `>= 8`, and active `Sacco` lookup before touching Horizon.
   - Pre-flight check **both** `email` and `phoneNumber` (`OR: [{ email }, { phoneNumber }]`) returning `409 Conflict` with specific field message and **zero Horizon spend**.
   - Stamp `fromPublicKey: issuerPublicKey`, `toPublicKey: kp.publicKey()`, `assetCode: "KES"`, `feeStroops: reconcile.feeStroops`, `stellarTxHash`, `stellarLedger`, and `stellarMemo: "GENESIS-FOSA"` on the genesis `DEPOSIT` `Transaction`.
   - On post-Horizon DB failure (`catch`), immediately run `await reclaimOrphanedStellarWallet(kp)` and return `409 Conflict` if `PrismaClientKnownRequestError.code === "P2002"`.
9. **Catch 9 — Legacy Off-Chain Dummy Wallet Creator in `(member)/member/page.tsx` (L22–35):**
   - Currently auto-creates an off-chain dummy `MemberWallet` (`stellarPublicKey: null`) if missing. Subphase 5C replaces it cleanly with `requireTenantPageSession("MEMBER")` + `ensureMemberOnChainWallet(tenant.userId)`.

---

## 3. Atomic Subphase Specifications

### Subphase 5A — Multi-Tenant Auth Core, `src/lib/tenant.ts`, `src/proxy.ts`, Portal Layouts & Legacy Security Cleanup

**Zero Stellar Horizon calls.**

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/types/next-auth.d.ts` | Modify | Extend `Session["user"]`, `User`, and `JWT` with `id: string`, `role: "ADMIN" \| "DEVELOPER" \| "MEMBER"`, `phoneNumber?: string \| null`, `saccoId: string`, `saccoSlug: string`, `saccoName: string`. |
| `src/lib/auth.ts` | Modify | • Normalize `const email = credentials.email.trim().toLowerCase()`.<br>• Query `prisma.user.findUnique({ where: { email }, include: { sacco: true } })`.<br>• Verify password via `bcrypt.compare`, verify `user.role === targetRole`, and verify `user.sacco?.isActive` (throwing `"Your SACCO workspace is inactive. Contact platform support."` if inactive).<br>• Return `{ id, name, email, role, phoneNumber, saccoId: user.saccoId, saccoSlug: user.sacco.slug, saccoName: user.sacco.name }`.<br>• Propagate `saccoId`, `saccoSlug`, `saccoName`, `phoneNumber`, `role`, `id`, `name` in `callbacks.jwt` and `callbacks.session` (with zero `as any` casts!). |
| `src/lib/tenant.ts` | **Create** | Export:<br>• `TenantRole = "ADMIN" \| "DEVELOPER" \| "MEMBER"`<br>• `TenantContext` (`userId`, `email`, `name`, `phoneNumber`, `role`, `saccoId`, `saccoName`, `saccoSlug`, `treasuryPublicKey`)<br>• `TenantUnauthorizedError extends Error` (`statusCode: 401 \| 403`)<br>• `getAuthOptionsForRole(role: TenantRole)`<br>• `getTenantContext(requiredRole: TenantRole): Promise<TenantContext>` — reads `getServerSession(options)`, validates `session?.user?.id`, `session.user.role === requiredRole`, `session.user.saccoId`, performs single indexed DB lookup on `prisma.user` + `sacco` (`isActive === true`), verifies DB role & `saccoId` match session, returns live `TenantContext` with `treasuryPublicKey: user.sacco.stellarPublicKey`.<br>• `requireTenantPageSession(requiredRole: TenantRole): Promise<TenantContext>` — calls `getTenantContext`, catching `TenantUnauthorizedError` and invoking `redirect("/login?error=unauthorized_admin" \| "unauthorized_dev" \| "/login")`.<br>• `toTenantErrorResponse(error: unknown): NextResponse \| null` — returns `NextResponse.json({ error: error.message }, { status: error.statusCode })` if `error instanceof TenantUnauthorizedError`, else `null`. |
| `src/proxy.ts` | Modify | • Rename `export default async function middleware` → `export default async function proxy`.<br>• Add `path.startsWith("/members") \|\| path.startsWith("/developers")` to `isAdminRoute` and `"/members/:path*"`, `"/developers/:path*"` to `config.matcher`.<br>• Require `!token \|\| token.role !== "<ROLE>" \|\| typeof token.saccoId !== "string" \|\| !token.saccoId` across all 3 firewalls so pre-Phase-5 stale cookies are cleanly rejected to `/login`. |
| `src/app/(dashboard)/layout.tsx` | Modify | Replace manual `getServerSession(adminAuthOptions)` with `await requireTenantPageSession("ADMIN")`. |
| `src/app/(developer)/layout.tsx` | Modify | Convert to `async function DeveloperLayout` and add `await requireTenantPageSession("DEVELOPER")` at the top. |
| `src/app/(member)/layout.tsx` | Modify | Convert to `async function MemberLayout` and add `await requireTenantPageSession("MEMBER")` at the top. |
| `src/app/api/public/get-role/route.ts` | Modify | Normalize `email.trim().toLowerCase()`, include `sacco: { select: { isActive: true } }`, return `403` (`"Your SACCO workspace is inactive."`) if `!user.sacco?.isActive`, and return `{ role: user.role }` on success. |
| `src/app/(auth)/login/page.tsx` | Modify | • Handle `?success=account_created` query param with a clear success banner/toast and strip query param via `router.replace("/login")`.<br>• Parse NextAuth v4's `data.url` error query param (`new URL(data.url, window.location.origin).searchParams.get("error")`) when `loginRes` fails or `data.url` contains `?error=`, so custom `authorize()` messages (like inactive SACCO) display cleanly.<br>• Wire `showPassword` state to the `SHOW`/`HIDE` button and remove unused imports (`signIn`, `getSession`). |
| `src/app/api/auth/login/route.ts` | **Delete** | Remove unauthenticated legacy passwordless login endpoint that exposed `user.password` hashes. |
| `src/app/api/debug/route.ts` | **Delete** | Remove unauthenticated cross-SACCO ticket/developer dump endpoint. |
| `src/app/api/user/preferences/route.ts` | Modify | Replace hardcoded `"Alice Admin"` with `getTenantContext("ADMIN")` + `toTenantErrorResponse(err)`, updating/reading `where: { id: tenant.userId }` with an explicit `select` excluding `password`. |

**Gate 5A (Automated Verification — Zero Stellar Calls):**
1. `npx eslint` across all modified/created 5A files → exit code `0`.
2. `npx tsc --noEmit` filtered to all modified/created 5A files → **zero TypeScript errors** in any 5A file.
3. Inline `npx tsx --env-file=.env -e ...` programmatic verification against live Phase 4 PostgreSQL:
   - Invokes `adminAuthOptions`, `devAuthOptions`, and `memberAuthOptions` Credentials `authorize()` + `jwt()` + `session()` callbacks across **all 6 seeded accounts**:
     - Akiba: `admin@akibasacco.co.ke`, `bob@akibasacco.co.ke`, `john@akibasacco.co.ke` → assert `saccoSlug === "akiba-smart-sacco"`, `saccoName === "Akiba Smart SACCO"`, exact `saccoId`.
     - Stima: `admin@stimasacco.co.ke`, `alice@stimasacco.co.ke`, `mary@stimasacco.co.ke` → assert `saccoSlug === "stima-yetu-sacco"`, `saccoName === "Stima Yetu SACCO"`, distinct `saccoId !== akiba.id`.
   - Verifies **case-insensitive email** login (`ADMIN@AkibaSacco.co.ke`) succeeds.
   - Verifies **cross-role rejection** (e.g., `john@akibasacco.co.ke` against `adminAuthOptions` throws `Unauthorized`).
   - Verifies **wrong password rejection** throws `Invalid email or password`.
   - Verifies **inactive SACCO rejection** (temporarily toggling a test/rollback or validating `isActive` check via a short-lived inactive SACCO row cleaned up in `finally`) throws `"Your SACCO workspace is inactive"`.
   - Verifies `src/app/api/auth/login/route.ts` and `src/app/api/debug/route.ts` no longer exist.
   - Prints `ALL_GATE_5A_ASSERTIONS_PASSED`.

---

### Subphase 5B — Public SACCO Selector API, `src/lib/member-wallet.ts` & Two-Way Compensated Signup Backend

**Live Stellar Testnet + PostgreSQL backend layer (Zero React UI changes).**

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/api/public/saccos/route.ts` | **Create** | `export const dynamic = "force-dynamic";`<br>`GET`: returns `{ saccos }` via `prisma.sacco.findMany({ where: { isActive: true }, select: { id: true, name: true, slug: true }, orderBy: { name: "asc" } })` — never exposes `stellarPublicKey` or any internal fields. |
| `src/lib/member-wallet.ts` | **Create** | Export `ensureMemberOnChainWallet(userId: string): Promise<MemberWalletWithStellar>` (with `globalThis` per-`userId` lock `memberWalletLocks` matching `walletLocks`):<br>1. Inside per-`userId` lock, loads `user` (`role: "MEMBER"`, `saccoId`) + `memberWallet`.<br>2. If `memberWallet?.stellarPublicKey && memberWallet.stellarAccountActive`: fast-path return immediately (0 Horizon calls!).<br>3. If `memberWallet?.stellarPublicKey` exists but `!stellarAccountActive`: loads keypair via `loadCustodialKeypair`, reconciles via `reconcileOrProvisionWallet`, sets `stellarAccountActive: true`, returns wallet.<br>4. If `memberWallet` is missing OR `stellarPublicKey === null`:<br>   - Determines target on-chain FOSA balance (`existingWallet ? existingWallet.withdrawableBalance : 5000.0`).<br>   - Generates `const kp = Keypair.random()` in RAM and calls `reconcileOrProvisionWallet({ publicKey: kp.publicKey(), keypair: kp, targetKesBalance, memoText: buildStellarMemo("LAZY-WAL", userId.slice(0, 8)) })` on Horizon **FIRST** (zero DB writes yet!).<br>   - Executes single atomic `prisma.$transaction`: creates `CustodialSecret` (`ownerType: "MEMBER"`), then either creates `MemberWallet` (if missing) or conditionally updates `prisma.memberWallet.updateMany({ where: { userId, stellarPublicKey: null }, data: { stellarPublicKey: kp.publicKey(), stellarAccountActive: true } })` — throwing `WALLET_ALREADY_PROVISIONED_RACE` if `count === 0`!<br>   - In `catch (dbError)`: calls `await reclaimOrphanedStellarWallet(kp)`. If the race error fired, re-fetches and returns the winning wallet cleanly; otherwise rethrows! |
| `src/app/api/auth/signup/route.ts` | Modify | Strict **4-Step Catch-8 Write Order**:<br>**Step 1 — Pre-Flight Validation (Zero Writes, Zero Horizon):**<br>• Parse `{ name, email, password, phoneNumber, saccoId }`.<br>• Normalize `cleanName = name.trim()`, `cleanEmail = email.trim().toLowerCase()`, `cleanPhone = phoneNumber.trim()`.<br>• Validate required fields, `password.length >= 8`, strict Kenyan phone regex `/^\+254[17]\d{8}$/`, and `saccoId`.<br>• Verify active SACCO: `prisma.sacco.findFirst({ where: { id: saccoId, isActive: true }, select: { id: true, name: true, slug: true } })` (`400` if invalid/inactive).<br>• Check **both** unique constraints: `prisma.user.findFirst({ where: { OR: [{ email: cleanEmail }, { phoneNumber: cleanPhone }] }, select: { email: true, phoneNumber: true } })` → return `409 Conflict` with specific field error (`"An account with this email already exists"` / `"An account with this phone number already exists"`) **before touching Horizon**!<br>• Hash password via `bcrypt.hash(password, 10)` and resolve `issuerPublicKey = await getSystemWalletPublicKey("KES_ISSUER")`.<br>**Step 2 — In-Memory On-Chain Provisioning (Zero DB Writes Yet):**<br>• Generate `const kp = Keypair.random()` in RAM.<br>• Call `const reconcile = await reconcileOrProvisionWallet({ publicKey: kp.publicKey(), keypair: kp, targetKesBalance: 5000, memoText: buildStellarMemo("GENESIS", cleanEmail.split("@")[0]) })`.<br>• If Horizon fails/times out here → return `503` (PostgreSQL remains 100% untouched; zero orphaned `CustodialSecret` rows!).<br>**Step 3 — Atomic 4-Row PostgreSQL Commit (`prisma.$transaction`):**<br>• `CustodialSecret.create` (`stellarPublicKey: kp.publicKey()`, `secretKeyEncrypted: encryptStellarSecret(kp.secret())`, `ownerType: "MEMBER"`)<br>• `User.create` (`name: cleanName`, `email: cleanEmail`, `password: hashedPassword`, `phoneNumber: cleanPhone`, `role: "MEMBER"`, `saccoId: sacco.id`)<br>• `MemberWallet.create` (`userId`, `stellarPublicKey: kp.publicKey()`, `stellarAccountActive: true`, `withdrawableBalance: 5000.0`, `depositsBalance: 0.0`, `shareCapitalBalance: 1000.0`, `dividendPreference: "PAYOUT_STELLAR"`)<br>• Genesis `Transaction.create` (`userId`, `saccoId: sacco.id`, `type: "DEPOSIT"`, `amount: 5000.0`, `status: "COMPLETED"`, `stellarTxHash: reconcile.txHash`, `stellarLedger: reconcile.ledger`, `stellarMemo: "GENESIS-FOSA"`, `fromPublicKey: issuerPublicKey`, `toPublicKey: kp.publicKey()`, `assetCode: "KES"`, `feeStroops: reconcile.feeStroops`, `metadata: { bucket: "FOSA", source: "STELLAR_GENESIS_SIGNUP" }`)<br>**Step 4 — Post-Horizon DB Failure Compensation (`catch (dbError)`):**<br>• Immediately run `await reclaimOrphanedStellarWallet(kp)` (returns `5,000 KES`, closes trustline, `accountMerge`s `3.0 XLM` back to `KES_ISSUER`, with `ORPHAN_RECLAIM` dead-letter safety net).<br>• If `dbError instanceof Prisma.PrismaClientKnownRequestError && dbError.code === "P2002"` → return `409 Conflict` (`"An account with this email or phone number already exists"`).<br>• Return `201 Created` with safe user + public wallet summary (`id`, `name`, `email`, `role`, `saccoId`, `saccoName`, `stellarPublicKey`, `genesisTxHash`, `explorerUrl` — **never** `password` or `secretKeyEncrypted`!). |

**Gate 5B (Automated Verification — Live Stellar Testnet + Clean Teardown):**
1. `npx eslint src/app/api/public/saccos/route.ts src/lib/member-wallet.ts src/app/api/auth/signup/route.ts` → exit code `0`.
2. `npx tsc --noEmit` filtered to those 3 files → **zero TypeScript errors**.
3. Inline `npx tsx --env-file=.env -e ...` live integration suite:
   - Calls `GET /api/public/saccos` handler → asserts `200`, returns both `Akiba Smart SACCO` and `Stima Yetu SACCO`, and exposes no `stellarPublicKey`.
   - Records `KES_ISSUER` on-chain `sequence` via `inspectHorizonAccount(issuerPub)`.
   - Calls `POST /api/auth/signup` with duplicate phone (`+254712345601`) and duplicate email (`john@akibasacco.co.ke`) and malformed phone (`+254ABCDEFGHI`) → asserts `409`, `409`, `400`, and asserts **`KES_ISSUER` on-chain `sequence` is 100% UNCHANGED** (mathematical proof of zero Horizon spend!).
   - Calls `POST /api/auth/signup` for a brand-new synthetic member under `Akiba Smart SACCO` → asserts `201`, response contains valid `G...` `stellarPublicKey` + 64-char `genesisTxHash`, zero secret fields returned, DB has `CustodialSecret` + `User` + `MemberWallet` + genesis `Transaction`, and live `getOnChainBalances(stellarPublicKey)` confirms `xlmBalance >= 2.99`, `hasKesTrustline === true`, `kesBalance === 5000`!
   - Tests `ensureMemberOnChainWallet(userId)` on a synthetic legacy user whose `MemberWallet.stellarPublicKey` is `null` by invoking **2 concurrent `Promise.all([ensureMemberOnChainWallet(id), ensureMemberOnChainWallet(id)])`** calls → asserts both resolve to the **exact same `stellarPublicKey`**, live on-chain balance matches `withdrawableBalance`, and only 1 `CustodialSecret` row was created!
   - **Clean Teardown (`finally`):** Reclaims both synthetic test wallets via `reclaimOrphanedStellarWallet` (`exists === false`), deletes synthetic `CustodialSecret` and `User` rows (cascading `MemberWallet` + `Transaction`), and asserts DB counts return to exact Phase 4 baseline (`user === 6`, `custodialSecret === 8`, `transaction === 2`).
   - Prints `ALL_GATE_5B_ASSERTIONS_PASSED`.

---

### Subphase 5C — Signup UI & Member Portal Entry Wiring

**2 frontend/page files only.**

| File | Action | Exact Atomic Changes |
| :--- | :--- | :--- |
| `src/app/(auth)/signup/page.tsx` | Modify | • Fetch active SACCOs from `GET /api/public/saccos` on mount (with `loadingSaccos` & error state, auto-selecting the first active SACCO or letting user choose).<br>• Add a styled **"Select Your SACCO"** `<select>` dropdown above Full Name matching the existing glassmorphism/monospace theme.<br>• Send `{ name, email, password, phoneNumber, saccoId }` to `POST /api/auth/signup`.<br>• Add `disabled={isLoading \|\| loadingSaccos \|\| !saccoId}` and clear `"Provisioning SACCO Settlement Wallet..."` loading label during the ~4–6s Horizon confirmation.<br>• Wire `showPassword` toggle on the `SHOW`/`HIDE` button and add subtle `+2547XXXXXXXX` validation hint. |
| `src/app/(member)/member/page.tsx` | Modify | • Replace manual `getServerSession(memberAuthOptions)` + redirect with `const tenant = await requireTenantPageSession("MEMBER")`.<br>• Replace the legacy dummy off-chain `if (!wallet) memberWallet.create(...)` block (lines 22–35) with `const wallet = await ensureMemberOnChainWallet(tenant.userId)`.<br>• Remove `(prisma as any)` casts on `memberWallet` and `loanAccount` queries, keeping the page strictly typed. |

**Gate 5C (Automated Verification):**
1. `npx eslint "src/app/(auth)/signup/page.tsx" "src/app/(member)/member/page.tsx"` → exit code `0`.
2. `npx tsc --noEmit` filtered to `signup/page.tsx` and `member/page.tsx` → **zero TypeScript errors**.
3. Confirm via `grep` that `(prisma as any).memberWallet.create` no longer exists in `src/app/(member)/member/page.tsx` and `saccoId` is wired in `src/app/(auth)/signup/page.tsx`.
4. `git status --short` → confirm clean working tree containing only the planned Phase 5 changes.

---

## 4. Downstream Phase 6–8 Consumer Contract Matrix

Once Subphases 5A → 5B → 5C pass, every downstream phase immediately consumes these primitives cleanly on Pass 1:

| Downstream Phase | Consuming File(s) | Exports Used From Phase 5 |
| :--- | :--- | :--- |
| **Phase 6** | All financial, utility, loan, dividend, & admin refund API routes | `getTenantContext("MEMBER" \| "ADMIN")`, `toTenantErrorResponse`, `ensureMemberOnChainWallet` |
| **Phase 7** | Admin/Dev ITSM API routes, Server Actions (`incidents/actions.ts`, `developer/incidents/[id]/actions.ts`), `export/compliance-pdf` | `getTenantContext("ADMIN" \| "DEVELOPER")`, `toTenantErrorResponse` |
| **Phase 8** | All Admin, Developer, & Member Server Components and Sidebars/Headers (`tenant.saccoName`, `session.user.saccoName`) | `requireTenantPageSession("ADMIN" \| "DEVELOPER" \| "MEMBER")`, typed `useSession()` carrying `saccoId`/`saccoSlug`/`saccoName` |

---

## 5. Execution Protocol (Awaiting Your Signal)

We will execute Phase 5 strictly one subphase at a time, stopping after each verification gate:

1. **Signal `"execute 5A"`** → Multi-Tenant Auth Core, `src/lib/tenant.ts`, `src/proxy.ts`, 3 Portal Layouts, `get-role`, `/login`, & Legacy Security Cleanup → Pass **Gate 5A**.
2. **Signal `"execute 5B"`** → `GET /api/public/saccos`, `src/lib/member-wallet.ts` (`ensureMemberOnChainWallet`), & 4-Step Compensated `POST /api/auth/signup` → Pass **Gate 5B** (live Testnet proof + clean teardown).
3. **Signal `"execute 5C"`** → `/signup` SACCO Selector UI & `/member/page.tsx` `ensureMemberOnChainWallet` Wiring → Pass **Gate 5C**.

# SACCO Connect: Proxy Route-Prefix Collision Fix (`PROXY_ROUTE_COLLISION_FIX.md`)

> **Scope:** 1 file modified — `src/proxy.ts` (Next.js 16 Proxy Firewall)  
> **Affected Routes:** `/members`, `/members/[id]`, and `/developers` (Admin Operations Portal)  
> **Status:** Diagnosed & Specified — Ready to Implement  
> **Verified Against:** Full codebase audit of `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/tenant.ts`, `src/components/Providers.tsx`, `src/components/Sidebar.tsx`, `src/app/(dashboard)/`, `src/app/(developer)/`, `src/app/(member)/`, and `prisma/seed.ts`.

---

## 1. Problem Summary & Confirmed Symptoms

When authenticated as a SACCO **Admin** (for example, `admin@akibasacco.co.ke` / **Akiba System Admin**), the Operations Dashboard (`/`) loads normally and displays the active tenant (`AKIBA SMART SACCO`). However, clicking two Admin sidebar tabs immediately kicks the user back to `/login`:

| Sidebar Tab Clicked | Target URL | Intended Portal | Observed Behavior |
|---|---|---|---|
| **Members** | `/members` (and `/members/[id]`) | Admin Operations Portal (`(dashboard)`) | Redirected silently to `/login` (no error banner) |
| **Developers** | `/developers` | Admin Operations Portal (`(dashboard)`) | Redirected to `/login?error=unauthorized_dev` (*"Access Denied: You must be a Developer to enter that portal."*) |

In both cases, **the Admin session cookie (`sacco-admin-token`) is still valid and never cleared**; returning to `/` immediately restores the Admin Dashboard.

---

## 2. Root-Cause Analysis

### 2.1 Semantic Architecture (Plural Admin Directories vs. Singular Role Portals)

SACCO Connect runs **three isolated NextAuth instances** (`src/lib/auth.ts`), each bound to a single `Role` enum value and its own distinct HTTP-only JWT cookie:

| Role (`prisma/schema.prisma`) | Portal Route Group | URL Namespace | NextAuth Base Path | Cookie Name (dev / prod) |
|---|---|---|---|---|
| `ADMIN` | `(dashboard)/` | `/`, `/incidents`, `/members`, `/developers`, `/vendor-slas`, `/compliance`, `/analytics`, `/profile` | `/api/auth/admin` | `sacco-admin-token` / `__Secure-sacco-admin-token` |
| `DEVELOPER` | `(developer)/` | `/developer`, `/developer/*` | `/api/auth/dev` | `sacco-dev-token` / `__Secure-sacco-dev-token` |
| `MEMBER` | `(member)/` | `/member`, `/member/*` | `/api/auth/member` | `sacco-member-token` / `__Secure-sacco-member-token` |

- **Plural routes (`/members`, `/developers`)** are **Admin-owned management directories** (`src/app/(dashboard)/members/page.tsx`, `src/app/(dashboard)/members/[id]/page.tsx`, `src/app/(dashboard)/developers/page.tsx`) backed by `ADMIN`-scoped APIs (`/api/admin/members`, `/api/admin/developers`).
- **Singular routes (`/member`, `/developer`)** are **dedicated actor portals** for logged-in `MEMBER` and `DEVELOPER` users.

### 2.2 Two Compounding Technical Defects in `src/proxy.ts`

In `src/proxy.ts` (lines 13–77), two bugs combine to break `/members` and `/developers`:

1. **Defect #1 — Missing early return / non-mutually-exclusive `if` blocks (fallthrough):**
   - `if (isAdminRoute)` (lines 23–39) validates `sacco-admin-token`. When validation **succeeds**, it does **not** `return NextResponse.next()`, and the subsequent Developer and Member firewalls are written as independent `if` blocks instead of `else if`. Execution falls straight through into blocks 2 and 3.
2. **Defect #2 — Unbounded `String.prototype.startsWith()` without a path-segment boundary:**
   - Block 2 (line 42): `if (path.startsWith("/developer"))`
   - Block 3 (line 61): `if (path.startsWith("/member"))`
   - Because `startsWith` matches raw characters rather than URL segments:
     - `"/members".startsWith("/member")` → **`true`** (and `"/members/<id>".startsWith("/member")` → **`true`**)
     - `"/developers".startsWith("/developer")` → **`true`**

### 2.3 Exact Runtime Trace

1. **Admin clicks `Members` (`/members`):**
   - `config.matcher` matches `"/members/:path*"` and invokes `proxy(req)`.
   - Block 1 (`isAdminRoute`) matches `path.startsWith("/members")`, verifies `sacco-admin-token` (`role === "ADMIN"`, valid `saccoId`), and **passes**.
   - Control falls through to Block 2 (`"/members".startsWith("/developer")` → `false`), then Block 3 (`"/members".startsWith("/member")` → **`true`**).
   - Block 3 calls `getToken({ req, cookieName: "sacco-member-token", secret })`. Because an Admin only holds `sacco-admin-token`, `getToken` returns `null`.
   - Line 73 returns `NextResponse.redirect(new URL("/login", req.url))` (bare `/login`, no `?error=` param → silent redirect).

2. **Admin clicks `Developers` (`/developers`):**
   - `config.matcher` matches `"/developers/:path*"` and invokes `proxy(req)`.
   - Block 1 (`isAdminRoute`) matches `path.startsWith("/developers")`, verifies `sacco-admin-token`, and **passes**.
   - Control falls through to Block 2 (`"/developers".startsWith("/developer")` → **`true`**).
   - Block 2 calls `getToken({ req, cookieName: "sacco-dev-token", secret })` → `null`.
   - Line 54 returns `NextResponse.redirect(new URL("/login?error=unauthorized_dev", req.url))`.

> **Why this was masked in multi-role testing:** Because all three cookies have distinct names and coexist in the same browser (`path: "/"`), a browser that previously logged into a `MEMBER` or `DEVELOPER` account without clearing cookies satisfies both firewalls simultaneously, hiding the collision.

---

## 3. Codebase-Wide Audit Confirmation

A full audit of every `startsWith(` check in `src/` confirmed that **no other file shares this bug**:

- `src/components/Providers.tsx` (lines 10–14) **already** uses segment-bounded checks and `else if`:
  ```ts
  if (pathname.startsWith("/member/") || pathname === "/member") {
    basePath = "/api/auth/member";
  } else if (pathname.startsWith("/developer/") || pathname === "/developer") {
    basePath = "/api/auth/dev";
  }
  ```
- `src/components/Sidebar.tsx`, `src/components/DevSidebar.tsx`, and `src/components/MemberSidebar.tsx` all use ``pathname === href || pathname.startsWith(`${href}/`)``.
- `src/app/(dashboard)/layout.tsx`, `src/app/(dashboard)/members/page.tsx`, `src/app/(dashboard)/members/[id]/page.tsx`, `src/app/(dashboard)/developers/page.tsx`, `src/app/api/admin/members/route.ts`, and `src/app/api/admin/developers/route.ts` are all properly authenticated with `ADMIN` tenant context (`requireTenantPageSession("ADMIN")` / `getTenantContext("ADMIN")`).
- `config.matcher` in `src/proxy.ts` uses Next.js `path-to-regexp` segment-aware patterns (`"/member/:path*"` does not match `"/members"`), so the matcher list itself is already correct.

---

## 4. Atomic Fix Specification (`src/proxy.ts`)

### 4.1 Design Principles
1. **Segment-bounded route matching helper:** Introduce `matchesRoutePrefix(path, prefix)` that checks exact equality (`path === prefix`) or a trailing slash boundary (``path.startsWith(`${prefix}/`)``), applied uniformly to Admin, Developer, and Member route prefixes so future routes can never collide either.
2. **Mutually exclusive portal evaluation with explicit early `return NextResponse.next()`:** Once a request matches a portal firewall and passes token verification, immediately return `NextResponse.next()` so a single request can never fall through into another role's firewall.

### 4.2 Target Implementation for `src/proxy.ts`

```ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

const ADMIN_ROUTE_PREFIXES = [
  "/",
  "/analytics",
  "/compliance",
  "/incidents",
  "/vendor-slas",
  "/profile",
  "/members",
  "/developers",
] as const;

function matchesRoutePrefix(path: string, prefix: string): boolean {
  if (prefix === "/") {
    return path === "/";
  }
  return path === prefix || path.startsWith(`${prefix}/`);
}

// Next.js 16 Proxy Firewall: intercepts requests before protected portals render
export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const cookiePrefix = process.env.NODE_ENV === "production" ? "__Secure-" : "";
  const secret = process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026";

  // 1. The "ADMIN" Firewall
  // Seals off the Operations Dashboard from Developers, Members, and stale pre-Phase-5 tokens
  const isAdminRoute = ADMIN_ROUTE_PREFIXES.some((prefix) =>
    matchesRoutePrefix(path, prefix)
  );

  if (isAdminRoute) {
    const token = await getToken({
      req,
      cookieName: `${cookiePrefix}sacco-admin-token`,
      secret,
    });
    if (
      !token ||
      token.role !== "ADMIN" ||
      typeof token.saccoId !== "string" ||
      !token.saccoId
    ) {
      return NextResponse.redirect(
        new URL("/login?error=unauthorized_admin", req.url)
      );
    }
    return NextResponse.next();
  }

  // 2. The "DEVELOPER" Portal Firewall
  if (matchesRoutePrefix(path, "/developer")) {
    const token = await getToken({
      req,
      cookieName: `${cookiePrefix}sacco-dev-token`,
      secret,
    });
    if (
      !token ||
      token.role !== "DEVELOPER" ||
      typeof token.saccoId !== "string" ||
      !token.saccoId
    ) {
      return NextResponse.redirect(
        new URL("/login?error=unauthorized_dev", req.url)
      );
    }
    return NextResponse.next();
  }

  // 3. The "MEMBER" Portal Firewall
  if (matchesRoutePrefix(path, "/member")) {
    const token = await getToken({
      req,
      cookieName: `${cookiePrefix}sacco-member-token`,
      secret,
    });
    if (
      !token ||
      token.role !== "MEMBER" ||
      typeof token.saccoId !== "string" ||
      !token.saccoId
    ) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/analytics/:path*",
    "/compliance/:path*",
    "/incidents/:path*",
    "/vendor-slas/:path*",
    "/profile/:path*",
    "/members/:path*",
    "/developers/:path*",
    "/developer/:path*",
    "/member/:path*",
  ],
};
```

---

## 5. Post-Fix Routing Truth Table

| Request Path | Matched Firewall | Admin Cookie Only (`sacco-admin-token`) | Developer Cookie Only (`sacco-dev-token`) | Member Cookie Only (`sacco-member-token`) | No Cookies |
|---|---|---|---|---|---|
| `/` | Admin | **200 Allow** | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` |
| `/members` | Admin | **200 Allow** *(fixed)* | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` |
| `/members/<id>` | Admin | **200 Allow** *(fixed)* | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` |
| `/developers` | Admin | **200 Allow** *(fixed)* | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` | Redirect `/login?error=unauthorized_admin` |
| `/developer` | Developer | Redirect `/login?error=unauthorized_dev` | **200 Allow** | Redirect `/login?error=unauthorized_dev` | Redirect `/login?error=unauthorized_dev` |
| `/developer/incidents` | Developer | Redirect `/login?error=unauthorized_dev` | **200 Allow** | Redirect `/login?error=unauthorized_dev` | Redirect `/login?error=unauthorized_dev` |
| `/member` | Member | Redirect `/login` | Redirect `/login` | **200 Allow** | Redirect `/login` |
| `/member/loans` | Member | Redirect `/login` | Redirect `/login` | **200 Allow** | Redirect `/login` |

---

## 6. Verification Checklist (Exit Gate)

After updating `src/proxy.ts`:

1. **Static Checks:**
   - Run `npx tsc --noEmit` → zero TypeScript errors.
   - Run `npm run lint` → zero ESLint warnings/errors in `src/proxy.ts`.
2. **Clean-Browser Admin Flow (Incognito / cleared cookies):**
   - Sign in as `admin@akibasacco.co.ke` / `password123`.
   - Click **Members** (`/members`) → loads Akiba Smart SACCO Member Directory (shows `John Kamau`, does **not** show Stima's `Mary Wanjiku`).
   - Click **View 360** (`/members/<john-id>`) → loads Member 360° detail page without redirect.
   - Click **Developers** (`/developers`) → loads Akiba Smart SACCO Developer Management (shows `Bob Developer`, does **not** show Stima's `Alice Developer`).
   - Manually visit `/member` → still blocked and redirected to `/login`.
   - Manually visit `/developer` → still blocked and redirected to `/login?error=unauthorized_dev`.
3. **Clean-Browser Developer & Member Cross-Portal Lockdown Checks:**
   - Sign in as `bob@akibasacco.co.ke` / `password123` → `/developer/incidents` loads; visiting `/developers` or `/members` redirects to `/login?error=unauthorized_admin`.
   - Sign in as `john@akibasacco.co.ke` / `password123` → `/member` loads; visiting `/members` or `/developers` redirects to `/login?error=unauthorized_admin`.

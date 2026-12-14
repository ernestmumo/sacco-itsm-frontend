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

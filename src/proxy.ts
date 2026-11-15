import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

// This function intercepts EVERY request before the page loads
export default async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const cookiePrefix = process.env.NODE_ENV === "production" ? "__Secure-" : "";

  // 1. The "ADMIN" Firewall
  // Completely seals off the Operations Dashboard from Developers and Members
  const isAdminRoute = 
    path === "/" || 
    path.startsWith("/analytics") || 
    path.startsWith("/compliance") || 
    path.startsWith("/incidents") || 
    path.startsWith("/vendor-slas") || 
    path.startsWith("/profile");

  if (isAdminRoute) {
    const token = await getToken({ req, cookieName: `${cookiePrefix}sacco-admin-token`, secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026" });
    if (!token || token.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/login?error=unauthorized_admin", req.url));
    }
  }

  // 2. The "DEVELOPER" Portal Firewall
  if (path.startsWith("/developer")) {
    const token = await getToken({ req, cookieName: `${cookiePrefix}sacco-dev-token`, secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026" });
    if (!token || token.role !== "DEVELOPER") {
      return NextResponse.redirect(new URL("/login?error=unauthorized_dev", req.url));
    }
  }
  
  // 3. The "MEMBER" Portal Firewall
  if (path.startsWith("/member")) {
    const token = await getToken({ req, cookieName: `${cookiePrefix}sacco-member-token`, secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026" });
    if (!token || token.role !== "MEMBER") {
       return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  // If they pass all checks, allow the request to proceed to the page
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
    "/developer/:path*",
    "/member/:path*"
  ],
};

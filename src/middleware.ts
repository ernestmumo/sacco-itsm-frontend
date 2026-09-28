import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

// This function intercepts EVERY request before the page loads
export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const path = req.nextUrl.pathname;

    // 1. The "MEMBER" Firewall
    // If a retail Sacco member tries to access the IT Operations dashboard, kick them out!
    const isDashboardRoute = 
      path.startsWith("/analytics") || 
      path.startsWith("/compliance") || 
      path.startsWith("/incidents") || 
      path.startsWith("/vendor-slas");

    if (isDashboardRoute) {
      if (token?.role === "MEMBER") {
        // Redirect them to their retail banking app (which we will build in Phase 7)
        // For now, we kick them to an unauthorized page or back to login
        return NextResponse.redirect(new URL("/unauthorized", req.url));
      }
    }

    // 2. The "DEVELOPER" Portal Firewall
    // If an Admin tries to access the Developer API keys portal, block them!
    if (path.startsWith("/developer")) {
      if (token?.role !== "DEVELOPER") {
        return NextResponse.redirect(new URL("/unauthorized", req.url));
      }
    }

    // If they pass all checks, allow the request to proceed to the page
    return NextResponse.next();
  },
  {
    callbacks: {
      // If this returns true, the middleware function above runs.
      // If it returns false, NextAuth instantly redirects them to the /login page!
      authorized: ({ token }) => !!token,
    },
  }
);

// The Matcher array tells Next.js EXACTLY which URLs should trigger the firewall.
// We don't want the firewall running on public pages like /login, /signup, or Next.js static assets.
export const config = {
  matcher: [
    "/",
    "/analytics/:path*",
    "/compliance/:path*",
    "/incidents/:path*",
    "/vendor-slas/:path*",
    "/profile/:path*",
    "/developer/:path*",
  ],
};

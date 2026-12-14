"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

// The Developer Sidebar is a dedicated navigation shell specifically for
// users with the DEVELOPER role. It is visually identical to the Admin Sidebar
// but contains a completely different set of navigation links, tailored
// to an engineer's workflow — API health, webhook logs, key management, and docs.
interface DevSidebarProps {
  saccoName?: string;
  saccoSlug?: string;
  userName?: string;
}

export default function DevSidebar({
  saccoName,
  saccoSlug,
  userName: ssrUserName,
}: DevSidebarProps = {}) {
  const pathname = usePathname();
  const { data: session } = useSession();

  const userName = ssrUserName || session?.user?.name || "Developer";
  const activeSaccoName = saccoName || session?.user?.saccoName || "";
  const activeSaccoSlug = saccoSlug || session?.user?.saccoSlug || "";
  // We generate initials dynamically so the badge always reflects the real
  // developer's name, not a hardcoded placeholder.
  const nameParts = userName.trim().split(/\s+/);
  const userInitials = nameParts.length > 1 
    ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
    : userName.substring(0, 2).toUpperCase();

  // Each nav item is a plain JavaScript object with three properties:
  //   name    — the human-readable label shown next to the icon
  //   href    — the URL this link points to
  //   icon    — an inline SVG element (no external icon library dependency)
  //
  // We intentionally use an array of objects instead of hardcoding <Link> tags
  // directly, because it lets us .map() over them in a single clean loop below,
  // and makes adding/removing links trivially easy in the future.
  const navItems = [
    {
      name: "API Overview",
      href: "/developer",
      icon: (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18"
            strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Webhook Logs",
      href: "/developer/webhook-logs",
      icon: (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            d="M4 6h16M4 10h16M4 14h16M4 18h16"
            strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "My Tickets",
      href: "/developer/incidents",
      icon: (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
          />
        </svg>
      ),
    },
  ];

  return (
    // The <aside> tag is a semantic HTML5 landmark element.
    // Using <aside> instead of <div> communicates to screen readers and search
    // engines that this section is a secondary navigation panel, not main content.
    //
    // "fixed" positions the sidebar relative to the browser viewport, not the
    // document flow. This is what makes it "float" while the main content scrolls.
    //
    // left-4 top-4 bottom-4 creates a 16px (1rem) gap on all three sides,
    // giving the glassmorphism pill its floating appearance.
    //
    // "backdrop-blur-xl" applies a frosted-glass CSS blur effect to whatever
    // is rendered behind this element — this is the core of the glassmorphism style.
    //
    // The violet color accent (violet-600 instead of blue-600) is the ONE
    // deliberate visual difference from the Admin Sidebar. This lets a developer
    // glance at the screen and instantly know they are in the Developer Portal.
    <aside className="fixed left-4 top-4 bottom-4 w-64 rounded-3xl z-30 flex flex-col justify-between p-5 bg-white/60 backdrop-blur-xl border border-white shadow-[0_8px_30px_rgb(0,0,0,0.06)]">
      <div>
        {/* Brand Header: Same logo, same name, but the version badge now reads
            "DEV PORTAL" in violet instead of "ITSM v4.8" in blue.
            This acts as an instant visual confirmation of which portal you're in. */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="w-8 h-8 flex-shrink-0 flex items-center justify-center">
            {/* The SVG logo is identical to the Admin Sidebar — same paths, same fills.
                Brand consistency is critical: both portals feel like they belong
                to the same product even though they serve completely different users. */}
            <svg className="w-8 h-8 rounded-lg shadow-sm" fill="none" viewBox="0 0 161 164" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 0 C53.13 0 106.26 0 161 0 C161 54.12 161 108.24 161 164 C107.87 164 54.74 164 0 164 C0 109.88 0 55.76 0 0 Z" fill="#232A32" />
              <path d="M0 0 C2.3 1.01 2.3 1.01 4.66 2.41 ... Z" fill="#216AD9" transform="translate(82,11)" />
              <path d="M0 0 C0 3.3 0 6.6 0 10 ... Z" fill="#216BD9" transform="translate(69,16)" />
              <path d="M0 0 C4.4 0.79 5.87 2.05 8.5 5.62 ... Z" fill="#216AD8" transform="translate(79.5,51.375)" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-slate-900 font-bold tracking-tight text-base leading-none">
              SACCO Connect
            </span>
            <div className="mt-1">
              {/* The violet badge is the single most important UI signal.
                  It visually separates this portal from the Admin portal
                  without changing a single layout property. */}
              <span className="text-[10px] text-violet-600 bg-violet-50 border border-violet-200/60 px-1.5 py-0.5 rounded font-medium">
                DEV PORTAL
              </span>
            </div>
          </div>
        </div>

        {/* Active SACCO Tenant Identity Badge */}
        {activeSaccoName && (
          <div
            title={activeSaccoSlug || activeSaccoName}
            className="mt-3 mx-1 px-3 py-1.5 rounded-xl bg-violet-600/10 border border-violet-500/25 flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
            <span className="text-[11px] font-bold text-violet-800 uppercase tracking-wider truncate">
              {activeSaccoName}
            </span>
          </div>
        )}

        {/* Navigation: We .map() over navItems to render each link.
            The isActive logic uses pathname from usePathname() to check
            which URL the user is currently on, then applies a different
            CSS class to that link to highlight it visually. */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems.map((item) => {
            // isActive needs special handling for the root "/developer" link.
            // Without special handling, "/developer" would also be considered
            // "active" when you're on "/developer/api-keys" (because it starts
            // with "/developer"). So we check:
            //   - For the exact root "/developer" path: only active if pathname
            //     is EXACTLY "/developer", not any sub-route.
            //   - For all other paths: active if pathname matches exactly OR
            //     starts with the href (e.g., "/developer/webhook-logs/123").
            const isActive =
              item.href === "/developer"
                ? pathname === "/developer"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    // Active state: a violet gradient background (vs blue in Admin).
                    // This reinforces the Developer Portal's visual identity.
                    ? "bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-md shadow-violet-500/30"
                    : "text-slate-500 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                <span className={isActive ? "text-white" : "text-slate-400"}>
                  {item.icon}
                </span>
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Profile Badge at the bottom.
          This links to the shared /profile page (same as Admin) because
          account settings are universal — both Admins and Developers
          manage their timezone and notification preferences from the same page.
          
          The violet ring on :active state matches the portal's color theme. */}
      <Link
        href="/developer/profile"
        className={`p-3 rounded-2xl bg-white/50 border border-white/80 shadow-sm flex items-center gap-3 transition-all hover:bg-white/80 ${
          pathname === "/developer/profile" || pathname.startsWith("/developer/profile/")
            ? "ring-2 ring-violet-500/40"
            : ""
        }`}
      >
        {/* The avatar gradient is also violet, maintaining full visual consistency
            throughout the entire Developer Portal experience. */}
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-sm select-none">
          {userInitials}
        </div>
        <div className="overflow-hidden">
          <span className="text-xs font-semibold text-slate-900 block truncate">
            {userName}
          </span>
          {/* The role badge is hardcoded to "DEVELOPER" here instead of
              reading dynamically from the session. This is intentional:
              the DevSidebar is ONLY ever rendered inside the Developer Portal
              layout, so we already know with 100% certainty who is looking at it. */}
          <span className="text-[11px] text-slate-500 block truncate">
            DEVELOPER
          </span>
        </div>
        <div
          className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white ml-auto flex-shrink-0 shadow-xs"
          title="Connected"
        />
      </Link>
    </aside>
  );
}

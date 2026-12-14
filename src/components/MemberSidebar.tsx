"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

interface MemberSidebarProps {
  saccoName?: string;
  saccoSlug?: string;
  userName?: string;
}

export default function MemberSidebar({
  saccoName,
  saccoSlug,
  userName: ssrUserName,
}: MemberSidebarProps = {}) {
  const pathname = usePathname();
  const { data: session, status } = useSession();

  const userRole = session?.user?.role || "MEMBER";
  const activeSaccoName = saccoName || session?.user?.saccoName || "";
  const activeSaccoSlug = saccoSlug || session?.user?.saccoSlug || "";
  // Avoid flashing "Guest User" when NextAuth is still loading the session from the server
  const userName =
    ssrUserName ||
    (status === "loading"
      ? "Loading..."
      : session?.user?.name ||
        session?.user?.email?.split("@")[0] ||
        "Member");

  const nameParts = userName.trim().split(/\s+/);
  const userInitials =
    !ssrUserName && status === "loading"
      ? "..."
      : nameParts.length > 1
        ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
        : userName.substring(0, 2).toUpperCase();

  const navItems = [
    {
      name: "Dashboard",
      href: "/member",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Transactions",
      href: "/member/transactions",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
    },
    {
      name: "Loans",
      href: "/member/loans",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z"
          />
        </svg>
      ),
    },
    {
      name: "Dividends",
      href: "/member/dividends",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      name: "Utilities & Bills",
      href: "/member/utilities",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
    },
    {
      name: "My Requests",
      href: "/member/requests",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    }
  ];

  return (
    <aside className="fixed left-0 md:left-4 top-0 md:top-4 bottom-0 md:bottom-4 w-64 md:rounded-3xl z-30 flex flex-col justify-between p-5 bg-white/60 backdrop-blur-xl border-r md:border border-white shadow-[0_8px_30px_rgb(0,0,0,0.06)] transform transition-transform duration-300 -translate-x-full md:translate-x-0">
      <div>
        {/* Brand & Version Header */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="w-8 h-8 flex-shrink-0 flex items-center justify-center">
            <svg
              className="w-8 h-8 rounded-lg shadow-sm"
              fill="none"
              viewBox="0 0 161 164"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0 C53.13 0 106.26 0 161 0 C161 54.12 161 108.24 161 164 C107.87 164 54.74 164 0 164 C0 109.88 0 55.76 0 0 Z"
                fill="#232A32"
              />
              <path
                d="M0 0 C2.3 1.01 2.3 1.01 4.66 2.41 ... Z"
                fill="#216AD9"
                transform="translate(82,11)"
              />
              <path
                d="M0 0 C0 3.3 0 6.6 0 10 ... Z"
                fill="#216BD9"
                transform="translate(69,16)"
              />
              <path
                d="M0 0 C4.4 0.79 5.87 2.05 8.5 5.62 ... Z"
                fill="#216AD8"
                transform="translate(79.5,51.375)"
              />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-slate-900 font-bold tracking-tight text-base leading-none">
              SACCO Connect
            </span>
            <div className="mt-1">
              <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded font-medium">
                MEMBER PORTAL
              </span>
            </div>
          </div>
        </div>

        {/* Active SACCO Tenant Identity Badge */}
        {activeSaccoName && (
          <div
            title={activeSaccoSlug || activeSaccoName}
            className="mt-3 mx-1 px-3 py-1.5 rounded-xl bg-emerald-600/10 border border-emerald-500/25 flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
            <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider truncate">
              {activeSaccoName}
            </span>
          </div>
        )}

        {/* Navigation Link List */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems.map((item) => {
            const isActive =
              item.href === "/member"
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-500/30 font-medium"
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

      {/* User Profile Badge */}
      <Link href="/member/profile" className="p-3 rounded-2xl bg-white/50 border border-white/80 shadow-sm flex items-center gap-3 transition-all hover:bg-white/80 hover:shadow-md cursor-pointer group">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm select-none group-hover:scale-105 transition-transform">
          {userInitials}
        </div>
        <div className="overflow-hidden flex-1">
          <span className="text-xs font-semibold text-slate-900 block truncate group-hover:text-blue-600 transition-colors">
            {userName}
          </span>
          <span className="text-[11px] text-slate-500 block truncate">
            {userRole}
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

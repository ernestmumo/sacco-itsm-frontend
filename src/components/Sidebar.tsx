"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

import type { AppRole } from "@/types/next-auth";

interface SidebarProps {
  saccoName?: string;
  saccoSlug?: string;
  userName?: string;
  userRole?: AppRole;
}

export default function Sidebar({
  saccoName,
  saccoSlug,
  userName: ssrUserName,
  userRole: ssrUserRole,
}: SidebarProps = {}) {
  const pathname = usePathname();
  const { data: session } = useSession();

  const userRole: AppRole = ssrUserRole || session?.user?.role || "ADMIN";
  const userName = ssrUserName || session?.user?.name || "Admin User";
  const activeSaccoName = saccoName || session?.user?.saccoName || "";
  const activeSaccoSlug = saccoSlug || session?.user?.saccoSlug || "";
  
  const nameParts = userName.trim().split(/\s+/);
  const userInitials = nameParts.length > 1 
    ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
    : userName.substring(0, 2).toUpperCase();

  const navItems = [
    {
      name: "Dashboard",
      href: "/",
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
      name: "Incidents",
      href: "/incidents",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Members",
      href: "/members",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
    },
    {
      name: "Vendor SLAs",
      href: "/vendor-slas",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
    {
      name: "Compliance Reports",
      href: "/compliance",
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
    },
      {
        name: "Performance Analytics",
        href: "/analytics",
        icon: (
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        ),
      },
      {
        name: "Developers",
        href: "/developers",
        icon: (
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
          </svg>
        ),
      }
  ];

  return (
    <aside className="hidden lg:flex sticky top-4 h-[calc(100vh-2rem)] w-64 shrink-0 rounded-3xl z-40 flex-col justify-between p-5 bg-white/[0.45] backdrop-blur-3xl border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.06)] ml-4 my-4 transition-all">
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
                ITSM v4.8
              </span>
            </div>
          </div>
        </div>

        {/* Active SACCO Tenant Identity Badge */}
        {activeSaccoName && (
          <div
            title={activeSaccoSlug || activeSaccoName}
            className="mt-3 mx-1 px-3 py-1.5 rounded-xl bg-blue-600/10 border border-blue-500/25 flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
            <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider truncate">
              {activeSaccoName}
            </span>
          </div>
        )}

        {/* Navigation Link List */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems
            .filter((item) => {
              // Extremely simple RBAC for the UI:
              if (userRole === "MEMBER") {
                // Retail members only see the Dashboard (which will be built in Phase 7)
                return item.name === "Dashboard";
              }
              // Admins and Developers see everything for now
              return true;
            })
            .map((item) => {
              const isActive =
                item.href === "/"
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
      <Link
        href="/profile"
        className={`p-3 rounded-2xl bg-white/50 border border-white/80 shadow-sm flex items-center gap-3 transition-all hover:bg-white/80 ${
          pathname === "/profile" || pathname.startsWith("/profile/")
            ? "ring-2 ring-blue-500/40"
            : ""
        }`}
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm select-none">
          {userInitials}
        </div>
        <div className="overflow-hidden">
          <span className="text-xs font-semibold text-slate-900 block truncate">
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

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Sidebar() {
  const pathname = usePathname();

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
      name: "Settings",
      href: "/settings",
      icon: (
        <svg
          className="w-4 h-4 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <path
            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      ),
    },
  ];

  return (
    <aside className="fixed left-4 top-4 bottom-4 w-64 rounded-3xl z-30 flex flex-col justify-between p-5 bg-white/60 backdrop-blur-xl border border-white shadow-[0_8px_30px_rgb(0,0,0,0.06)]">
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

        {/* Navigation Link List */}
        <nav className="flex flex-col gap-1.5 mt-6">
          {navItems.map((item) => {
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
          AU
        </div>
        <div className="overflow-hidden">
          <span className="text-xs font-semibold text-slate-900 block truncate">
            Admin User
          </span>
          <span className="text-[11px] text-slate-500 block truncate">
            System Admin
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

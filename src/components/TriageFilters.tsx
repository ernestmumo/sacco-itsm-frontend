"use client";

import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";

export function TriageFilters({ activeCount, breachedCount }: { activeCount: number, breachedCount: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentFilter = searchParams.get("filter") || "all";
  
  const updateQuery = (query: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (query) {
      params.set("query", query);
    } else {
      params.delete("query");
    }
    router.push(pathname + "?" + params.toString());
  };

  return (
    <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-slate-700/50 pb-5 mb-6 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/incidents?filter=all"
          className={`font-medium px-4 py-2 rounded-xl text-xs transition-all ${
            currentFilter === "all" 
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/20" 
              : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
          }`}
        >
          All (Recent)
        </Link>
        <Link
          href="/incidents?filter=breached"
          className={`font-medium px-4 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${
            currentFilter === "breached" 
              ? "bg-red-600/20 text-red-400 border border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.2)]" 
              : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-red-500" /> Breached ({breachedCount})
        </Link>
      </div>

      {/* Search & Navigation Link */}
      <div className="flex items-center gap-3 w-full md:w-auto">
        <div className="relative w-full md:w-64">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Search active..."
            defaultValue={searchParams.get("query") || ""}
            onChange={(e) => updateQuery(e.target.value)}
            className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs pl-9 pr-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-full placeholder-slate-500 transition-all"
          />
        </div>

        {/* Direct Link to Archive Page */}
        <Link
          href="/incidents/archive"
          className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm hover:border-blue-400/60"
        >
          <span>Historical Archive</span>
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M9 5l7 7-7 7"
            />
          </svg>
        </Link>
      </div>
    </div>
  );
}

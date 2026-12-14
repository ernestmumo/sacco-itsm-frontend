"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";

interface Vendor {
  id: string;
  name: string;
}

export function ArchiveFilters({ vendors }: { vendors: Vendor[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // This powerful hook mathematically updates the URL based on user input
  const updateQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      
      // If they select "all" or clear the input, remove the parameter from the URL
      if (value === "all" || value.trim() === "") {
        params.delete(name);
      } else {
        params.set(name, value);
      }
      
      // Always reset to page 1 when a filter changes so they don't get stuck on an empty page
      params.delete("page");
      
      // Push the new URL instantly without fully reloading the page!
      router.push(pathname + "?" + params.toString());
    },
    [searchParams, pathname, router]
  );

  const resetFilters = () => {
    router.push(pathname); // Clear all search params
  };

  return (
    <section className="bg-slate-900/60 border border-slate-700/50 rounded-2xl p-4 shadow-inner flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
          <svg
            className="w-4 h-4 text-blue-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
            />
          </svg>
          Archive Query &amp; Search Matrix
        </span>
        <button
          onClick={resetFilters}
          type="button"
          className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors font-semibold"
        >
          Reset All Filters
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {/* Search Keyword */}
        <div className="flex flex-col gap-1.5 col-span-1 sm:col-span-2 lg:col-span-1">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Search Query
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Search summary..."
              defaultValue={searchParams.get("query")?.toString() || ""}
              onChange={(e) => updateQueryString("query", e.target.value)}
              className="w-full bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-all"
            />
          </div>
        </div>

        {/* Vendor Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Vendor / Gateway
          </label>
          <select 
            value={searchParams.get("vendorId") || "all"}
            onChange={(e) => updateQueryString("vendorId", e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all"
          >
            <option value="all">All Vendors</option>
            {vendors.map(vendor => (
              <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
            ))}
          </select>
        </div>

        {/* Severity Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Severity Level
          </label>
          <select 
            value={searchParams.get("severity") || "all"}
            onChange={(e) => updateQueryString("severity", e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all"
          >
            <option value="all">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </div>

        {/* Resolution Status Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase font-semibold text-slate-400">
            Resolution Type
          </label>
          <select 
            value={searchParams.get("status") || "all"}
            onChange={(e) => updateQueryString("status", e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 text-slate-200 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 transition-all"
          >
            <option value="all">All Statuses</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed / Archived</option>
          </select>
        </div>
      </div>
    </section>
  );
}

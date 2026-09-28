"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useCallback, useState, useEffect } from "react";

interface FrameworkCount {
  id: string;
  abbreviation: string;
  name: string;
  count: number;
}

interface ComplianceFiltersProps {
  frameworks: FrameworkCount[];
  totalCount: number;
}

export default function ComplianceFilters({ frameworks, totalCount }: ComplianceFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  
  const currentFramework = searchParams.get("framework") || "ALL";
  const initialSearch = searchParams.get("search") || "";
  
  const [searchTerm, setSearchTerm] = useState(initialSearch);

  // Create a new URL search string
  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value !== "ALL") {
        params.set(name, value);
      } else {
        params.delete(name);
      }
      return params.toString();
    },
    [searchParams]
  );

  // Handle Tab Click
  const handleFrameworkChange = (frameworkAbbr: string) => {
    router.push(pathname + "?" + createQueryString("framework", frameworkAbbr));
  };

  // Handle Search Input (Debounced)
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchTerm !== initialSearch) {
        router.push(pathname + "?" + createQueryString("search", searchTerm));
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm, pathname, router, createQueryString, initialSearch]);

  return (
    <section className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 shadow-lg flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => handleFrameworkChange("ALL")}
          className={`${
            currentFramework === "ALL"
              ? "bg-blue-600 text-white shadow-blue-600/20"
              : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
          } font-medium px-4 py-2 rounded-xl text-xs shadow-md font-mono transition-all`}
          type="button"
        >
          All Frameworks ({totalCount})
        </button>
        
        {frameworks.map((fw) => {
          const isActive = currentFramework === fw.abbreviation;
          return (
            <button
              key={fw.id}
              onClick={() => handleFrameworkChange(fw.abbreviation)}
              className={`${
                isActive
                  ? "bg-blue-600 text-white shadow-blue-600/20 border-transparent"
                  : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50"
              } px-4 py-2 rounded-xl text-xs font-mono transition-colors shadow-md`}
              type="button"
            >
              {fw.name} ({fw.count})
            </button>
          );
        })}
      </div>

      {/* Search Input */}
      <div className="relative w-full md:w-72">
        <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </span>
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="bg-slate-800/60 border border-slate-700/50 text-slate-200 text-xs pl-9 pr-4 py-2 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-full placeholder-slate-500 font-mono transition-all"
          placeholder="Search framework or regulation..."
          type="text"
        />
      </div>
    </section>
  );
}

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useRef, useEffect } from "react";

export function UptimeDropdown() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentWindow = searchParams.get("window") || "30d";
  
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const options = [
    { value: "24h", label: "24 Hours Rolling" },
    { value: "14d", label: "14 Days Rolling" },
    { value: "30d", label: "30 Days Rolling" }
  ];

  const currentLabel = options.find(o => o.value === currentWindow)?.label || "30 Days Rolling";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (value: string) => {
    setIsOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set("window", value);
    router.push(`/?${params.toString()}`);
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="bg-slate-900/80 hover:bg-slate-800 text-blue-400 hover:text-blue-300 border border-blue-500/30 text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-2 whitespace-nowrap shadow-sm hover:border-blue-400/60"
      >
        <svg className="w-3.5 h-3.5 text-blue-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>{currentLabel}</span>
        <svg className="w-3 h-3 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-48 origin-top-right rounded-xl bg-slate-800 border border-slate-700/50 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none z-50">
          <div className="py-1">
            {options.map((option) => (
              <button
                key={option.value}
                onClick={() => handleSelect(option.value)}
                className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors ${
                  currentWindow === option.value
                    ? "bg-blue-500/10 text-blue-400"
                    : "text-slate-300 hover:bg-slate-700/50 hover:text-white"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export default function VendorSearchInput({
    defaultValue = "",
}: {
    defaultValue?: string;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const handleSearch = (term: string) => {
        const params = new URLSearchParams(searchParams.toString());

        if (term) {
            params.set("query", term);
        } else {
            params.delete("query"); // Clears parameter when empty to restore full view
        }

        startTransition(() => {
            router.replace(`${pathname}?${params.toString()}`);
        });
    };

    return (
        <div className="relative">
            <input
                defaultValue={defaultValue}
                onChange={(e) => handleSearch(e.target.value)}
                className="bg-slate-800/50 border border-slate-700/40 text-slate-300 text-xs rounded-xl px-3.5 py-2 placeholder-slate-500 w-64 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
                placeholder="Search ticket or vendor..."
                type="text"
            />
            <svg
                className={`w-4 h-4 text-slate-500 absolute right-3 top-2.5 pointer-events-none ${isPending ? "animate-spin text-blue-400" : ""
                    }`}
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
        </div>
    );
}
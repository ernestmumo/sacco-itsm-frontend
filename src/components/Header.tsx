"use client";
import { useState } from "react";
import { useSession } from "next-auth/react";
import NewTicketModal from "@/components/NewTicketModal";
interface HeaderProps {
  vendors?: { id: string; name: string }[];
  saccoName?: string;
  saccoSlug?: string;
}

export default function Header({
  vendors = [],
  saccoName,
  saccoSlug,
}: HeaderProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { data: session } = useSession();
  const activeSaccoName = saccoName || session?.user?.saccoName || "";
  const activeSaccoSlug = saccoSlug || session?.user?.saccoSlug || "";
  return (
    <>
    <header className="sticky top-4 mx-4 min-h-[5rem] py-4 rounded-2xl z-50 px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0 bg-white/[0.45] backdrop-blur-3xl border border-white/50 shadow-sm transition-all">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-snug">
              Operations Dashboard
            </h1>
            {activeSaccoName && (
              <span
                title={activeSaccoSlug || activeSaccoName}
                className="inline-flex items-center gap-1.5 bg-blue-600/10 border border-blue-500/30 text-blue-700 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg shadow-xs"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {activeSaccoName}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Last updated: Just now</span>
          </div>
        </div>

      </div>

      <div className="flex items-center gap-3 self-end sm:self-auto">


        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm px-5 py-2.5 rounded-xl shadow-md shadow-blue-600/20 hover:shadow-blue-600/30 flex items-center gap-2 transition-all active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          type="button"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M12 4v16m8-8H4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
          </svg>
          <span>New Ticket</span>
        </button>
      </div>

    </header>
          <NewTicketModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        vendors={vendors}
      />
    </>
  );
}

"use client";
import { useState } from "react";
import NewTicketModal from "@/components/NewTicketModal";
interface HeaderProps {
  vendors?: { id: string; name: string }[];
}

export default function Header({ vendors = [] }: HeaderProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  return (
    <>
    <header className="fixed top-4 left-[288px] right-4 h-20 rounded-2xl z-30 px-6 flex items-center justify-between bg-white/60 backdrop-blur-xl border border-white shadow-sm">
      <div className="flex items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-snug">
            Operations Dashboard
          </h1>
          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Last updated: Just now</span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 ml-4 select-none">
          <span className="text-[10px]">●</span> Cluster Healthy
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          aria-label="Notifications"
          className="w-10 h-10 rounded-xl bg-white/80 hover:bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all shadow-xs relative focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          type="button"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
          <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
        </button>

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

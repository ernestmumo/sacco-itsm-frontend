"use client";

import { useTransition } from "react";
import { assignTicketAction } from "@/app/(dashboard)/incidents/actions";

interface Developer {
  id: string;
  name: string;
}

export function AssignAgentDropdown({ 
  ticketId, 
  developers, 
  currentAssigneeId 
}: { 
  ticketId: string;
  developers: Developer[];
  currentAssigneeId: string | null;
}) {
  const [isPending, startTransition] = useTransition();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newDeveloperId = e.target.value;
    if (!newDeveloperId) return;

    // We wrap the Server Action in a transition so the UI doesn't freeze
    // while the database is saving.
    startTransition(() => {
      assignTicketAction(ticketId, newDeveloperId);
    });
  };

  return (
    <div className="relative">
      <select
        value={currentAssigneeId || ""}
        onChange={handleChange}
        disabled={isPending}
        className="appearance-none bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 text-xs font-semibold px-4 py-2 pr-8 rounded-xl transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:opacity-50"
      >
        <option value="" disabled>
          Reassign Agent...
        </option>
        {developers.map((dev) => (
          <option key={dev.id} value={dev.id}>
            {dev.name}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-400">
        {isPending ? (
          <svg className="animate-spin h-3.5 w-3.5 text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        ) : (
          <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
            <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
          </svg>
        )}
      </div>
    </div>
  );
}

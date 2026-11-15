"use client";

import { useTransition } from "react";
import { toast } from "react-hot-toast";
import { 
  resolveTicketAction, 
  escalateTicketAction, 
  cancelResolveTicketAction, 
  cancelEscalateTicketAction 
} from "./actions";

interface DeveloperActionButtonsProps {
  ticketId: string;
  isResolved: boolean;
  isEscalationRequested: boolean;
}

export function DeveloperActionButtons({ ticketId, isResolved, isEscalationRequested }: DeveloperActionButtonsProps) {
  const [isPending, startTransition] = useTransition();

  const handleResolve = () => {
    startTransition(async () => {
      await resolveTicketAction(ticketId);
      toast.success("Incident marked as resolved.");
    });
  };

  const handleCancelResolve = () => {
    startTransition(async () => {
      await cancelResolveTicketAction(ticketId);
      toast.success("Resolution cancelled. Ticket re-opened.");
    });
  };

  const handleEscalate = () => {
    startTransition(async () => {
      await escalateTicketAction(ticketId);
      toast.success("Vendor escalation requested.");
    });
  };

  const handleCancelEscalate = () => {
    startTransition(async () => {
      await cancelEscalateTicketAction(ticketId);
      toast.success("Escalation request cancelled.");
    });
  };

  return (
    <div className="flex items-center gap-3">
      {/* ESCALATE BUTTON */}
      {(!isResolved || isEscalationRequested) && (
        <button
          onClick={isEscalationRequested ? handleCancelEscalate : handleEscalate}
          disabled={isPending}
          className={`text-xs font-bold px-4 py-2 rounded-xl transition-all border ${
            isEscalationRequested
              ? "bg-purple-900/40 text-purple-300 border-purple-500/50 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/50"
              : "bg-slate-800 text-slate-300 border-slate-600 hover:bg-slate-700 hover:text-white"
          }`}
        >
          {isEscalationRequested ? "Cancel Escalation" : "Request Escalation"}
        </button>
      )}

      {/* RESOLVE BUTTON */}
      {(!isEscalationRequested || isResolved) && (
        <button
          onClick={isResolved ? handleCancelResolve : handleResolve}
          disabled={isPending}
          className={`text-xs font-bold px-5 py-2 rounded-xl transition-all shadow-md border ${
            isResolved
              ? "bg-emerald-900/40 text-emerald-300 border-emerald-500/50 hover:bg-amber-500/20 hover:text-amber-400 hover:border-amber-500/50 shadow-none"
              : "bg-emerald-600 hover:bg-emerald-500 text-white border-transparent shadow-emerald-500/20"
          }`}
        >
          {isResolved ? "Cancel Resolution" : "Mark as Resolved"}
        </button>
      )}
    </div>
  );
}

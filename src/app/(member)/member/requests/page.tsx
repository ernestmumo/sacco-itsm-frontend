"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import {
  MEMBER_TICKET_CATEGORIES,
  formatTicketCategory,
} from "@/lib/ticket-routing";
import { toast } from "react-hot-toast";
import { format } from "date-fns";

interface MemberTicket {
  id: string;
  category: string | null;
  summary: string;
  description: string;
  status: string;
  createdAt: string;
}

export default function MemberRequestsPage() {
  const router = useRouter();
  const { data: tickets = [], error, isLoading, mutate } = useSWR<MemberTicket[]>(
    "/api/member/requests",
    fetcher
  );
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    category: "",
    summary: "",
    description: ""
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.category || !formData.summary || !formData.description) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Submitting your request...");

    try {
      const res = await fetch("/api/member/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Failed to submit request");
      }

      toast.success("Request submitted successfully", { id: toastId });
      setFormData({ category: "", summary: "", description: "" });
      setIsModalOpen(false);
      mutate(); // Refresh the list
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit request",
        { id: toastId }
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "OPEN":
        return <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold tracking-wider">OPEN</span>;
      case "IN_PROGRESS":
        return <span className="px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-bold tracking-wider animate-pulse">IN PROGRESS</span>;
      case "RESOLVED":
        return <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold tracking-wider">RESOLVED</span>;
      case "CLOSED":
        return <span className="px-2.5 py-1 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-[10px] font-bold tracking-wider">CLOSED</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-[10px] font-bold tracking-wider">{status}</span>;
    }
  };

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto space-y-6">
      
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Support Requests</h1>
          <p className="text-sm text-slate-400 mt-1">
            Track your open issues or raise a new request to the IT Service Desk.
          </p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 px-5 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex items-center gap-2 whitespace-nowrap"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          Raise New Request
        </button>
      </div>

      {/* Main Content Area */}
      <div className="bg-slate-800/50 backdrop-blur-xl border border-slate-600/30 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        
        {/* Ambient Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-[80px] -z-10 pointer-events-none" />
        
        {isLoading ? (
          <div className="py-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
             <svg className="animate-spin h-8 w-8 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
             </svg>
            Loading your requests...
          </div>
        ) : error ? (
          <div className="py-12 text-center text-red-400">
            Failed to load requests. Please try again later.
          </div>
        ) : !Array.isArray(tickets) || tickets.length === 0 ? (
          <div className="py-16 text-center flex flex-col items-center">
            <div className="w-16 h-16 bg-slate-800/80 rounded-full flex items-center justify-center mb-4 border border-slate-700/50 text-slate-500">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-white mb-1">No requests found</h3>
            <p className="text-sm text-slate-400 max-w-sm">
              You haven&apos;t raised any support tickets yet. If you experience an issue, use the button above to report it.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-700/50 text-slate-400 text-xs uppercase tracking-wider font-semibold">
                  <th className="pb-4 pl-4 font-semibold w-1/4">Issue Category</th>
                  <th className="pb-4 font-semibold w-1/3">Summary</th>
                  <th className="pb-4 font-semibold text-center">Status</th>
                  <th className="pb-4 pr-4 font-semibold text-right">Date Raised</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {tickets.map((ticket) => (
                  <tr 
                    key={ticket.id} 
                    className="hover:bg-slate-800/40 transition-colors group cursor-pointer"
                    onClick={() => router.push(`/member/requests/${ticket.id}`)}
                  >
                    <td className="py-4 pl-4 text-sm">
                       <span className="text-slate-300 font-medium bg-slate-800/80 border border-slate-700/50 px-2.5 py-1 rounded-lg inline-block">
                         {formatTicketCategory(ticket.category)}
                       </span>
                    </td>
                    <td className="py-4">
                      <div className="text-slate-200 font-medium truncate max-w-sm group-hover:text-blue-300 transition-colors">
                        {ticket.summary}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-sm mt-0.5">
                        {ticket.description}
                      </div>
                    </td>
                    <td className="py-4 text-center align-middle">
                      {getStatusBadge(ticket.status)}
                    </td>
                    <td className="py-4 pr-4 text-right text-xs text-slate-400 tabular-nums">
                      {format(new Date(ticket.createdAt), "MMM d, yyyy • HH:mm")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Request Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-600 rounded-3xl w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col">
            
            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/80">
              <div>
                <h3 className="text-xl font-bold text-white">Raise New Request</h3>
                <p className="text-xs text-slate-400 mt-1">Provide details so our IT Service Desk can assist you.</p>
              </div>
              <button 
                onClick={() => !isSubmitting && setIsModalOpen(false)}
                className="text-slate-400 hover:text-white bg-slate-700/50 hover:bg-slate-700 rounded-full p-2 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
              
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Issue Category</label>
                <select 
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value})}
                  required
                  disabled={isSubmitting}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 px-4 text-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all appearance-none"
                >
                  <option value="">Select an issue category...</option>
                  {MEMBER_TICKET_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>{cat.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Brief Summary</label>
                <input 
                  type="text"
                  placeholder="e.g., Bought KPLC tokens but no SMS received"
                  value={formData.summary}
                  onChange={e => setFormData({...formData, summary: e.target.value})}
                  required
                  disabled={isSubmitting}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 px-4 text-white font-medium placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Detailed Description</label>
                <textarea 
                  placeholder="Provide any relevant details, account numbers, or exact times to help us investigate faster..."
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                  required
                  disabled={isSubmitting}
                  rows={4}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-3 px-4 text-white font-medium placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all resize-none"
                />
              </div>

              <div className="mt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl font-semibold text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !formData.category || !formData.summary || !formData.description}
                  className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-400 text-white font-bold py-2.5 px-6 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex justify-center items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Submitting...
                    </>
                  ) : "Submit Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

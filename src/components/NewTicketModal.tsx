"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

interface NewTicketModalProps {
    isOpen: boolean;
    onClose: () => void;
    vendors: { id: string; name: string }[];
}

export default function NewTicketModal({
    isOpen,
    onClose,
    vendors,
}: NewTicketModalProps) {
    const router = useRouter();
    const [severity, setSeverity] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">("CRITICAL");
    const [summary, setSummary] = useState("");
    const [description, setDescription] = useState("");
    const [selectedVendor, setSelectedVendor] = useState(vendors[0]?.id || "");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");


    const handleSubmit = async () => {
        setIsSubmitting(true);
        setError("");
        try {
            const res = await fetch("/api/tickets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    vendorId: selectedVendor,
                    severity,
                    summary,
                    description,
                }),
            });
            if (!res.ok) {
                const data = (await res.json().catch(() => ({}))) as { error?: string };
                throw new Error(data.error || "Failed to create ticket");
            }
            toast.success("Support ticket created and routed.");
            // Reset form and close modal on success
            setSeverity("CRITICAL");
            setSummary("");
            setDescription("");
            setSelectedVendor(vendors[0]?.id || "");
            router.refresh();
            onClose();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Something went wrong";
            setError(message);
            toast.error(message);
        } finally {
            setIsSubmitting(false);
        }
    };


    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50 flex items-center justify-center p-6">


            <div className="bg-slate-900/90 backdrop-blur-2xl border border-slate-700/60 rounded-3xl p-8 shadow-2xl max-w-xl w-full relative overflow-x-hidden overflow-y-auto max-h-[90%] my-auto font-mono no-scrollbar">



                {/* Glow orb */}
                <div className="bg-blue-600/10 blur-[80px] absolute -top-12 -right-12 w-64 h-64 pointer-events-none rounded-full" />

                {/* Modal Header */}
                <div className="flex items-center justify-between relative z-10">
                    <div>
                        <h2 className="text-white text-xl font-bold tracking-tight leading-snug">
                            Initialize Support Ticket
                        </h2>
                        <p className="text-slate-400 text-xs mt-1">
                            Route incident directly to verified vendor engineers with automated SLA tracking.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close modal"
                        className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition focus:outline-none"
                        type="button"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                        </svg>
                    </button>
                </div>

                {/* Form Body */}
                <form className="mt-6 space-y-4 relative z-10" onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Affected System / Integration
                        </label>
                        <select
                            value={selectedVendor}
                            onChange={(e) => setSelectedVendor(e.target.value)}
                            className="bg-slate-800/80 border border-slate-600/50 text-slate-200 rounded-xl p-3 w-full text-sm focus:outline-none focus:border-blue-500"
                        >
                            {vendors.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {v.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Severity Level
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <button
                                type="button"
                                onClick={() => setSeverity("LOW")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-semibold text-center transition ${severity === "LOW"
                                    ? "border border-blue-500 bg-blue-500/20 text-blue-300"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400 hover:border-slate-500"
                                    }`}
                            >
                                LOW
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeverity("MEDIUM")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-semibold text-center transition ${severity === "MEDIUM"
                                    ? "border border-amber-500 bg-amber-500/20 text-amber-300"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400 hover:border-amber-500/40"
                                    }`}
                            >
                                MEDIUM
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeverity("HIGH")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-semibold text-center transition ${severity === "HIGH"
                                    ? "border border-orange-500 bg-orange-500/20 text-orange-300"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400 hover:border-orange-500/40"
                                    }`}
                            >
                                HIGH
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeverity("CRITICAL")}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5 transition ${severity === "CRITICAL"
                                    ? "border border-red-500 bg-red-500/20 text-red-300 ring-2 ring-red-500/30"
                                    : "border border-slate-700 bg-slate-800/40 text-slate-400"
                                    }`}
                            >
                                <span>●</span> CRITICAL
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Incident Summary
                        </label>
                        <input
                            type="text"
                            value={summary}
                            onChange={(e) => setSummary(e.target.value)}
                            className="bg-slate-800/80 border border-slate-600/50 text-slate-200 rounded-xl p-3 w-full text-sm placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                            placeholder="e.g., API Gateway timeout during bulk disbursement"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Error Logs / Description
                        </label>
                        <textarea
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="bg-slate-800/80 border border-slate-600/50 text-slate-200 rounded-xl p-3 w-full text-sm placeholder:text-slate-500 focus:outline-none focus:border-blue-500 h-24 resize-none font-mono"
                            placeholder="Paste stack trace or describe operational impact..."
                        />
                    </div>
                    {error && (
                        <p className="text-red-400 text-xs mt-2">{error}</p>
                    )}

                    <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 mt-6">
                        <button
                            type="button"
                            onClick={onClose}
                            className="bg-slate-800 text-slate-300 px-5 py-3 rounded-xl hover:bg-slate-700 transition text-sm font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-blue-600/30 flex items-center gap-2 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path d="M13 10V3L4 14h7v7l9-11h-7z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                            </svg>
                            {isSubmitting ? "Submitting..." : "Route & Start SLA Timer"}
                        </button>

                    </div>
                </form>
            </div>
        </div>
    );
}
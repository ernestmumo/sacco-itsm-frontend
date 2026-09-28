"use client";

import { useState } from "react";
import NewTicketModal from "@/components/NewTicketModal";

interface NewTicketButtonProps {
    vendors: { id: string; name: string }[];
}

export default function NewTicketButton({ vendors }: NewTicketButtonProps) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <>
            <button
                onClick={() => setIsOpen(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                type="button"
            >
                <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path
                        d="M12 4.5v15m7.5-7.5h-15"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                    />
                </svg>
                <span>+ New Ticket</span>
            </button>

            <NewTicketModal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                vendors={vendors}
            />
        </>
    );
}

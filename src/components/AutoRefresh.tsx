"use client"; // This tells Next.js this code runs in the browser, not the server

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function AutoRefresh({ intervalMs = 5000 }: { intervalMs?: number }) {
    const router = useRouter();

    useEffect(() => {
        // Set up a background loop in the browser
        const interval = setInterval(() => {
            // Quietly ask the Next.js server for fresh data without reloading the page
            router.refresh();
        }, intervalMs);

        // Clean up the timer if we leave the page
        return () => clearInterval(interval);
    }, [router, intervalMs]);

    // This component renders absolutely nothing to the screen. It is completely invisible!
    return null;
}

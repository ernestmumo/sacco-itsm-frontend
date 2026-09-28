"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function TicketNotFound() {
  const router = useRouter();
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    // Animate the progress bar down to 0 over 3 seconds
    const interval = setInterval(() => {
      setProgress((prev) => Math.max(0, prev - (100 / (3000 / 50))));
    }, 50);

    // Redirect to the main dashboard after 3 seconds
    const timeout = setTimeout(() => {
      router.push("/incidents");
    }, 3000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] w-full font-mono">
      <div className="bg-slate-800/80 backdrop-blur-xl border border-red-500/30 p-8 rounded-3xl shadow-[0_0_40px_rgba(239,68,68,0.15)] flex flex-col items-center max-w-md text-center transform transition-all animate-in fade-in zoom-in duration-500">
        <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-6 border border-red-500/20">
          <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Incident Not Found</h2>
        <p className="text-sm text-slate-400 mb-8">
          The ticket you are looking for does not exist or has been permanently archived. Redirecting to the command center...
        </p>
        
        {/* Animated Progress Bar */}
        <div className="w-full bg-slate-700/50 rounded-full h-1.5 overflow-hidden">
          <div 
            className="bg-red-500 h-full rounded-full transition-all duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}

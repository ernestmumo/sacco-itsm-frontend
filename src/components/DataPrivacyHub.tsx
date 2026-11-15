"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";

export default function DataPrivacyHub() {
  const [isExporting, setIsExporting] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    const loadingToast = toast.loading("Compiling your financial data payload...");

    try {
      const response = await fetch("/api/member/export", {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error("Failed to compile data export.");
      }

      // Convert the response to a Blob to trigger a browser download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SACCO_Connect_Data_${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success("Data export successful. File downloaded.", { id: loadingToast });
    } catch (error: any) {
      toast.error(error.message, { id: loadingToast });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="w-full bg-slate-900/40 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 shadow-xl relative overflow-hidden">
      {/* Decorative shield background */}
      <div className="absolute -right-6 -bottom-6 text-slate-800/20 pointer-events-none">
        <svg className="w-48 h-48" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      </div>

      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h3 className="text-white font-semibold text-lg tracking-wide flex items-center gap-2">
            <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            Data Privacy & Compliance
          </h3>
          <p className="text-slate-400 text-sm mt-2 max-w-xl">
            In strict accordance with the <strong>Kenya Data Protection Act (DPA 2019)</strong>, you retain complete ownership of your personal and financial data. You have the statutory right to request, view, and port your information at any time.
          </p>
        </div>
        
        <div className="shrink-0 w-full md:w-auto">
          <button
            onClick={handleExportData}
            disabled={isExporting}
            className="w-full md:w-auto bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg"
          >
            {isExporting ? (
              <svg className="animate-spin h-5 w-5 text-indigo-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            ) : (
              <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            )}
            {isExporting ? "Compiling Payload..." : "Download My Data (JSON)"}
          </button>
        </div>
      </div>
    </div>
  );
}

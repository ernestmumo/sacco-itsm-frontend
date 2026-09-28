"use client";

import { useState } from "react";

export default function ExportPdfButton({ adminUserId }: { adminUserId: string }) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    
    try {
      const response = await fetch("/api/export/compliance-pdf", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${adminUserId}`,
          "Content-Type": "application/json"
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        alert(`Export Failed: ${errorData.error}`);
        setIsExporting(false);
        return;
      }

      // Chunk 2: The server now returns a binary PDF Blob
      const blob = await response.blob();
      
      // Create a hidden anchor tag to force the browser to download the file
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SACCO_Compliance_Report_${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      
      // Cleanup
      a.remove();
      window.URL.revokeObjectURL(url);
      
      // Simulate download delay to show UI state
      setTimeout(() => {
        setIsExporting(false);
      }, 500);

    } catch (error) {
      console.error("Failed to export PDF", error);
      alert("A critical error occurred while attempting to contact the PDF engine.");
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={handleExport}
      disabled={isExporting}
      className={`w-full lg:w-auto ${
        isExporting 
          ? "bg-slate-800/70 backdrop-blur-md border border-slate-600/40 cursor-wait shadow-[0_8px_24px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.08)]" 
          : "bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-blue-600/30 border border-transparent"
      } text-white font-bold px-5 py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-400 font-mono group`}
      type="button"
    >
      {isExporting ? (
        <>
          <svg className="w-4 h-4 text-slate-300 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span>[ Compiling Legal Document... ]</span>
        </>
      ) : (
        <>
          <svg
            className="w-4 h-4 text-blue-200 group-hover:translate-y-0.5 transition-transform"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
          <span>[ ↓ Export Full Compliance PDF ]</span>
        </>
      )}
    </button>
  );
}

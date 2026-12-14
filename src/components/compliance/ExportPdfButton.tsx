"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";

function extractDownloadFilename(
  contentDisposition: string | null,
  fallback: string
): string {
  if (!contentDisposition) return fallback;
  const quotedMatch = contentDisposition.match(/filename="([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1];
  const bareMatch = contentDisposition.match(/filename=([^;\s]+)/i);
  if (bareMatch?.[1]) return bareMatch[1].replace(/^["']|["']$/g, "");
  return fallback;
}

export default function ExportPdfButton({ saccoSlug }: { saccoSlug?: string }) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    const toastId = toast.loading("Compiling tenant-scoped compliance PDF...");

    try {
      const response = await fetch("/api/export/compliance-pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        toast.error(errorData.error || "Failed to export compliance PDF.", {
          id: toastId,
        });
        setIsExporting(false);
        return;
      }

      const blob = await response.blob();
      const dateStr = new Date().toISOString().split("T")[0];
      const fallbackFilename = `${saccoSlug || "sacco"}_Compliance_Report_${dateStr}.pdf`;
      const filename = extractDownloadFilename(
        response.headers.get("Content-Disposition"),
        fallbackFilename
      );

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();

      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded ${filename}`, { id: toastId });

      setTimeout(() => {
        setIsExporting(false);
      }, 400);
    } catch (error: unknown) {
      console.error("Failed to export PDF", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "A critical error occurred while contacting the PDF engine.",
        { id: toastId }
      );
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

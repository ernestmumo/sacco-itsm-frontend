"use client";

import { toast } from "react-hot-toast";

export interface ExportableWebhookLog {
  timestamp: Date | string;
  targetEndpoint: string;
  eventType: string;
  errorMessage: string;
  statusCode?: string | null;
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export default function ExportButton({
  logs,
  vendorSlug,
}: {
  logs: ExportableWebhookLog[];
  vendorSlug: string;
}) {
  const handleExport = () => {
    if (logs.length === 0) {
      toast.error("No logs to export!");
      return;
    }

    // 1. Create the CSV Header
    let csvContent = "Timestamp,Endpoint,Event Type,Error Message,Status Code\n";

    // 2. Build RFC-4180-safe CSV rows (escaping commas and internal quotes)
    logs.forEach((log) => {
      const time = csvCell(new Date(log.timestamp).toLocaleString());
      const endpoint = csvCell(log.targetEndpoint || "");
      const event = csvCell(log.eventType || "");
      const error = csvCell(log.errorMessage || "");
      const code = csvCell(log.statusCode || "");

      csvContent += `${time},${endpoint},${event},${error},${code}\n`;
    });

    // 3. Create Blob & trigger browser download
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${vendorSlug}_webhook_failures.csv`);

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${logs.length} webhook failure log(s).`);
  };

  return (
    <button
      onClick={handleExport}
      className="text-xs bg-slate-900/80 hover:bg-slate-700/60 text-slate-300 px-3 py-1.5 rounded-xl transition-colors border border-slate-700/60"
    >
      Export Payload Logs
    </button>
  );
}

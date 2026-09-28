"use client";

export default function ExportButton({ logs, vendorSlug }: { logs: any[], vendorSlug: string }) {


    const handleExport = () => {
        if (logs.length === 0) {
            alert("No logs to export!");
            return;
        }

        // 1. Create the CSV Header (The top row in Excel)
        let csvContent = "Timestamp,Endpoint,Event Type,Error Message,Status Code\n";

        // 2. Loop through every single log and build the rows
        logs.forEach((log) => {
            const time = `"${new Date(log.timestamp).toLocaleString()}"`;

            const endpoint = log.targetEndpoint;
            const event = log.eventType;

            // We wrap the error message in quotation marks just in case Safaricom 
            // sends an error that has a comma in it (which would break the CSV!)
            const error = `"${log.errorMessage || ""}"`;
            const code = log.statusCode || "";

            // Add the row to our giant text string
            csvContent += `${time},${endpoint},${event},${error},${code}\n`;
        });

        // 3. Create a "Blob" (Binary Large Object)
        // The browser needs the raw text converted into a physical file object in memory
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        // 4. The "Hidden Link" Trick
        // Browsers block downloads unless a user physically clicks a link.
        // So, we use Javascript to invisibly create an <a> tag, attach the Blob to it,
        // force a fake click on it, and then instantly destroy the link!
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `${vendorSlug}_webhook_failures.csv`);
 // The name of the file

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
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

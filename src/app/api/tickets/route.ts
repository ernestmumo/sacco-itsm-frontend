import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { vendorId, severity, summary, description } = body;

        // Basic validation
        if (!vendorId || !severity || !summary) {
            return NextResponse.json(
                { error: "vendorId, severity, and summary are required" },
                { status: 400 }
            );
        }

        // --- DYNAMIC SLA CALCULATION ---
        // Enterprise rule: CRITICAL = 4 hrs, MEDIUM = 12 hrs, LOW = 24 hrs
        let hoursToBreach = 24;
        if (severity === "CRITICAL") hoursToBreach = 4;
        if (severity === "MEDIUM") hoursToBreach = 12;
        
        const slaBreachAt = new Date(Date.now() + hoursToBreach * 60 * 60 * 1000);
        // -------------------------------

        const ticket = await prisma.ticket.create({
            data: {
                vendorId,
                severity,
                summary,
                description: description || "",
                slaBreachAt, // Injecting the calculated timer!
            },
        });

        return NextResponse.json(ticket, { status: 201 });
    } catch (error) {
        console.error("Failed to create ticket:", error);
        return NextResponse.json(
            { error: "Failed to create ticket" },
            { status: 500 }
        );
    }
}

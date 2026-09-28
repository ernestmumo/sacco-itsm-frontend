import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
    try {
        const payload = await request.json();

        // 1. Find the Fintech CBS vendor
        const vendor = await prisma.vendor.findUnique({
            where: { slug: "fintech-cbs" }
        });

        if (!vendor) return NextResponse.json({ error: "CBS vendor not found" }, { status: 404 });

        // 2. Check if the Core Banking System reported a success
        if (payload.status === "SUCCESS") {
            return NextResponse.json({ success: true, message: "Transaction successful" }, { status: 200 });
        }

        // 3. It failed! Log it.
        const errorMessage = payload.errorDetails || "Unknown Core Banking Error";

        // --- NEW SLA LOGIC & TICKET CREATION ---
        // CBS failures are CRITICAL, so we demand a strict 1-Hour SLA deadline
        const slaDeadline = new Date();
        slaDeadline.setHours(slaDeadline.getHours() + 1);

        const ticket = await prisma.ticket.create({
            data: {
                vendorId: vendor.id,
                severity: "CRITICAL",
                summary: `CBS Core Error: ${errorMessage}`,
                description: `Raw Payload Received:\n\n${JSON.stringify(payload, null, 2)}`,
                status: "OPEN",
                slaBreachAt: slaDeadline
            }
        });
        // ---------------------------------------

        await prisma.webhookLog.create({
            data: {
                vendorId: vendor.id,
                eventType: "CORE_BANKING_CALLBACK",
                targetEndpoint: "/api/webhooks/fintech-cbs",
                payload: payload,
                errorMessage: errorMessage,
                statusCode: payload.status || "500",
            }
        });

        return NextResponse.json({ success: true, ticketId: ticket.id }, { status: 200 });
    } catch (error) {
        return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
    }
}

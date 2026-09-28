import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
    try {
        // 1. Parse the incoming webhook payload from Safaricom
        const payload = await request.json();
        console.log("🔔 Received Safaricom Webhook Payload:", payload);

        // 2. Find the Safaricom vendor in our database
        const vendor = await prisma.vendor.findUnique({
            where: { slug: "safaricom-mpesa" } // This matches your seed.ts data
        });

        if (!vendor) {
            return NextResponse.json({ error: "Safaricom vendor not found in DB" }, { status: 404 });
        }

        // 3. Check if the transaction was actually successful!
        // In Safaricom Daraja, a ResultCode of 0 always means perfect success.
        if (payload.ResultCode === 0) {
            console.log("✅ Webhook Success! No errors to log.");
            // We return 200 OK so Safaricom knows we got the success message, but we DON'T log a failure.
            return NextResponse.json({ success: true, message: "Transaction processed successfully" }, { status: 200 });
        }

        // 4. If we reach here, it means ResultCode was NOT 0. It is a failure!
        // Safaricom Daraja usually sends errors with a 'ResultDesc' field
        const errorMessage = payload.ResultDesc || payload.errorMessage || "Unknown Daraja Error";

        // --- NEW SLA LOGIC ---
        // Safaricom failures are CRITICAL, so we demand a strict 1-Hour SLA deadline
        const slaDeadline = new Date();
        slaDeadline.setHours(slaDeadline.getHours() + 1);
        // ---------------------

        const ticket = await prisma.ticket.create({
            data: {
                vendorId: vendor.id,
                severity: "CRITICAL",
                summary: `Safaricom API Error: ${errorMessage}`,
                description: `Raw Payload Received:\n\n${JSON.stringify(payload, null, 2)}`,
                status: "OPEN",

                // Save the calculated deadline into the database!
                slaBreachAt: slaDeadline
            }
        });


        // 5. Log the failure into our database so the Telemetry Dashboard can see it
        await prisma.webhookLog.create({
            data: {
                vendorId: vendor.id,
                eventType: "DARAJA_CALLBACK",
                targetEndpoint: "/api/webhooks/safaricom",
                payload: payload,
                errorMessage: errorMessage,
                statusCode: payload.ResultCode ? String(payload.ResultCode) : "500",
            }
        });

        // 6. Respond to Safaricom with a 200 OK so they know we successfully received the failure notification
        return NextResponse.json({ success: true, ticketId: ticket.id }, { status: 200 });


    } catch (error) {
        console.error("❌ Webhook Error:", error);
        return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
    }
}

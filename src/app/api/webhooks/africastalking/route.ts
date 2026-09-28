import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
    try {
        // 1. Africa's Talking sends data as form-urlencoded, NOT JSON.
        // So we grab the raw text string, then use URLSearchParams to parse it.
        const bodyText = await request.text();
        const formData = new URLSearchParams(bodyText);

        // Convert it to a normal JavaScript object so we can easily read/save it
        const payload = Object.fromEntries(formData.entries());
        console.log("📞 Received Africa's Talking Webhook:", payload);

        // 2. Find the USSD Gateway vendor in our database
        const vendor = await prisma.vendor.findUnique({
            where: { slug: "ussd-gateway" } // This matches your seed.ts data for USSD
        });

        if (!vendor) {
            return NextResponse.json({ error: "USSD Gateway vendor not found in DB" }, { status: 404 });
        }

        // 3. Make it SMART! Check if this is just a normal USSD menu hop, or an actual failure.
        // If there is no errorMessage and status is not Failed, it is a healthy session!
        if (!payload.errorMessage && payload.status !== "Failed") {
            console.log("✅ USSD Session hop successful. No errors to log.");
            return NextResponse.json({ success: true, message: "Session active" }, { status: 200 });
        }

        // 4. Create a Ticket automatically (It failed!)
        // AT usually sends an 'errorMessage' or 'text' depending on the failure
        const errorMessage = payload.errorMessage || "USSD Session dropped unexpectedly";

        const phoneNumber = payload.phoneNumber || "Unknown Number";

        // --- NEW SLA LOGIC ---
        // USSD failures are MEDIUM severity, so we give a 24-Hour SLA deadline
        const slaDeadline = new Date();
        slaDeadline.setHours(slaDeadline.getHours() + 24);
        // ---------------------

        const ticket = await prisma.ticket.create({
            data: {
                vendorId: vendor.id,
                severity: "MEDIUM",
                summary: `USSD Error on ${phoneNumber}: ${errorMessage}`,
                description: `Raw Payload Received from Africa's Talking:\n\n${JSON.stringify(payload, null, 2)}`,
                status: "OPEN",
                slaBreachAt: slaDeadline
            }
        });

        // 5. Log the raw webhook payload into the Escalation Tracker
        await prisma.webhookLog.create({
            data: {
                vendorId: vendor.id,
                eventType: "AT_USSD_CALLBACK",
                targetEndpoint: "/api/webhooks/africastalking",
                payload: payload,
                errorMessage: errorMessage,
                statusCode: payload.status || "DROPPED",
            }
        });

        // 5. Respond to Africa's Talking with a 200 OK
        return NextResponse.json({ success: true, ticketId: ticket.id }, { status: 200 });

    } catch (error) {
        console.error("❌ Webhook Error:", error);
        return NextResponse.json({ error: "Failed to process webhook" }, { status: 500 });
    }
}

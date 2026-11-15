export async function africastalkingHealthProbe(): Promise<{ statusCode: number, latencyMs: number }> {
    const apiKey = process.env.AFRICAS_TALKING_API_KEY;
    const username = process.env.AFRICAS_TALKING_USERNAME || "sandbox";

    if (!apiKey) {
        console.warn("⚠️ Africa's Talking API Key missing. Simulating 503.");
        return { statusCode: 503, latencyMs: 0 };
    }

    // We probe the Application Data endpoint to verify the AT infrastructure is responsive
    const targetUrl = `https://api.sandbox.africastalking.com/version1/user?username=${username}`;

    const startTime = performance.now();
    let statusCode = 200;

    try {
        const response = await fetch(targetUrl, {
            method: "GET",
            headers: {
                "apiKey": apiKey,
                "Accept": "application/json"
            },
            signal: AbortSignal.timeout(5000), // 5 second strict timeout
            cache: 'no-store'
        });

        statusCode = response.status;
    } catch (error) {
        console.error("❌ Africa's Talking Health Probe Failed:", error);
        statusCode = 504; // Gateway Timeout
    }

    const endTime = performance.now();
    const latencyMs = Math.floor(endTime - startTime);

    return { statusCode, latencyMs };
}

export async function sendSMS(to: string, message: string) {
    const apiKey = process.env.AFRICAS_TALKING_API_KEY;
    const username = process.env.AFRICAS_TALKING_USERNAME || "sandbox";

    if (!apiKey) {
        console.warn("⚠️ Africa's Talking API Key missing. Skipping SMS.");
        return;
    }

    const url = "https://api.sandbox.africastalking.com/version1/messaging";
    
    const params = new URLSearchParams({
        username,
        to,
        message
    });

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "apiKey": apiKey,
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json"
            },
            body: params.toString()
        });

        if (!response.ok) {
            console.error("Africa's Talking SMS failed:", await response.text());
        } else {
            console.log(`[SMS Sent] Successfully dispatched to ${to}`);
        }
    } catch (error) {
        console.error("Africa's Talking SMS threw an error:", error);
    }
}


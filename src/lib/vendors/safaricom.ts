export async function safaricomHealthProbe(): Promise<{ statusCode: number, latencyMs: number }> {
    const consumerKey = process.env.SAFARICOM_DARAJA_CONSUMER_KEY;
    const consumerSecret = process.env.SAFARICOM_DARAJA_CONSUMER_SECRET;

    if (!consumerKey || !consumerSecret) {
        console.warn("⚠️ Safaricom Daraja credentials missing. Simulating 503.");
        return { statusCode: 503, latencyMs: 0 };
    }

    const authString = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const authUrl = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials";

    const startTime = performance.now();
    let statusCode = 200;

    try {
        const response = await fetch(authUrl, {
            method: "GET",
            headers: {
                "Authorization": `Basic ${authString}`,
                "Accept": "application/json"
            },
            signal: AbortSignal.timeout(5000), // 5 second strict timeout
            cache: 'no-store'
        });

        statusCode = response.status;
    } catch (error) {
        console.error("❌ Safaricom Health Probe Failed:", error);
        statusCode = 504; // Gateway Timeout
    }

    const endTime = performance.now();
    const latencyMs = Math.floor(endTime - startTime);

    return { statusCode, latencyMs };
}

export async function getDarajaToken(): Promise<string> {
    const consumerKey = process.env.SAFARICOM_DARAJA_CONSUMER_KEY;
    const consumerSecret = process.env.SAFARICOM_DARAJA_CONSUMER_SECRET;

    if (!consumerKey || !consumerSecret) {
        throw new Error("Daraja credentials missing in .env");
    }

    const authString = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const authUrl = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials";

    const response = await fetch(authUrl, {
        method: "GET",
        headers: {
            "Authorization": `Basic ${authString}`,
            "Accept": "application/json"
        },
        cache: 'no-store'
    });

    if (!response.ok) {
        throw new Error(`Failed to generate token: ${response.statusText}`);
    }

    const data = await response.json();
    return data.access_token;
}

export async function triggerStkPush(phoneNumber: string, amount: number, transactionId: string) {
    const token = await getDarajaToken();
    const shortcode = process.env.SAFARICOM_DARAJA_SHORTCODE;
    const passkey = process.env.SAFARICOM_DARAJA_PASSKEY;
    const ngrokUrl = process.env.NGROK_URL;

    if (!shortcode || !passkey || !ngrokUrl) {
        throw new Error("Missing Shortcode, Passkey, or NGROK_URL in .env");
    }

    // Clean phone number
    let formattedPhone = phoneNumber.replace(/[^0-9]/g, "");
    if (formattedPhone.startsWith("0")) {
        formattedPhone = "254" + formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("+")) {
        formattedPhone = formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("7") || formattedPhone.startsWith("1")) {
        formattedPhone = "254" + formattedPhone;
    }

    // Create Daraja password
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    const payload = {
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.floor(amount), // Safaricom only takes integers
        PartyA: formattedPhone,
        PartyB: shortcode,
        PhoneNumber: formattedPhone,
        CallBackURL: `${ngrokUrl}/api/mpesa/callback`,
        AccountReference: transactionId.substring(0, 12),
        TransactionDesc: "SACCO Connect"
    };

    const response = await fetch("https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (!response.ok || data.errorMessage) {
        throw new Error(data.errorMessage || "STK Push failed");
    }

    return data;
}

export async function triggerB2CWithdrawal(phoneNumber: string, amount: number, transactionId: string) {
    const token = await getDarajaToken();
    const shortcode = process.env.SAFARICOM_DARAJA_SHORTCODE;
    const ngrokUrl = process.env.NGROK_URL;

    // The InitiatorName and SecurityCredential are required for B2C
    const initiatorName = process.env.SAFARICOM_DARAJA_INITIATOR || "testapi";
    const securityCredential = process.env.SAFARICOM_DARAJA_SECURITY_CREDENTIAL || "test_credential";

    if (!shortcode || !ngrokUrl) {
        throw new Error("Missing Shortcode or NGROK_URL in .env");
    }

    // Clean phone number
    let formattedPhone = phoneNumber.replace(/[^0-9]/g, "");
    if (formattedPhone.startsWith("0")) {
        formattedPhone = "254" + formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("+")) {
        formattedPhone = formattedPhone.substring(1);
    } else if (formattedPhone.startsWith("7") || formattedPhone.startsWith("1")) {
        formattedPhone = "254" + formattedPhone;
    }

    const payload = {
        InitiatorName: initiatorName,
        SecurityCredential: securityCredential,
        CommandID: "BusinessPayment",
        Amount: Math.floor(amount),
        PartyA: shortcode,
        PartyB: formattedPhone,
        Remarks: "SACCO FOSA Withdrawal",
        QueueTimeOutURL: `${ngrokUrl}/api/webhooks/mpesa/b2c/timeout`,
        ResultURL: `${ngrokUrl}/api/webhooks/mpesa/b2c/result`,
        Occasion: transactionId.substring(0, 12)
    };

    const response = await fetch("https://sandbox.safaricom.co.ke/mpesa/b2c/v3/paymentrequest", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (!response.ok || data.errorMessage) {
        throw new Error(data.errorMessage || "B2C request failed");
    }

    return data;
}

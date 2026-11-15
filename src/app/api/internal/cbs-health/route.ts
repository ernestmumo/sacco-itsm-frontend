import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const startTime = performance.now();
        
        // Semi-real health check: verify the internal PostgreSQL database is actually reachable
        await prisma.$queryRaw`SELECT 1`;
        
        const endTime = performance.now();
        const latencyMs = Math.floor(endTime - startTime);

        // Return the exact same JSON signature that the Postman Mock used to return
        return NextResponse.json({
            status: "UP",
            database: "CONNECTED",
            latency: `${latencyMs}ms`
        }, { status: 200 });
        
    } catch (error) {
        return NextResponse.json({
            status: "DOWN",
            database: "DISCONNECTED",
            error: "Failed to connect to core banking database"
        }, { status: 503 });
    }
}

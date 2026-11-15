import { prisma } from "@/lib/prisma";

export async function cbsHealthProbe(): Promise<{ statusCode: number, latencyMs: number }> {
    const startTime = performance.now();
    let statusCode = 200;

    try {
        // Semi-real health check: verify the internal PostgreSQL database is actually reachable
        await prisma.$queryRaw`SELECT 1`;
    } catch (error) {
        console.error("❌ CBS Health Probe Failed:", error);
        statusCode = 503; // Service Unavailable
    }

    const endTime = performance.now();
    const latencyMs = Math.floor(endTime - startTime);

    return { statusCode, latencyMs };
}

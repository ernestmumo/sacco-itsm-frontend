import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const category = searchParams.get('category');
        const query = searchParams.get('query');

        const whereClause: any = {};
        if (category) {
            whereClause.category = category;
        }
        if (query) {
            whereClause.OR = [
                { name: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
                { category: { contains: query, mode: "insensitive" } },
            ];
        }

        const vendors = await prisma.vendor.findMany({
            where: whereClause,
            include: {
                slaContract: true,
                telemetryLogs: {
                    orderBy: { timestamp: "desc" },
                    take: 1,
                },
                webhookLogs: {
                    orderBy: { timestamp: "desc" },
                },
                tickets: {
                    orderBy: { createdAt: "desc" }
                }
            },
        });

        const categoryCounts = await prisma.vendor.groupBy({
            by: ["category"],
            _count: true,
        });

        return NextResponse.json({ vendors, categoryCounts }, { status: 200 });
    } catch (error) {
        console.error("❌ Failed to fetch vendors:", error);
        return NextResponse.json({ error: "Failed to fetch vendors" }, { status: 500 });
    }
}

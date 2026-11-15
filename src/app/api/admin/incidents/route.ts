import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const filter = searchParams.get('filter') || 'all';
        const query = searchParams.get('query')?.toLowerCase() || '';

        // Note: For a true scalable system, we would push the search & filter logic here,
        // but for now we return the full array and let the client component filter it
        // just like it previously did on the server.
        const tickets = await prisma.ticket.findMany({
            include: {
                vendor: true,
                assignee: true,
                member: true
            },
            orderBy: { createdAt: "desc" }
        });

        // SELF-HEALING: Ensure DB consistency based on assignments
        // This dynamically corrects tickets that are unassigned but IN_PROGRESS,
        // or assigned but still OPEN, syncing the DB on read.
        for (const t of tickets) {
            if (!t.assigneeId && t.status === "IN_PROGRESS") {
                await prisma.ticket.update({ where: { id: t.id }, data: { status: "OPEN" } });
                t.status = "OPEN";
            } else if (t.assigneeId && t.status === "OPEN") {
                await prisma.ticket.update({ where: { id: t.id }, data: { status: "IN_PROGRESS" } });
                t.status = "IN_PROGRESS";
            }
        }

        return NextResponse.json(tickets, { status: 200 });
    } catch (error) {
        console.error("❌ Failed to fetch incidents:", error);
        return NextResponse.json({ error: "Failed to fetch incidents" }, { status: 500 });
    }
}

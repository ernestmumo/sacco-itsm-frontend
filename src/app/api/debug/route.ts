import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession(devAuthOptions);

  const allTickets = await prisma.ticket.findMany({
    select: { id: true, assigneeId: true, status: true, vendorId: true }
  });
  
  const allUsers = await prisma.user.findMany({
    where: { role: 'DEVELOPER' },
    select: { id: true, name: true, role: true }
  });

  return NextResponse.json({ allTickets, allUsers, session });
}

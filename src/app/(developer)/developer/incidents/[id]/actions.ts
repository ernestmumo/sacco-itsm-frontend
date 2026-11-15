"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function resolveTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // 1. Update the ticket status and stop the SLA clock
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: "RESOLVED",
      resolvedAt: new Date(),
    },
  });

  // 2. Insert a system audit log into the chat timeline
  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "SYSTEM_ALERT",
      content: "System Action: Ticket formally marked as RESOLVED by assigned developer.",
    },
  });

  // 3. Force Next.js to instantly re-render the page with the new database state
  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function escalateTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // 1. Flip the escalation requested flag to TRUE
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      escalationRequested: true,
    },
  });

  // 2. Insert a formal escalation notice into the chat timeline
  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "ESCALATION",
      content: "ESCALATION PROTOCOL INITIATED: Developer has formally requested Admin intervention for vendor escalation.",
    },
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function cancelResolveTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // Re-open the ticket and restart the SLA clock
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: "IN_PROGRESS",
      resolvedAt: null,
    },
  });

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "SYSTEM_ALERT",
      content: "System Action: Resolution CANCELLED by developer. Ticket re-opened.",
    },
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function cancelEscalateTicketAction(ticketId: string) {
  const session = await getServerSession(devAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  // Flip the escalation requested flag back to FALSE
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      escalationRequested: false,
    },
  });

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      userId: (session.user as any).id,
      type: "SYSTEM_ALERT",
      content: "System Action: Vendor escalation request CANCELLED by developer.",
    },
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
}

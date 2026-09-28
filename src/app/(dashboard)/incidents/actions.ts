"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function assignTicketAction(ticketId: string, developerId: string) {
  // 1. Fetch the developer so we know their actual name for the audit log
  const developer = await prisma.user.findUnique({
    where: { id: developerId }
  });

  // 2. Update the database (The Dispatch Order)
  await prisma.ticket.update({
    where: { id: ticketId },
    data: { assigneeId: developerId }
  });

  // 3. THE GHOST WRITER: Autonomously log the assignment to the Audit Trail!
  await prisma.ticketActivity.create({
    data: {
      ticketId: ticketId,
      type: "ASSIGNMENT",
      content: `System Dispatch: Ticket dynamically reassigned to ${developer?.name || "Agent"}`,
      // Note: userId is left null because this is an automated system dispatch log!
    }
  });

  // 4. Instantly refresh the UI to show the new assignee and the new timeline event
  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/incidents`);
}

// --- CHUNK 4: THE MANUAL COMMENT BRIDGE ---
export async function postCommentAction(ticketId: string, content: string) {
  if (!content || content.trim() === "") return;

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      type: "COMMENT",
      content,
      // userId: null // We will leave this null for now until we build the authentication system!
    }
  });

  revalidatePath(`/incidents/${ticketId}`);
}

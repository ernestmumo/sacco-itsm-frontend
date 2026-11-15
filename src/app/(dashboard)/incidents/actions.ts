"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { adminAuthOptions, devAuthOptions, memberAuthOptions } from "@/lib/auth";

export async function assignTicketAction(ticketId: string, developerId: string) {
  // 1. Fetch the developer so we know their actual name for the audit log
  const developer = await prisma.user.findUnique({
    where: { id: developerId }
  });

  // 2. Update the database (The Dispatch Order)
  await prisma.ticket.update({
    where: { id: ticketId },
    data: { 
      assigneeId: developerId,
      status: "IN_PROGRESS" // Enforce status sync!
    }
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
  revalidatePath(`/developer/incidents`); // Also refresh the developer's inbox!
}

// --- CHUNK 4: THE MANUAL COMMENT BRIDGE ---
export async function postCommentAction(
  ticketId: string, 
  content: string, 
  isPublic: boolean = false,
  contextRole: "ADMIN" | "DEVELOPER" | "MEMBER" = "ADMIN"
) {
  if (!content || content.trim() === "") return;

  const session = 
    contextRole === "MEMBER" ? await getServerSession(memberAuthOptions) :
    contextRole === "DEVELOPER" ? await getServerSession(devAuthOptions) :
    await getServerSession(adminAuthOptions);
  
  await prisma.ticketActivity.create({
    data: {
      ticketId,
      type: "COMMENT",
      content,
      isPublic,
      userId: session?.user?.id || null
    }
  });

  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/developer/incidents/${ticketId}`);
  revalidatePath(`/member/requests/${ticketId}`);
}

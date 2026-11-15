"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function postMemberReplyAction(ticketId: string, content: string) {
  if (!content || content.trim() === "") return;

  const session = await getServerSession(memberAuthOptions);
  if (!session?.user) throw new Error("Unauthorized");

  await prisma.ticketActivity.create({
    data: {
      ticketId,
      type: "COMMENT",
      content,
      isPublic: true, // Always true for members
      userId: session.user.id
    }
  });

  // Revalidate both the member view and the developer view
  revalidatePath(`/member/requests/${ticketId}`);
  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/developer/incidents/${ticketId}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { postTenantTicketComment } from "@/lib/itsm-actions";
import { getTenantContext } from "@/lib/tenant";

export async function postMemberReplyAction(ticketId: string, content: string) {
  const tenant = await getTenantContext("MEMBER");

  if (!content || content.trim() === "") return;

  await postTenantTicketComment({
    tenant,
    ticketId,
    content,
    isPublic: true,
  });

  revalidatePath(`/member/requests/${ticketId}`);
  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/developer/incidents/${ticketId}`);
}

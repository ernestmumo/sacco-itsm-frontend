"use server";

import { revalidatePath } from "next/cache";
import {
  assignTenantTicket,
  postTenantTicketComment,
} from "@/lib/itsm-actions";
import { SettlementValidationError } from "@/lib/settlement";
import { getTenantContext, type TenantRole } from "@/lib/tenant";

const VALID_COMMENT_ROLES = new Set<TenantRole>([
  "ADMIN",
  "DEVELOPER",
  "MEMBER",
]);

export async function assignTicketAction(
  ticketId: string,
  developerId: string
) {
  const tenant = await getTenantContext("ADMIN");
  await assignTenantTicket({ tenant, ticketId, developerId });

  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath("/incidents");
  revalidatePath("/developer/incidents");
  revalidatePath(`/developer/incidents/${ticketId}`);
}

export async function postCommentAction(
  ticketId: string,
  content: string,
  isPublic: boolean = false,
  contextRole: TenantRole = "ADMIN"
) {
  if (!VALID_COMMENT_ROLES.has(contextRole)) {
    throw new SettlementValidationError("Invalid comment context role.", 400);
  }

  const tenant = await getTenantContext(contextRole);

  if (!content || content.trim() === "") return;

  await postTenantTicketComment({
    tenant,
    ticketId,
    content,
    isPublic,
  });

  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath(`/developer/incidents/${ticketId}`);
  revalidatePath(`/member/requests/${ticketId}`);
}

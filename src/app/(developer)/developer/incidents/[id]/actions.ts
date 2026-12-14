"use server";

import { revalidatePath } from "next/cache";
import {
  executeAssignedDeveloperTicketMutation,
  type DeveloperTicketMutation,
} from "@/lib/itsm-actions";
import { getTenantContext } from "@/lib/tenant";

async function runDeveloperAction(
  ticketId: string,
  mutation: DeveloperTicketMutation
) {
  const tenant = await getTenantContext("DEVELOPER");
  await executeAssignedDeveloperTicketMutation({
    tenant,
    ticketId,
    mutation,
  });

  revalidatePath(`/developer/incidents/${ticketId}`);
  revalidatePath("/developer/incidents");
  revalidatePath(`/incidents/${ticketId}`);
  revalidatePath("/incidents");
}

export async function resolveTicketAction(ticketId: string) {
  await runDeveloperAction(ticketId, "RESOLVE");
}

export async function escalateTicketAction(ticketId: string) {
  await runDeveloperAction(ticketId, "ESCALATE");
}

export async function cancelResolveTicketAction(ticketId: string) {
  await runDeveloperAction(ticketId, "CANCEL_RESOLVE");
}

export async function cancelEscalateTicketAction(ticketId: string) {
  await runDeveloperAction(ticketId, "CANCEL_ESCALATE");
}

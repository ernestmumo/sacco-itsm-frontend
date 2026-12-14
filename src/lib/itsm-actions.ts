import { ActivityType, Role, TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SettlementValidationError } from "@/lib/settlement";
import type { TenantContext } from "@/lib/tenant";

export type DeveloperTicketMutation =
  | "RESOLVE"
  | "CANCEL_RESOLVE"
  | "ESCALATE"
  | "CANCEL_ESCALATE";

export async function assignTenantTicket(params: {
  tenant: TenantContext;
  ticketId: string;
  developerId: string;
}) {
  const { tenant, ticketId, developerId } = params;

  if (tenant.role !== "ADMIN") {
    throw new SettlementValidationError(
      "Forbidden: Only SACCO administrators may assign tickets.",
      403
    );
  }

  const cleanTicketId = typeof ticketId === "string" ? ticketId.trim() : "";
  if (!cleanTicketId) {
    throw new SettlementValidationError("Ticket ID is required.", 400);
  }

  const cleanDeveloperId =
    typeof developerId === "string" ? developerId.trim() : "";
  if (!cleanDeveloperId) {
    throw new SettlementValidationError("Developer ID is required.", 400);
  }

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: cleanTicketId,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      saccoId: true,
    },
  });

  if (!ticket) {
    throw new SettlementValidationError("Ticket not found in your SACCO.", 404);
  }

  const developer = await prisma.user.findFirst({
    where: {
      id: cleanDeveloperId,
      saccoId: tenant.saccoId,
      role: Role.DEVELOPER,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!developer) {
    throw new SettlementValidationError(
      "Assigned developer not found in your SACCO.",
      404
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.updateMany({
      where: {
        id: ticket.id,
        saccoId: tenant.saccoId,
      },
      data: {
        assigneeId: developer.id,
        status: TicketStatus.IN_PROGRESS,
      },
    });

    if (updated.count === 0) {
      throw new SettlementValidationError(
        "Ticket not found in your SACCO.",
        404
      );
    }

    const activity = await tx.ticketActivity.create({
      data: {
        ticketId: ticket.id,
        userId: tenant.userId,
        type: ActivityType.ASSIGNMENT,
        isPublic: false,
        content: `System Dispatch: Ticket dynamically reassigned to ${developer.name}`,
      },
    });

    const updatedTicket = await tx.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    });

    return { ticket: updatedTicket, activity };
  });
}

export async function postTenantTicketComment(params: {
  tenant: TenantContext;
  ticketId: string;
  content: string;
  isPublic?: boolean;
}) {
  const { tenant, ticketId, content, isPublic = false } = params;

  const cleanTicketId = typeof ticketId === "string" ? ticketId.trim() : "";
  if (!cleanTicketId) {
    throw new SettlementValidationError("Ticket ID is required.", 400);
  }

  const cleanContent = typeof content === "string" ? content.trim() : "";
  if (!cleanContent) {
    throw new SettlementValidationError("Comment content cannot be empty.", 400);
  }

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: cleanTicketId,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      saccoId: true,
      assigneeId: true,
      memberId: true,
    },
  });

  if (!ticket) {
    throw new SettlementValidationError("Ticket not found in your SACCO.", 404);
  }

  let effectiveIsPublic = Boolean(isPublic);

  if (tenant.role === "DEVELOPER") {
    if (ticket.assigneeId !== tenant.userId) {
      throw new SettlementValidationError(
        "Forbidden: Only the assigned developer can comment on this ticket.",
        403
      );
    }
  } else if (tenant.role === "MEMBER") {
    if (ticket.memberId !== tenant.userId) {
      throw new SettlementValidationError(
        "Forbidden: You may only reply to your own support requests.",
        403
      );
    }
    effectiveIsPublic = true;
  } else if (tenant.role !== "ADMIN") {
    throw new SettlementValidationError("Forbidden: Unsupported role.", 403);
  }

  return prisma.ticketActivity.create({
    data: {
      ticketId: ticket.id,
      userId: tenant.userId,
      type: ActivityType.COMMENT,
      content: cleanContent,
      isPublic: effectiveIsPublic,
    },
  });
}

export async function executeAssignedDeveloperTicketMutation(params: {
  tenant: TenantContext;
  ticketId: string;
  mutation: DeveloperTicketMutation;
}) {
  const { tenant, ticketId, mutation } = params;

  if (tenant.role !== "DEVELOPER") {
    throw new SettlementValidationError(
      "Forbidden: Developer privileges required.",
      403
    );
  }

  const cleanTicketId = typeof ticketId === "string" ? ticketId.trim() : "";
  if (!cleanTicketId) {
    throw new SettlementValidationError("Ticket ID is required.", 400);
  }

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: cleanTicketId,
      saccoId: tenant.saccoId,
    },
    select: {
      id: true,
      saccoId: true,
      assigneeId: true,
    },
  });

  if (!ticket) {
    throw new SettlementValidationError("Ticket not found in your SACCO.", 404);
  }

  if (ticket.assigneeId !== tenant.userId) {
    throw new SettlementValidationError(
      "Forbidden: You are not the assigned developer for this ticket.",
      403
    );
  }

  const transition = (() => {
    switch (mutation) {
      case "RESOLVE":
        return {
          ticketUpdate: {
            status: TicketStatus.RESOLVED,
            resolvedAt: new Date(),
          },
          activityType: ActivityType.SYSTEM_ALERT,
          activityContent:
            "System Action: Ticket formally marked as RESOLVED by assigned developer.",
        };
      case "CANCEL_RESOLVE":
        return {
          ticketUpdate: {
            status: TicketStatus.IN_PROGRESS,
            resolvedAt: null,
          },
          activityType: ActivityType.SYSTEM_ALERT,
          activityContent:
            "System Action: Resolution CANCELLED by developer. Ticket re-opened.",
        };
      case "ESCALATE":
        return {
          ticketUpdate: {
            escalationRequested: true,
          },
          activityType: ActivityType.ESCALATION,
          activityContent:
            "ESCALATION PROTOCOL INITIATED: Developer has formally requested Admin intervention for vendor escalation.",
        };
      case "CANCEL_ESCALATE":
        return {
          ticketUpdate: {
            escalationRequested: false,
          },
          activityType: ActivityType.SYSTEM_ALERT,
          activityContent:
            "System Action: Vendor escalation request CANCELLED by developer.",
        };
    }
  })();

  return prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.updateMany({
      where: {
        id: ticket.id,
        saccoId: tenant.saccoId,
        assigneeId: tenant.userId,
      },
      data: transition.ticketUpdate,
    });

    if (updated.count === 0) {
      throw new SettlementValidationError(
        "Forbidden: Ticket assignment changed before mutation could complete.",
        403
      );
    }

    const activity = await tx.ticketActivity.create({
      data: {
        ticketId: ticket.id,
        userId: tenant.userId,
        type: transition.activityType,
        isPublic: false,
        content: transition.activityContent,
      },
    });

    const updatedTicket = await tx.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    });

    return { ticket: updatedTicket, activity };
  });
}

import { TicketSeverity } from "@prisma/client";

export const CATEGORY_SEVERITY_MAP: Record<string, TicketSeverity> = {
  STELLAR_SETTLEMENT_FAILURE: TicketSeverity.CRITICAL, // 1-hour SLA
  MPESA_FAILURE: TicketSeverity.CRITICAL, // 1-hour SLA
  TRANSACTION_DISPUTE: TicketSeverity.CRITICAL, // 1-hour SLA
  UTILITY_NOT_RECEIVED: TicketSeverity.HIGH, // 4-hour SLA
  AIRTIME_NOT_RECEIVED: TicketSeverity.HIGH, // 4-hour SLA
  LOAN_DELAY: TicketSeverity.MEDIUM, // Business day SLA
  ACCOUNT_ISSUE: TicketSeverity.MEDIUM, // Business day SLA
  GENERAL: TicketSeverity.LOW, // Best effort
};

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  STELLAR_SETTLEMENT_FAILURE: "Settlement / Financial Failure",
  TRANSACTION_DISPUTE: "Transaction Dispute",
  UTILITY_NOT_RECEIVED: "KPLC Tokens Not Received",
  AIRTIME_NOT_RECEIVED: "Airtime Not Received",
  LOAN_DELAY: "Loan Approval Delay",
  ACCOUNT_ISSUE: "Account / Profile Issue",
  GENERAL: "General Inquiry",
  MPESA_FAILURE: "Legacy Payment Failure",
  VENDOR_OUTAGE: "Vendor / Infrastructure Outage",
};

export const MEMBER_TICKET_CATEGORIES = [
  {
    value: "STELLAR_SETTLEMENT_FAILURE",
    label: TICKET_CATEGORY_LABELS.STELLAR_SETTLEMENT_FAILURE,
  },
  {
    value: "TRANSACTION_DISPUTE",
    label: TICKET_CATEGORY_LABELS.TRANSACTION_DISPUTE,
  },
  {
    value: "UTILITY_NOT_RECEIVED",
    label: TICKET_CATEGORY_LABELS.UTILITY_NOT_RECEIVED,
  },
  {
    value: "AIRTIME_NOT_RECEIVED",
    label: TICKET_CATEGORY_LABELS.AIRTIME_NOT_RECEIVED,
  },
  {
    value: "LOAN_DELAY",
    label: TICKET_CATEGORY_LABELS.LOAN_DELAY,
  },
  {
    value: "ACCOUNT_ISSUE",
    label: TICKET_CATEGORY_LABELS.ACCOUNT_ISSUE,
  },
  {
    value: "GENERAL",
    label: TICKET_CATEGORY_LABELS.GENERAL,
  },
] as const;

export function formatTicketCategory(
  category: string | null | undefined
): string {
  const clean = typeof category === "string" ? category.trim() : "";
  if (!clean) return "General";
  if (TICKET_CATEGORY_LABELS[clean]) {
    return TICKET_CATEGORY_LABELS[clean];
  }
  return clean
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function deriveSeverity(
  category: string | null | undefined
): TicketSeverity {
  if (!category) return TicketSeverity.MEDIUM;
  return CATEGORY_SEVERITY_MAP[category] ?? TicketSeverity.MEDIUM;
}

export function deriveSlaDeadline(severity: TicketSeverity): Date {
  const now = new Date();
  const hours: Record<TicketSeverity, number> = {
    CRITICAL: 1,
    HIGH: 4,
    MEDIUM: 24,
    LOW: 72,
  };
  return new Date(now.getTime() + (hours[severity] ?? 24) * 60 * 60 * 1000);
}
